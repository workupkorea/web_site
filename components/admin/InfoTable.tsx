import type { ReactNode } from "react";

// 상세 패널의 연락·부가 정보 표 (문의 관리 · 회원 조회 공용)
export default function InfoTable({ rows }: { rows: readonly (readonly [string, ReactNode])[] }) {
  if (!rows.length) return null;
  return (
    <dl className="divide-y divide-slate-200 overflow-hidden rounded-lg border border-slate-200 text-[13px]">
      {rows.map(([label, value]) => (
        <div key={label} className="grid grid-cols-[6.5rem_minmax(0,1fr)]">
          <dt className="flex items-center bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-600">{label}</dt>
          <dd className="px-3 py-2 text-slate-800 [overflow-wrap:anywhere]">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function PhoneValue({ phone }: { phone: string }) {
  return (
    <span className="flex flex-wrap items-center justify-between gap-2">
      <span className="tabular-nums">{phone}</span>
      <a href={`tel:${phone}`} className="rounded-md bg-blue-50 px-2 py-0.5 text-xs font-semibold text-blue-600 hover:bg-blue-100">전화걸기</a>
    </span>
  );
}
