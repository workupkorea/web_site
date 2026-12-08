"use client";

import { useEffect, useState } from "react";

type Props = {
  dateText: string; // 예: 12/16 (수)
  managers: { name: string; text: string; status: string | null }[]; // status 가 있으면 선택 불가(근무·부재·추가됨)
  pending: boolean;
  onConfirm: (names: string[]) => void;
  onClose: () => void;
};

/** 인원 부족 시 그 날만 매장에 투입할 매니저를 고르는 팝업. */
export default function ExtraDialog({ dateText, managers, pending, onConfirm, onClose }: Props) {
  const [picked, setPicked] = useState<string[]>([]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const toggle = (name: string, on: boolean) => setPicked(on ? [...picked, name] : picked.filter((n) => n !== name));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label="매니저 인원 추가" className="w-full max-w-sm space-y-4 rounded-lg bg-white p-4 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div>
          <p className="text-xs text-slate-500">{dateText}</p>
          <h2 className="text-lg font-bold text-slate-900">매니저 인원 추가</h2>
        </div>
        <fieldset className="text-sm">
          <legend className="mb-1 font-semibold">추가할 매니저 (복수 선택)</legend>
          <ul className="max-h-60 divide-y divide-slate-100 overflow-auto rounded border border-slate-300">
            {managers.map((m) => (
              <li key={m.name}>
                <label className={`flex min-h-11 items-center gap-2 px-2 ${m.status ? "text-slate-400" : ""}`}>
                  <input type="checkbox" disabled={!!m.status} checked={picked.includes(m.name)} onChange={(e) => toggle(m.name, e.target.checked)} />
                  <span>{m.text}</span>
                  {m.status && <span className="ml-auto text-xs">{m.status}</span>}
                </label>
              </li>
            ))}
          </ul>
        </fieldset>
        <p className="text-xs text-slate-500">추가한 매니저만큼 사무실 지원 인원이 자동으로 줄어듭니다.</p>
        <div className="flex gap-2">
          <button type="button" disabled={pending || picked.length === 0} onClick={() => onConfirm(picked)} className="min-h-11 flex-1 rounded bg-emerald-600 px-4 text-sm font-semibold text-white disabled:opacity-40">
            {picked.length > 0 ? `${picked.length}명 추가` : "추가"}
          </button>
          <button type="button" onClick={onClose} className="min-h-11 flex-1 rounded border border-slate-300 bg-white text-sm font-semibold">취소</button>
        </div>
      </div>
    </div>
  );
}
