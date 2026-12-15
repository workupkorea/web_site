-- 지점 마케팅 지원: 지급완료를 지점이 확인하면 출고패스 배너를 숨기기 위한 컬럼
-- Supabase SQL Editor(/admin/db-status SQL 에디터)에서 1회 실행하세요.
ALTER TABLE branch_support_applications ADD COLUMN IF NOT EXISTS acknowledged_at TIMESTAMPTZ;
