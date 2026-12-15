-- 지점 SNS(릴스) 마케팅 비용 지원 — 회차(캠페인) + 지점 신청 테이블
-- Supabase SQL Editor(/admin/db-status SQL 에디터)에서 1회 실행하세요.

-- 지원 회차: 기간·금액·조건·공지 문구를 관리자 화면에서 수정한다(5차 이후에도 재사용).
CREATE TABLE IF NOT EXISTS branch_support_campaigns (
  id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  title            TEXT NOT NULL,                       -- 예: SNS(릴스) 마케팅 비용 4차 지원
  start_date       DATE NOT NULL,                       -- 운영 시작일(이 날부터 배너 노출·신청 가능)
  end_date         DATE NOT NULL,                       -- 운영 종료일(포함)
  support_amount   INTEGER NOT NULL DEFAULT 200000,     -- 지점당 지원금(원)
  min_cost         INTEGER NOT NULL DEFAULT 300000,     -- 촬영비 최소 금액(원)
  min_followers    INTEGER NOT NULL DEFAULT 10000,      -- 인플루언서 최소 팔로워
  intro_text       TEXT,                                -- 안내문 본문(줄바꿈 유지)
  contact_text     TEXT,                                -- 문의처 문구
  is_active        BOOLEAN NOT NULL DEFAULT TRUE,       -- FALSE면 지점 화면에 노출 안 함
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 지점 신청: 지점당 회차당 1건(반려 건은 제외 → 반려 시에만 재신청 가능)
CREATE TABLE IF NOT EXISTS branch_support_applications (
  id                BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  campaign_id       BIGINT NOT NULL REFERENCES branch_support_campaigns(id),
  store_id          INTEGER NOT NULL REFERENCES stores(id),
  influencer_handle TEXT NOT NULL,                      -- 인스타그램 계정
  followers         INTEGER NOT NULL,                   -- 팔로워 수
  cost              INTEGER NOT NULL,                   -- 촬영비(원)
  reels_url         TEXT,                               -- 업로드된 릴스 URL
  contact_name      TEXT,
  contact_phone     TEXT,
  files             JSONB NOT NULL DEFAULT '[]',        -- [{kind, path, name, size}] kind: estimate|deposit|insight
  status            TEXT NOT NULL DEFAULT '접수'
                      CHECK (status IN ('접수', '보완요청', '승인', '지급완료', '반려')),
  admin_memo        TEXT,                               -- 지점에도 보이는 안내(보완·반려 사유)
  pay_month         TEXT,                               -- 지급 반영 월(예: 2027-02)
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS branch_support_one_per_store
  ON branch_support_applications (campaign_id, store_id) WHERE status <> '반려';
CREATE INDEX IF NOT EXISTS branch_support_apps_campaign_idx ON branch_support_applications (campaign_id);
CREATE INDEX IF NOT EXISTS branch_support_apps_store_idx ON branch_support_applications (store_id);

ALTER TABLE branch_support_campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE branch_support_applications ENABLE ROW LEVEL SECURITY;
GRANT ALL ON TABLE branch_support_campaigns TO service_role;
GRANT ALL ON TABLE branch_support_applications TO service_role;
GRANT USAGE, SELECT ON SEQUENCE branch_support_campaigns_id_seq TO service_role;
GRANT USAGE, SELECT ON SEQUENCE branch_support_applications_id_seq TO service_role;

-- 4차 지원 기본 회차(이미 있으면 건너뜀)
INSERT INTO branch_support_campaigns (title, start_date, end_date, intro_text, contact_text)
SELECT 'SNS(릴스) 마케팅 비용 4차 지원', '2026-12-21', '2027-01-31',
E'본사에서 지점 인스타그램(릴스) 홍보비를 지원합니다.\n\n■ 지원 내용\n- 지점당 1회, 20만원\n\n■ 인플루언서 조건 (둘 다 충족)\n- 팔로워 1만명 이상\n- 촬영비 30만원 이상\n\n■ 진행 방법\n1. 인플루언서를 직접 섭외하고 계약\n2. 릴스 촬영·업로드\n3. 아래 신청서에 서류 3가지 제출\n   - 촬영비 견적서\n   - 입금내역\n   - 인스타그램 인사이트 캡처 (인플루언서에게 요청)\n4. 승인 후 다음 달 지원금 명세서에 반영\n\n※ 견적서와 입금내역이 없으면 지급되지 않습니다.',
'마케팅팀 서승환 팀장 (010-4324-9916)'
WHERE NOT EXISTS (SELECT 1 FROM branch_support_campaigns);
