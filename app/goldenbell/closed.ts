import type { EventPhase, PromotionEvent } from "@/app/admin/promotions/entries/events";

/**
 * 응모 기간이 아닐 때의 응모 화면.
 * 시작일이 정해진 예정 이벤트는 실제 화면을 그대로 보여주고 응모 버튼만 시작 시각(한국시간 0시)까지 끈다(apply.js).
 * 그 밖에는 입력 폼을 숨기고 안내와 매장 찾기를 보여준다. 응모 확인은 남긴다. 접수 차단은 서버가 따로 한다.
 */
export function renderClosedPage(html: string, event: PromotionEvent | null, phase: EventPhase) {
  const start = event?.start;
  if (phase === "planned" && start) {
    return html.replace('<body class="luckup">', `<body class="luckup" data-opens-at="${start}T00:00:00+09:00">`);
  }
  const [title, text] = !event
    ? ["테스트 링크가 만료됐어요", "관리자에게 새 링크를 받아 주세요."]
    : phase === "planned"
    ? ["이벤트 시작 전이에요", "곧 응모를 시작해요."]
    : ["이벤트가 종료되었어요", "참여해 주셔서 감사합니다."];
  const notice = `<div class="closed-notice" role="status"><strong>${title}</strong><p>${text}</p><a href="/store">가까운 매장 찾기</a></div>`;
  return html
    .replace('<body class="luckup">', '<body class="luckup event-closed">')
    .replace('<div id="entry-intro">', `${notice}\n    <div id="entry-intro">`);
}

/** 직원 테스트 링크로 들어온 응모 화면 */
export function renderTestPage(html: string) {
  return html
    .replace('<body class="luckup">', '<body class="luckup event-test">')
    .replace('<main class="page">', '<main class="page">\n  <p class="test-banner" role="status">테스트 모드 · 이 화면의 응모는 실제 추첨에 포함되지 않아요.</p>');
}
