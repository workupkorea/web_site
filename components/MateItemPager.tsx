"use client";

import { useState, type ReactNode } from "react";

/** 셀 안에서 품목을 한 개씩 넘겨 보는 목록. 1개면 그대로 보여준다. 행 높이가 품목 수만큼 늘어나지 않게 한다. */
export function MateItemPager({ items, label = "품목" }: { items: ReactNode[]; label?: string }) {
  const [index, setIndex] = useState(0);
  if (items.length <= 1) return <>{items[0] ?? null}</>;
  const current = Math.min(index, items.length - 1);
  const step = (delta: number) => setIndex((current + delta + items.length) % items.length);
  const arrow = "inline-flex size-9 shrink-0 items-center justify-center rounded text-slate-600 hover:bg-slate-100 hover:text-blue-800 focus-visible:outline-2 focus-visible:outline-blue-800 md:size-7";
  return (
    <div role="group" aria-label={`${label} ${current + 1}/${items.length}`} className="flex items-center justify-center gap-1">
      <button type="button" onClick={() => step(-1)} aria-label={`이전 ${label}`} className={arrow}>
        <svg aria-hidden="true" className="size-4" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="m12 5-5 5 5 5" /></svg>
      </button>
      <div className="flex min-w-0 flex-1 items-baseline justify-center gap-1.5 break-keep" aria-live="polite">
        <span className="shrink-0 text-xs tabular-nums text-slate-400">{current + 1}/{items.length}</span>
        <div className="min-w-0">{items[current]}</div>
      </div>
      <button type="button" onClick={() => step(1)} aria-label={`다음 ${label}`} className={arrow}>
        <svg aria-hidden="true" className="size-4" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="m8 5 5 5-5 5" /></svg>
      </button>
    </div>
  );
}
