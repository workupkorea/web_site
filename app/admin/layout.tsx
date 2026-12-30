import { redirect } from "next/navigation";
import Link from "next/link";
import AdminShellGate from "@/components/AdminShellGate";
import AdminLogoutButton from "@/components/AdminLogoutButton";
import VercelStatusBadge from "@/components/VercelStatusBadge";
import { getAdminMember, SUPER_ADMIN_GRADE } from "@/lib/admin-auth";
import "@/public/admin-ui.css";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  // 통합 회원 인증: 로그인한 회원 중 grade="관리자" 인 경우만 접근 허용.
  const admin = await getAdminMember();
  if (!admin) {
    redirect("/member/login?from=admin");
  }
  const superAdmin = admin.grade === SUPER_ADMIN_GRADE;
  return (
    <div className="admin-ui min-h-screen flex flex-col">
      {/* 상단 헤더 */}
      <header className="bg-white h-12 flex items-center justify-between px-3 sm:px-6 flex-shrink-0 z-20 border-b border-[var(--admin-line)]">
        <div className="flex items-center gap-3 sm:gap-5">
          <Link href="/admin" className="flex items-center gap-2 group" title="대시보드로 이동">
            <span aria-hidden="true" className="grid h-7 w-7 place-items-center rounded-lg bg-[var(--admin-accent)] text-sm font-black text-white">W</span>
            <p className="text-[var(--admin-accent)] font-bold text-base tracking-wide leading-none">WORKUP ADMIN</p>
          </Link>
        </div>
        <div className="flex items-center gap-1.5 sm:gap-3">
          {superAdmin && <VercelStatusBadge />}
          <span className="text-slate-700 text-sm font-semibold hidden sm:inline">
            {admin.name} <span className="text-slate-300">·</span>{" "}
            {superAdmin
              ? <span className="text-amber-600 font-bold">S관리자</span>
              : "관리자"}
          </span>
          <span aria-hidden="true" className="h-4 w-px bg-slate-300" />
          <a
            href="/"
            target="_blank"
            aria-label="사이트보기"
            className="inline-flex min-h-9 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-xs font-semibold text-slate-600 transition-colors hover:bg-blue-50 hover:text-blue-700"
          >
            <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
            </svg>
            <span className="hidden sm:inline">사이트보기</span>
          </a>
          <span aria-hidden="true" className="h-4 w-px bg-slate-300" />
          <Link
            href="/admin/lunch-duty"
            className="inline-flex min-h-9 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-xs font-semibold text-slate-600 transition-colors hover:bg-blue-50 hover:text-blue-700"
          >
            <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4l3 2M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            매장스케줄
          </Link>
          <span aria-hidden="true" className="h-4 w-px bg-slate-300" />
          <Link
            href="/arrival"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-9 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-xs font-semibold text-slate-600 transition-colors hover:bg-blue-50 hover:text-blue-700"
          >
            <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
            </svg>
            입고스케줄
            <svg className="h-3 w-3 opacity-60" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
            </svg>
            <span className="sr-only">(새 창)</span>
          </Link>
          <span aria-hidden="true" className="h-4 w-px bg-slate-300" />
          <Link
            href="/notices"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-9 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-xs font-semibold text-slate-600 transition-colors hover:bg-blue-50 hover:text-blue-700"
          >
            <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 5H5v16h14V5h-4M9 3h6v4H9zM8 14l3 3 5-6" />
            </svg>
            출고패스
            <svg className="h-3 w-3 opacity-60" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
            </svg>
            <span className="sr-only">(새 창)</span>
          </Link>
          <span aria-hidden="true" className="h-4 w-px bg-slate-300" />
          <AdminLogoutButton />
        </div>
      </header>

      {/* 본문 */}
      <div className="flex flex-1 overflow-hidden">
        <AdminShellGate superAdmin={superAdmin}>{children}</AdminShellGate>
      </div>
    </div>
  );
}
