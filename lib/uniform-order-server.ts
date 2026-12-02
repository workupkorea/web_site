// 지점 단체주문 서버 전용: 지점 확인, 주문 조회, 지점 화면용 데이터.
import { createAdminClient, mapFromDb } from "./supabase-server";
import { uniformStockQuantity, type UniformConfig } from "./uniform";
import { toUniformProducts } from "./uniform-map";
import { sumByVariant, variantKey, type BranchProduct, type Order } from "./uniform-order";

export const ORDER_TABLE_MISSING = "지점 주문용 데이터베이스 테이블이 아직 없습니다. SQL을 먼저 실행해 주세요.";

/** 테이블·함수가 아직 만들어지지 않았을 때의 오류 */
export const isMissingSchema = (error: { code?: string } | null) => ["42P01", "42883", "PGRST202", "PGRST205"].includes(error?.code ?? "");

/** 지점 전용 링크의 토큰(매장 목록의 pass_link_token)으로 영업 중인 지점을 찾는다. 매장 목록은 읽기만 한다. */
export async function getOrderStore(token: string): Promise<{ id: number; name: string } | null> {
  if (!token) return null;
  const { data } = await createAdminClient().from("stores").select("id, name").eq("pass_link_token", token).eq("is_active", true).maybeSingle();
  return data;
}

const PAGE = 1000;

/** 최신순 주문과 품목 전체. 서버 응답 한도(1000행)를 넘어도 이어서 읽는다. */
export async function fetchOrders(storeId?: number): Promise<Order[]> {
  const orders: Order[] = [];
  for (let from = 0; ; from += PAGE) {
    let query = createAdminClient()
      .from("uniform_orders")
      .select("id, store_id, store_name, status, memo, reason, created_at, decided_at, items:uniform_order_items(id, product_id, product_name, product_code, color, size, requested, approved)")
      .order("created_at", { ascending: false })
      .order("id")
      .range(from, from + PAGE - 1);
    if (storeId !== undefined) query = query.eq("store_id", storeId);
    const { data, error } = await query;
    if (error) throw error;
    orders.push(...((data ?? []) as Order[]));
    if (!data || data.length < PAGE) return orders;
  }
}

/** 주문할 수 있는 상품과 남은 수량. 다른 지점의 정보는 합계만 반영한다. */
export async function getBranchProducts(config: UniformConfig, storeId: number): Promise<{ products: BranchProduct[]; orders: Order[] }> {
  const ids = config.products.map((pick) => pick.id);
  const [all, rows] = await Promise.all([
    fetchOrders(),
    ids.length ? createAdminClient().from("products").select("*").in("id", ids) : Promise.resolve({ data: [], error: null }),
  ]);
  if (rows.error) throw rows.error;
  const sums = sumByVariant(all);
  const own = all.filter((order) => order.store_id === storeId);

  const products = toUniformProducts(config.products, (rows.data ?? []).map(mapFromDb)).flatMap((product) => {
    const pick = config.products.find((p) => p.id === product.id)!;
    const colors = (product.colors.length ? product.colors : [{ name: "", hex: "transparent" }]).map((color) => ({
      ...color,
      sizes: (product.sizes.length ? product.sizes : ["FREE"]).map((size) => {
        const total = uniformStockQuantity(pick, color.name, size);
        const sum = sums.get(variantKey(product.id, color.name, size));
        return { size, left: total === null ? null : Math.max(0, total - (sum?.approved ?? 0)), waiting: sum?.pending ?? 0 };
      }),
    }));
    // 재고를 하나도 입력하지 않은 상품은 보여주지 않는다.
    if (!colors.some((color) => color.sizes.some((size) => size.left !== null))) return [];
    const used = own.reduce((total, order) => total + order.items.reduce((sum, item) =>
      sum + (item.product_id !== product.id ? 0 : order.status === "pending" ? item.requested : order.status === "approved" ? item.approved : 0), 0), 0);
    return [{ id: product.id, name: product.name, code: pick.code, image: product.images[0] ?? "", limit: pick.storeLimit ?? 0, used, colors }];
  });
  return { products, orders: own };
}
