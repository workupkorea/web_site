"use client";

import { useEffect, useState } from "react";
import type { LunchDay, LunchMember } from "@/lib/lunch-duty";
import { isExcluded, staffOf } from "@/lib/lunch-duty";
import type { CellRef } from "./actions";

const WEEKDAY_LABELS = ["일", "월", "화", "수", "목", "금", "토"];
const SUPPORT_LABELS = ["1차", "2차"];

type Props = {
  cell: CellRef;
  days: LunchDay[];
  roster: LunchMember[];
  pending: boolean;
  label: (name: string | null) => string;
  onSwap: (target: CellRef) => void;
  onReplace: (name: string) => void;
  onClose: () => void;
};

const dateLabel = (date: string) => `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))} (${WEEKDAY_LABELS[new Date(`${date}T00:00:00Z`).getUTCDay()]})`;

/** 근무 칸을 눌렀을 때 뜨는 팝업 — 다른 날 근무자와 교환하거나, 다른 직원으로 대체한다. */
export default function SwapDialog({ cell, days, roster, pending, label, onSwap, onReplace, onClose }: Props) {
  const day = days.find((d) => d.date === cell.date);
  const [mode, setMode] = useState<"swap" | "replace">("swap");
  const [targetDate, setTargetDate] = useState(cell.date);
  const [targetIdx, setTargetIdx] = useState("");
  const [person, setPerson] = useState("");

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  if (!day) return null;
  const current = day.support[cell.idx];

  const dateOptions = days.filter((d) => !d.full && d.support.length > 0);
  const targetDay = days.find((d) => d.date === targetDate);
  const slotOptions = (targetDay?.support ?? [])
    .map((name, idx) => ({ name, idx }))
    .filter((s) => !(targetDate === cell.date && s.idx === cell.idx));
  const candidates = staffOf(roster).filter((m) => !day.support.includes(m.name) && !day.leaves.includes(m.name) && !isExcluded(m, day.date)).sort((a, b) => a.name.localeCompare(b.name, "ko"));

  const field = "min-h-11 w-full rounded border border-slate-300 bg-white px-2 text-sm";
  const primary = "min-h-11 w-full rounded bg-[var(--admin-accent)] px-4 text-sm font-semibold text-white disabled:opacity-40";
  const tab = (active: boolean) =>
    `min-h-11 flex-1 rounded border text-sm font-semibold ${active ? "border-[var(--admin-accent)] bg-blue-50 text-[var(--admin-accent)]" : "border-slate-300 bg-white"}`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="근무 변경"
        className="w-full max-w-sm space-y-4 rounded-lg bg-white p-4 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div>
          <p className="text-xs text-slate-500">{dateLabel(cell.date)} · {SUPPORT_LABELS[cell.idx]}</p>
          <h2 className="text-lg font-bold text-slate-900">{label(current)}</h2>
        </div>

        <div className="flex gap-2">
          <button type="button" className={tab(mode === "swap")} onClick={() => setMode("swap")}>다른 날 근무자와 교환</button>
          <button type="button" className={tab(mode === "replace")} onClick={() => setMode("replace")}>다른 직원으로 대체</button>
        </div>

        {mode === "swap" ? (
          <div className="space-y-3">
            <label className="block text-sm">
              <span className="mb-1 block font-semibold">날짜</span>
              <select value={targetDate} onChange={(e) => { setTargetDate(e.target.value); setTargetIdx(""); }} className={field}>
                {dateOptions.map((d) => <option key={d.date} value={d.date}>{dateLabel(d.date)}</option>)}
              </select>
            </label>
            <label className="block text-sm">
              <span className="mb-1 block font-semibold">바꿀 사람</span>
              <select value={targetIdx} onChange={(e) => setTargetIdx(e.target.value)} className={field}>
                <option value="">선택</option>
                {slotOptions.map((s) => <option key={s.idx} value={s.idx}>{SUPPORT_LABELS[s.idx]} · {label(s.name)}</option>)}
              </select>
            </label>
            <p className="text-xs text-slate-500">두 사람의 날짜가 서로 바뀝니다.</p>
            <button type="button" disabled={pending || targetIdx === ""} className={primary} onClick={() => onSwap({ date: targetDate, idx: Number(targetIdx) })}>
              교환하기
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            <label className="block text-sm">
              <span className="mb-1 block font-semibold">대신 근무할 직원</span>
              <select value={person} onChange={(e) => setPerson(e.target.value)} className={field}>
                <option value="">선택</option>
                {candidates.map((m) => <option key={m.name} value={m.name}>{label(m.name)}</option>)}
              </select>
            </label>
            <p className="text-xs text-slate-500">이 칸만 바뀌고 다른 날짜 배정은 그대로입니다.</p>
            <button type="button" disabled={pending || !person} className={primary} onClick={() => onReplace(person)}>
              대체하기
            </button>
          </div>
        )}

        <button type="button" onClick={onClose} className="min-h-11 w-full rounded border border-slate-300 bg-white text-sm font-semibold">닫기</button>
      </div>
    </div>
  );
}
