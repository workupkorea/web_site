import type { ReactNode } from "react";

export default function ActivitySummary({ label, fields, inline = false }: {
  label: string;
  /** 항목명은 왼쪽, 수치는 오른쪽 끝에 한 줄로 놓는다. */
  inline?: boolean;
  fields: { label: ReactNode; value: string; emphasize?: boolean }[];
}) {
  return <dl aria-label={label} className="grid grid-cols-[repeat(auto-fit,minmax(106px,1fr))] gap-px overflow-hidden rounded-md border border-slate-200 bg-slate-200">
    {fields.map(({ label, value, emphasize }, index) => <div key={index} className={`min-w-0 px-3 py-2 ${inline ? "flex items-baseline justify-between gap-2" : ""} ${emphasize ? "bg-blue-100 text-blue-950" : "bg-white"}`}>
      <dt className={`text-xs font-medium ${emphasize ? "text-blue-900" : "text-slate-600"}`}>{label}</dt>
      <dd className={`break-words text-sm font-bold tabular-nums ${inline ? "text-right" : "mt-0.5"}`}>{value}</dd>
    </div>)}
  </dl>;
}
