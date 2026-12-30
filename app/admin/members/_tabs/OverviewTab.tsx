"use client";
import { useEffect, useState, useMemo } from "react";
import Link from "next/link";
import { kstDate } from "@/lib/kst";
import { EMPTY, Grade, ROW, StatusPill, TABLE_CARD, THEAD } from "./ui";

interface Member {
  id: number;
  email: string;
  name: string;
  phone?: string;
  grade: string;
  status: "active" | "dormant" | "withdrawn";
  created_at: string;
}

function isThisMonth(iso: string) {
  return kstDate(iso).slice(0, 7) === kstDate(new Date().toISOString()).slice(0, 7);
}

// 탭 줄 오른쪽 버튼
export function OverviewActions() {
  return (
    <Link href="/admin/members?tab=list" className="inline-flex min-h-9 items-center rounded-lg bg-blue-600 px-3 text-xs font-semibold text-white hover:bg-blue-700">
      전체 회원 조회
    </Link>
  );
}

export default function OverviewTab() {
  const [members, setMembers]     = useState<Member[]>([]);
  const [loading, setLoading]     = useState(true);
  const [tableError, setTableError] = useState(false);

  useEffect(() => {
    fetch("/api/admin/members")
      .then(r => { if (!r.ok) throw new Error(); return r.json(); })
      .then(d => setMembers(Array.isArray(d) ? d : []))
      .catch(() => setTableError(true))
      .finally(() => setLoading(false));
  }, []);

  const stats = useMemo(() => ({
    total:        members.filter(m => m.status !== "withdrawn").length,
    active:       members.filter(m => m.status === "active").length,
    dormant:      members.filter(m => m.status === "dormant").length,
    withdrawn:    members.filter(m => m.status === "withdrawn").length,
    newThisMonth: members.filter(m => m.status !== "withdrawn" && isThisMonth(m.created_at)).length,
  }), [members]);

  const recent = useMemo(() => members.filter(m => m.status !== "withdrawn").slice(0, 10), [members]);

  return (
    <div className="space-y-3">
      <h2 className="sr-only">회원 현황</h2>

      {!loading && tableError && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          members 테이블 설정이 필요합니다. Supabase에서 SQL 스크립트를 실행해주세요.
        </div>
      )}

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        {[
          { label: "이번달 신규", value: stats.newThisMonth, color: "text-blue-600",    href: "/admin/members?tab=list" },
          { label: "전체 회원",   value: stats.total,        color: "text-slate-900",   href: "/admin/members?tab=list" },
          { label: "활성 회원",   value: stats.active,       color: "text-emerald-600", href: "/admin/members?tab=list" },
          { label: "휴면 회원",   value: stats.dormant,      color: "text-amber-600",   href: "/admin/members?tab=inactive&sub=dormant" },
          { label: "탈퇴 회원",   value: stats.withdrawn,    color: "text-red-500",     href: "/admin/members?tab=inactive&sub=withdrawn" },
        ].map(s => (
          <Link key={s.label} href={s.href} className="rounded-xl border border-[var(--admin-line)] bg-white px-3 py-2.5 transition-colors hover:border-blue-400">
            <p className="text-xs font-medium text-slate-500">{s.label}</p>
            <p className={`mt-1 text-xl font-bold leading-none tabular-nums ${s.color}`}>{loading ? "-" : s.value.toLocaleString()}</p>
          </Link>
        ))}
      </div>

      <div className={TABLE_CARD}>
        <h2 className="border-b border-[var(--admin-line)] px-3 py-2.5 text-sm font-bold text-slate-900">최근 가입 회원</h2>
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="최근 가입 회원 표">
          <table className="w-full min-w-[640px] table-fixed">
            <thead className={THEAD}>
              <tr>
                <th scope="col" className="w-24">가입일</th>
                <th scope="col">이메일</th>
                <th scope="col" className="w-32">이름</th>
                <th scope="col" className="w-36">연락처</th>
                <th scope="col" className="w-28">등급</th>
                <th scope="col" className="w-22">상태</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={6} className={EMPTY}>불러오는 중...</td></tr>
              ) : recent.length === 0 ? (
                <tr><td colSpan={6} className={EMPTY}>가입된 회원이 없습니다.</td></tr>
              ) : recent.map(m => (
                <tr key={m.id} className={`${ROW} hover:bg-slate-50`}>
                  <td className="whitespace-nowrap tabular-nums text-slate-500">{kstDate(m.created_at).slice(2).replaceAll("-", ".")}</td>
                  <td className="truncate text-slate-700" title={m.email}>{m.email}</td>
                  <td className="truncate font-semibold text-slate-800" title={m.name}>{m.name}</td>
                  <td className="truncate tabular-nums text-slate-500">{m.phone || "-"}</td>
                  <td className="truncate"><Grade grade={m.grade} /></td>
                  <td><StatusPill status={m.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
