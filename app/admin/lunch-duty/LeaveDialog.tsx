"use client";

import { useEffect, useState } from "react";

const REASONS = ["연차", "타매장 지원", "교육", "기타"];

type Props = {
  dateText: string; // 예: 12/16 (수)
  managers: { name: string; text: string; registered: boolean }[]; // 매장 매니저(registered = 이 날 이미 등록됨)
  pending: boolean;
  onConfirm: (reason: string, names: string[]) => void;
  onClose: () => void;
};

/** 매장 매니저 연차·타매장 지원 등록 팝업 — 사유를 고르고, 빠지는 매니저를 여러 명 선택한다. */
export default function LeaveDialog({ dateText, managers, pending, onConfirm, onClose }: Props) {
  const [reason, setReason] = useState(REASONS[0]);
  const [picked, setPicked] = useState<string[]>([]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const toggle = (name: string, on: boolean) => setPicked(on ? [...picked, name] : picked.filter((n) => n !== name));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label="매니저 연차·타매장 지원 등록" className="w-full max-w-sm space-y-4 rounded-lg bg-white p-4 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div>
          <p className="text-xs text-slate-500">{dateText}</p>
          <h2 className="text-lg font-bold text-slate-900">매니저 연차·타매장 지원 등록</h2>
        </div>
        <label className="block text-sm">
          <span className="mb-1 block font-semibold">사유</span>
          <select value={reason} onChange={(e) => setReason(e.target.value)} className="min-h-11 w-full rounded border border-slate-300 bg-white px-2 text-sm">
            {REASONS.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
        </label>
        <fieldset className="text-sm">
          <legend className="mb-1 font-semibold">{reason === "타매장 지원" ? "타매장 지원 인력" : "해당 매니저"} (복수 선택)</legend>
          {managers.length === 0 ? (
            <p className="text-slate-500">등록된 매장 매니저가 없습니다. 명단 관리에서 먼저 등록해 주세요.</p>
          ) : (
            <ul className="max-h-60 divide-y divide-slate-100 overflow-auto rounded border border-slate-300">
              {managers.map((m) => (
                <li key={m.name}>
                  <label className={`flex min-h-11 items-center gap-2 px-2 ${m.registered ? "text-slate-400" : ""}`}>
                    <input type="checkbox" disabled={m.registered} checked={m.registered || picked.includes(m.name)} onChange={(e) => toggle(m.name, e.target.checked)} />
                    <span>{m.text}</span>
                    {m.registered && <span className="ml-auto text-xs">등록됨</span>}
                  </label>
                </li>
              ))}
            </ul>
          )}
        </fieldset>
        <p className="text-xs text-slate-500">선택한 매니저가 빠진 만큼 사무실 직원이 자동으로 더 투입됩니다.</p>
        <div className="flex gap-2">
          <button type="button" disabled={pending || picked.length === 0} onClick={() => onConfirm(reason, picked)} className="min-h-11 flex-1 rounded bg-[var(--admin-accent)] px-4 text-sm font-semibold text-white disabled:opacity-40">
            {picked.length > 0 ? `${picked.length}명 등록` : "등록"}
          </button>
          <button type="button" onClick={onClose} className="min-h-11 flex-1 rounded border border-slate-300 bg-white text-sm font-semibold">취소</button>
        </div>
      </div>
    </div>
  );
}
