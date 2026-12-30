import { redirect } from "next/navigation";

// 사이트 관리 › 레이아웃 탭으로 이동 — 기존 주소(즐겨찾기 등)는 넘겨준다
export default function Page() {
  redirect("/admin/main/layout?tab=partnership");
}
