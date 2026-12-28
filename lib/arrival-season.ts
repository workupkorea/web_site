// 입고 스케쥴의 시즌. 시즌은 날짜가 아니라 "어느 시트에서 왔는가"로 정한다.
// 현재 시즌과 연결된 시트는 DB(arrival_season_config)에 있고, 관리자 화면의 "시즌 추가"로 바꾼다.

/** 설정 테이블을 만들기 전의 시즌 (26FW 시트는 연결을 끊은 상태) */
export const FIRST_SEASON = "26FW";

/** 시즌명 형식: 27SS, 27FW */
export const SEASON_NAME = /^\d{2}(SS|FW)$/;

// 상품 상세에서 고를 수 있는 시즌 목록 (최신순)
export const SEASON_OPTIONS = ["27SS", "26FW"];

// 표시용 시즌: 상품에 담긴 값(직접 지정 > 현재 시즌) > 첫 시즌
export function resolveSeason(p: { season?: string }) {
  return p.season || FIRST_SEASON;
}
