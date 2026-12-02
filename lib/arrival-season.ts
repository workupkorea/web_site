// 입고일 → 시즌 코드. SS: 2~7월 / FW: 8~12월·익년 1월(1월은 전년도 FW).
// 시즌 경계 조정이 필요하면 이 함수만 고치면 됨. (관리자 목록·판매 아카이브가 함께 사용)
export function seasonOf(iso: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso ?? "");
  if (!m) return "";
  const y = +m[1], mo = +m[2];
  if (mo === 1)           return `${String(y - 1).slice(2)}FW`;
  if (mo >= 2 && mo <= 7) return `${String(y).slice(2)}SS`;
  return `${String(y).slice(2)}FW`;
}

// 현재 운영 시즌 — 매장입고일이 아직 안 잡힌 상품의 기본 시즌
export const DEFAULT_SEASON = "26FW";

// 상품 상세에서 고를 수 있는 시즌 목록 (최신순). 지나간 시즌은 뺀다 — 시즌이 바뀌면 여기와 DEFAULT_SEASON을 갱신.
// (이미 지난 시즌으로 저장된 상품은 드롭다운에 그 값이 자동으로 보인다)
export const SEASON_OPTIONS = ["27SS", "26FW"];

// 표시용 시즌: 관리자가 직접 지정한 값 > 입고일 기준 자동 분류 > 기본 시즌.
// 시즌은 구글 시트에서 오지 않으므로 직접 지정값은 arrival_overrides.season에 따로 저장한다.
export function resolveSeason(p: { season?: string; arrivalDate?: string }) {
  return p.season || seasonOf(p.arrivalDate ?? "") || DEFAULT_SEASON;
}
