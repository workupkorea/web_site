-- 지점 단체주문(결제 없음): 주문·품목 전용 테이블과 접수·승인 함수. 여러 번 실행해도 안전하다.
-- 주문 데이터는 전용 테이블에만 저장한다. 출고패스 테이블은 건드리지 않고, 매장 목록(stores)은 읽기만 한다.
-- 재고 총량·지점당 한도·접수 여부는 site_settings 의 uniform_page 설정을 그대로 읽는다.
CREATE TABLE IF NOT EXISTS uniform_orders (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id    INTEGER NOT NULL,
  store_name  TEXT NOT NULL,
  status      TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'canceled')),
  memo        TEXT NOT NULL DEFAULT '',
  reason      TEXT NOT NULL DEFAULT '',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  decided_at  TIMESTAMPTZ,
  decided_by  TEXT
);

CREATE TABLE IF NOT EXISTS uniform_order_items (
  id            BIGSERIAL PRIMARY KEY,
  order_id      UUID NOT NULL REFERENCES uniform_orders(id) ON DELETE CASCADE,
  product_id    TEXT NOT NULL,
  product_name  TEXT NOT NULL,
  product_code  TEXT NOT NULL DEFAULT '',
  color         TEXT NOT NULL DEFAULT '',
  size          TEXT NOT NULL,
  requested     INTEGER NOT NULL CHECK (requested > 0),
  approved      INTEGER NOT NULL DEFAULT 0 CHECK (approved >= 0 AND approved <= requested),
  UNIQUE (order_id, product_id, color, size)
);

CREATE INDEX IF NOT EXISTS uniform_orders_store_idx ON uniform_orders (store_id, created_at DESC);
CREATE INDEX IF NOT EXISTS uniform_order_items_variant_idx ON uniform_order_items (product_id, color, size);

-- 서버(service role)만 접근한다.
ALTER TABLE uniform_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE uniform_order_items ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON uniform_orders, uniform_order_items TO service_role;
GRANT USAGE, SELECT ON SEQUENCE uniform_order_items_id_seq TO service_role;
REVOKE ALL ON uniform_orders, uniform_order_items FROM anon, authenticated;

-- 설정의 상품·컬러·사이즈 총 재고. 입력하지 않았으면 NULL
CREATE OR REPLACE FUNCTION uniform_stock_total(p_config JSONB, p_product TEXT, p_color TEXT, p_size TEXT)
RETURNS INTEGER LANGUAGE sql IMMUTABLE AS $$
  SELECT (s->>'quantity')::INTEGER
  FROM jsonb_array_elements(COALESCE(p_config->'products', '[]'::jsonb)) p,
       jsonb_array_elements(COALESCE(p->'stock', '[]'::jsonb)) s
  WHERE p->>'id' = p_product AND s->>'color' = p_color AND s->>'size' = p_size
  LIMIT 1
$$;

-- 승인되어 지점이 점유한 수량
CREATE OR REPLACE FUNCTION uniform_occupied(p_product TEXT, p_color TEXT, p_size TEXT)
RETURNS INTEGER LANGUAGE sql STABLE AS $$
  SELECT COALESCE(SUM(i.approved), 0)::INTEGER
  FROM uniform_order_items i JOIN uniform_orders o ON o.id = i.order_id
  WHERE o.status = 'approved' AND i.product_id = p_product AND i.color = p_color AND i.size = p_size
$$;

-- 주문 접수. 남은 수량과 지점당 한도를 확인한다.
CREATE OR REPLACE FUNCTION uniform_create_order(p_store_id INTEGER, p_memo TEXT, p_items JSONB)
RETURNS UUID LANGUAGE plpgsql AS $$
DECLARE
  v_config JSONB;
  v_store  TEXT;
  v_order  UUID;
  v_item   RECORD;
  v_total  INTEGER;
  v_left   INTEGER;
  v_limit  INTEGER;
  v_used   INTEGER;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('uniform_orders'));

  SELECT config INTO v_config FROM site_settings WHERE section = 'uniform_page';
  IF v_config IS NULL OR COALESCE((v_config->>'ordersOpen')::BOOLEAN, FALSE) = FALSE THEN
    RAISE EXCEPTION '지금은 주문을 받지 않습니다.';
  END IF;

  SELECT name INTO v_store FROM stores WHERE id = p_store_id AND is_active;
  IF v_store IS NULL THEN RAISE EXCEPTION '주문할 수 없는 지점입니다.'; END IF;
  IF p_items IS NULL OR jsonb_array_length(p_items) = 0 THEN RAISE EXCEPTION '주문할 수량을 입력해 주세요.'; END IF;

  INSERT INTO uniform_orders (store_id, store_name, memo) VALUES (p_store_id, v_store, LEFT(COALESCE(p_memo, ''), 500))
  RETURNING id INTO v_order;

  FOR v_item IN
    SELECT * FROM jsonb_to_recordset(p_items)
      AS x(product_id TEXT, product_name TEXT, product_code TEXT, color TEXT, size TEXT, quantity INTEGER)
  LOOP
    IF v_item.quantity IS NULL OR v_item.quantity <= 0 THEN RAISE EXCEPTION '수량을 확인해 주세요.'; END IF;
    v_total := uniform_stock_total(v_config, v_item.product_id, v_item.color, v_item.size);
    IF v_total IS NULL THEN RAISE EXCEPTION '% % % 은(는) 주문할 수 없습니다.', v_item.product_name, v_item.color, v_item.size; END IF;
    v_left := v_total - uniform_occupied(v_item.product_id, v_item.color, v_item.size);
    IF v_item.quantity > v_left THEN
      RAISE EXCEPTION '% % % 의 남은 수량은 %벌입니다.', v_item.product_name, v_item.color, v_item.size, GREATEST(v_left, 0);
    END IF;
    INSERT INTO uniform_order_items (order_id, product_id, product_name, product_code, color, size, requested)
    VALUES (v_order, v_item.product_id, v_item.product_name, COALESCE(v_item.product_code, ''), v_item.color, v_item.size, v_item.quantity);
  END LOOP;

  -- 지점당 한도: 대기 중인 요청 수량과 승인 수량을 합해 계산한다(이번 주문 포함).
  FOR v_item IN SELECT DISTINCT product_id, product_name FROM uniform_order_items WHERE order_id = v_order LOOP
    SELECT (p->>'storeLimit')::INTEGER INTO v_limit
    FROM jsonb_array_elements(v_config->'products') p WHERE p->>'id' = v_item.product_id;
    IF COALESCE(v_limit, 0) > 0 THEN
      SELECT COALESCE(SUM(CASE WHEN o.status = 'pending' THEN i.requested ELSE i.approved END), 0) INTO v_used
      FROM uniform_order_items i JOIN uniform_orders o ON o.id = i.order_id
      WHERE o.store_id = p_store_id AND o.status IN ('pending', 'approved') AND i.product_id = v_item.product_id;
      IF v_used > v_limit THEN
        RAISE EXCEPTION '% 은(는) 지점당 %벌까지 주문할 수 있습니다.', v_item.product_name, v_limit;
      END IF;
    END IF;
  END LOOP;

  RETURN v_order;
END
$$;

-- 승인. p_approved 는 {"품목 id": 승인 수량}. 남은 수량을 넘으면 전체를 거절한다.
CREATE OR REPLACE FUNCTION uniform_approve_order(p_order_id UUID, p_approved JSONB, p_by TEXT)
RETURNS VOID LANGUAGE plpgsql AS $$
DECLARE
  v_config JSONB;
  v_status TEXT;
  v_item   uniform_order_items%ROWTYPE;
  v_qty    INTEGER;
  v_left   INTEGER;
  v_sum    INTEGER := 0;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('uniform_orders'));

  SELECT status INTO v_status FROM uniform_orders WHERE id = p_order_id FOR UPDATE;
  IF v_status IS DISTINCT FROM 'pending' THEN RAISE EXCEPTION '이미 처리했거나 없는 주문입니다.'; END IF;
  SELECT config INTO v_config FROM site_settings WHERE section = 'uniform_page';

  FOR v_item IN SELECT * FROM uniform_order_items WHERE order_id = p_order_id ORDER BY id LOOP
    v_qty := COALESCE((p_approved->>(v_item.id::TEXT))::INTEGER, 0);
    IF v_qty < 0 OR v_qty > v_item.requested THEN RAISE EXCEPTION '승인 수량은 0 이상, 요청 수량 이하여야 합니다.'; END IF;
    IF v_qty > 0 THEN
      v_left := COALESCE(uniform_stock_total(v_config, v_item.product_id, v_item.color, v_item.size), 0)
                - uniform_occupied(v_item.product_id, v_item.color, v_item.size);
      IF v_qty > v_left THEN
        RAISE EXCEPTION '% % % 의 남은 수량은 %벌입니다.', v_item.product_name, v_item.color, v_item.size, GREATEST(v_left, 0);
      END IF;
    END IF;
    UPDATE uniform_order_items SET approved = v_qty WHERE id = v_item.id;
    v_sum := v_sum + v_qty;
  END LOOP;

  IF v_sum = 0 THEN RAISE EXCEPTION '승인 수량이 없습니다. 반려를 사용해 주세요.'; END IF;
  UPDATE uniform_orders SET status = 'approved', decided_at = now(), decided_by = p_by WHERE id = p_order_id;
END
$$;

REVOKE ALL ON FUNCTION uniform_create_order(INTEGER, TEXT, JSONB) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION uniform_approve_order(UUID, JSONB, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION uniform_create_order(INTEGER, TEXT, JSONB) TO service_role;
GRANT EXECUTE ON FUNCTION uniform_approve_order(UUID, JSONB, TEXT) TO service_role;

NOTIFY pgrst, 'reload schema';
