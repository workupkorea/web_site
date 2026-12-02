import "@/public/admin-ui.css";

// 단독 페이지 — 사이트 헤더·푸터 없이 관리자 화면과 같은 스타일로 표시한다(루트 레이아웃에서 크롬 숨김 처리).
export default function LunchDutyLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
