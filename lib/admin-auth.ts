// 관리자 인증 — 통합 회원(members) 기반.
// 별도 관리자 로그인 없이, 로그인한 회원(wu-member) 중 grade="관리자" 인 사람만 관리자로 본다.
// 관리자 승급/강등은 /admin/members 에서 등급을 변경해 처리한다.
// (cookies/service-role 키를 쓰므로 서버 컴포넌트·route handler 에서만 import 할 것.)
import { cookies } from "next/headers";
import { createAdminClient } from "./supabase-server";
import { ADMIN_SESSION_COOKIE, verifyAdminSession } from "./admin-session";

export const ADMIN_GRADE = "관리자";
export const SUPER_ADMIN_GRADE = "S관리자";
// 지점 점주 — 관리자 화면은 못 들어가고 전단 스튜디오만 쓴다.
export const OWNER_GRADE = "점주";
const ADMIN_GRADES = [ADMIN_GRADE, SUPER_ADMIN_GRADE];
export const SIGNED_SESSION_GRADES = [...ADMIN_GRADES, OWNER_GRADE];

export type AdminMember = {
  id: string | number;
  name: string;
  email: string;
  grade: string;
  status: string;
};

// 서명된 세션을 가진 활성 회원이 허용 등급이면 회원 정보를, 아니면 null 을 반환한다.
async function getSessionMember(grades: string[]): Promise<AdminMember | null> {
  try {
    const store = await cookies();
    const memberId = store.get("wu-member")?.value;
    const session = store.get(ADMIN_SESSION_COOKIE)?.value;
    if (!memberId || !session) return null;

    const sb = createAdminClient();
    const { data } = await sb
      .from("members")
      .select("id, name, email, grade, status, password_hash")
      .eq("id", memberId)
      .maybeSingle();

    if (!data || data.status !== "active") return null;
    if (!grades.includes(data.grade)) return null;
    const { password_hash: passwordHash, ...admin } = data;
    if (!passwordHash || !verifyAdminSession(session, String(admin.id), passwordHash)) return null;
    return admin as AdminMember;
  } catch {
    return null;
  }
}

// 현재 요청의 로그인 회원이 관리자면 회원 정보를, 아니면 null 을 반환한다.
export async function getAdminMember(): Promise<AdminMember | null> {
  return getSessionMember(ADMIN_GRADES);
}

// 전단 스튜디오 전용 — 관리자 + 점주. 다른 관리자 기능에는 쓰지 말 것.
export async function getPrintStudioMember(): Promise<AdminMember | null> {
  return getSessionMember(SIGNED_SESSION_GRADES);
}

// 관리자 페이지/ API 보호용 불리언 체크.
export async function isAdmin(): Promise<boolean> {
  return (await getAdminMember()) !== null;
}

// S관리자 전용 체크 (S관리자만 true).
export async function isSuperAdmin(): Promise<boolean> {
  const m = await getAdminMember();
  return m?.grade === SUPER_ADMIN_GRADE;
}
