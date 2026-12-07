// "금캐러 가자" 프로모션 노출 기간 (한국시간 기준, 종료일 포함).
// 기간이 지나면 지도 마커 아이콘·배너가 자동으로 사라져 이전 상태(W 핀 / 이름만 있는 카드)로 돌아간다.
export const GOLD_PROMO_END = "2026-12-31";

export function isGoldPromoActive(now: Date = new Date()): boolean {
  // en-CA 로케일은 YYYY-MM-DD 형식 → 문자열 비교로 날짜 판단
  const today = now.toLocaleDateString("en-CA", { timeZone: "Asia/Seoul" });
  return today <= GOLD_PROMO_END;
}
