"use client";
import { useRouter } from "next/navigation";

// 통합 회원 세션(wu-member) 로그아웃. 관리자 대시보드 헤더에서 사용.
export default function AdminLogoutButton() {
  const router = useRouter();

  const handleLogout = async () => {
    await fetch("/api/member/logout", { method: "POST" });
    router.push("/member/login");
    router.refresh();
  };

  return (
    <button
      onClick={handleLogout}
      className="whitespace-nowrap text-xs font-semibold text-slate-600 border border-slate-200 bg-white px-3 py-1.5 rounded-lg transition-colors hover:border-slate-400 hover:text-slate-900"
    >
      로그아웃
    </button>
  );
}
