-- 매장별 '신규매장 표시' 스위치 (기본 켜짐: 등록·재활성 후 60일 자동 노출)
ALTER TABLE stores ADD COLUMN IF NOT EXISTS show_new BOOLEAN NOT NULL DEFAULT true;
