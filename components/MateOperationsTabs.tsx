"use client";

import { createContext, useState, type ReactNode } from "react";
import { useRoundPick } from "./MateRoundPick";

/** 탭 줄 오른쪽 자리. 회차 응답의 검색·버튼이 여기에 놓인다. */
export const MateTabToolsSlot = createContext<HTMLElement | null>(null);

/** 운영 중: 회차 응답 · 선정 메이트 · 평가결과. 인원 추가를 누르면 선정 메이트 목록이 열린다. */
export default function MateOperationsTabs({ responses, mates, scores, mateCount }: {
  responses: ReactNode; mates: ReactNode; scores: ReactNode; mateCount: number;
}) {
  const [chosen, setChosen] = useState("responses");
  const { picking } = useRoundPick();
  const [slot, setSlot] = useState<HTMLDivElement | null>(null);
  const current = picking ? "mates" : chosen;
  const tabs = [["responses", "회차 응답", responses], ["mates", `선정 메이트 ${mateCount}`, mates], ["scores", "평가결과", scores]] as const;
  return (
    <MateTabToolsSlot.Provider value={slot}>
    <div className="min-w-0 space-y-2">
      <div role="tablist" aria-label="운영 화면" className="flex flex-wrap items-end gap-4 border-b border-slate-200">
        {tabs.map(([key, label]) => <button key={key} type="button" role="tab" aria-selected={current === key} disabled={picking && key !== "mates"}
          onClick={() => setChosen(key)}
          className={`-mb-px min-h-9 border-b-2 px-1 text-sm font-bold disabled:opacity-40 ${current === key ? "border-blue-600 text-blue-700" : "border-transparent text-slate-500 hover:text-slate-800"}`}>{label}</button>)}
        <div ref={setSlot} hidden={current !== "responses"} className="ml-auto pb-1.5" />
      </div>
      {tabs.map(([key, , content]) => <div key={key} role="tabpanel" hidden={current !== key}>{content}</div>)}
    </div>
    </MateTabToolsSlot.Provider>
  );
}
