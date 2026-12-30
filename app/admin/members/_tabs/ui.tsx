"use client";
import Link from "next/link";
import CountBadge from "@/components/admin/CountBadge";

// 회원 관리 4개 탭이 함께 쓰는 모양(문의 관리 화면과 같은 기준)
export const CARD = "rounded-xl border border-[var(--admin-line)] bg-white";
export const TABLE_CARD = `${CARD} overflow-hidden`;
export const THEAD = "border-b border-[var(--admin-line)] bg-slate-50 text-xs text-slate-600 [&_th]:whitespace-nowrap [&_th]:px-2.5 [&_th]:py-2";
export const ROW = "border-b border-slate-200 text-[13px] [&>td]:px-2.5 [&>td]:py-1";
export const CHECK = "h-4 w-4 cursor-pointer accent-blue-600";
export const FIELD = "rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-blue-400 focus:outline-none";
export const BTN = "rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:border-slate-400 disabled:opacity-40";
export const BTN_PRIMARY = "rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-40";
export const BTN_DANGER_TEXT = "px-1 text-xs text-red-500 hover:underline disabled:opacity-40";
export const EMPTY = "py-14 text-center text-sm text-slate-400";

export const GRADE_TEXT: Record<string, string> = {
  일반회원: "text-slate-600",
  VIP: "text-amber-700",
  VVIP: "text-purple-700",
  도매회원: "text-blue-600",
  거래처: "text-emerald-700",
  점주: "text-orange-600",
  관리자: "text-red-600",
  S관리자: "text-red-700",
};

export const STATUS_LABEL: Record<string, string> = { active: "활성", dormant: "휴면", withdrawn: "탈퇴" };
const STATUS_STYLE: Record<string, string> = {
  active: "bg-emerald-50 text-emerald-700",
  dormant: "bg-amber-50 text-amber-700",
  withdrawn: "bg-red-50 text-red-600",
};

export function Grade({ grade }: { grade: string }) {
  return <span className={`whitespace-nowrap font-semibold ${GRADE_TEXT[grade] ?? "text-slate-600"}`}>{grade}</span>;
}

export function StatusPill({ status, label }: { status: string; label?: string }) {
  return (
    <span className={`inline-block whitespace-nowrap rounded-full px-2 text-[13px] font-semibold ${STATUS_STYLE[status] ?? "bg-slate-100 text-slate-500"}`}>
      {label ?? STATUS_LABEL[status] ?? status}
    </span>
  );
}

export function Segmented<T extends string>({ label, value, options, onChange }: {
  label: string;
  value: T;
  options: readonly (readonly [T, string, number?])[];
  onChange: (v: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap items-center gap-0.5 rounded-lg bg-slate-100 p-0.5">
      {options.map(([v, text, count]) => (
        <button key={v} type="button" onClick={() => onChange(v)} aria-pressed={value === v}
          className={`rounded-md px-2.5 py-1 text-[11px] font-semibold ${value === v ? "bg-white text-blue-600 shadow-sm" : "text-slate-600 hover:text-slate-900"}`}>
          {text}
          {count !== undefined && <CountBadge value={count} active={value === v} />}
        </button>
      ))}
    </div>
  );
}

// 휴면·탈퇴 전환 칩
export function InactiveChips({ current, members }: { current: "dormant" | "withdrawn"; members: { status: string }[] }) {
  return (
    <div className="flex flex-wrap gap-2">
      {([["dormant", "휴면 회원"], ["withdrawn", "탈퇴 회원"]] as const).map(([key, label]) => (
        <Link key={key} href={`/admin/members?tab=inactive&sub=${key}`} replace aria-current={current === key ? "page" : undefined}
          className={`rounded-full border px-3.5 py-1.5 text-xs ${current === key ? "border-blue-300 bg-blue-50 font-semibold text-blue-600" : "border-slate-200 bg-white font-medium text-slate-600 hover:border-slate-400"}`}>
          {label}
          <CountBadge value={members.filter((m) => m.status === key).length} active={current === key} />
        </Link>
      ))}
    </div>
  );
}
