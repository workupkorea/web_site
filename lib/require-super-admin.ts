import { redirect } from "next/navigation";
import { getAdminMember, SUPER_ADMIN_GRADE } from "./admin-auth";

/** S관리자 전용 화면 보호 — 비로그인은 로그인으로, 일반 관리자는 대시보드로 보낸다. */
export async function requireSuperAdminPage() {
  const admin = await getAdminMember();
  if (!admin) redirect("/member/login?from=admin");
  if (admin.grade !== SUPER_ADMIN_GRADE) redirect("/admin");
}
