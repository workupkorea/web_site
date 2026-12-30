"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import { assignMateProducts, removeMateFromActivity } from "@/app/admin/mate/activities/actions";
import { MATE_STYLES } from "@/lib/mate";
import MateFeedStyleIcon from "./MateFeedStyleIcon";
import { useRoundPick } from "./MateRoundPick";

const chip = "inline-flex min-h-11 items-center gap-1 rounded-md border px-3 text-sm font-bold md:min-h-9";

/** 활동 회차 바의 "인원 추가" 버튼. 이 회차를 아래 목록에 알리고, 누르면 선택 모드를 켠다. */
export function MateRoundAddButton({ activity, assigned, activityLabel, styles }: { activity: number; assigned: string[]; activityLabel?: string; styles?: string[] }) {
  const { picking, setPicking, setTarget } = useRoundPick();
  const assignedKey = assigned.join(",");
  const stylesKey = styles?.join(",") ?? "";

  // 회차가 바뀌거나 사라지면 선택 모드도 끈다.
  useEffect(() => {
    setTarget({ activity, assigned: assignedKey ? assignedKey.split(",") : [], label: activityLabel, styles: stylesKey ? stylesKey.split(",") : [] });
    return () => {
      setTarget(null);
      setPicking(false);
    };
  }, [activity, assignedKey, activityLabel, stylesKey, setTarget, setPicking]);

  // 선택 모드는 이 버튼을 눌렀을 때만 켜진다. 선정을 마친 뒤에는 선택 컬럼이 보이지 않는다.
  return <button type="button" aria-pressed={picking} onClick={() => setPicking(!picking)}
    className={`inline-flex min-h-9 items-center justify-center rounded-md border px-3 text-sm font-bold ${picking ? "border-blue-800 bg-blue-800 text-white" : "border-slate-300 bg-white text-slate-800 hover:bg-slate-50"}`}>
    {picking ? "인원 추가 닫기" : "인원 추가"}
  </button>;
}

/** "인원 추가"를 누르면 바 아래에 열린다. 전체 대상을 한 번에 추가하거나 아래 운영 중 목록에서 체크한 인원을 추가한다. */
export function MateRoundAddPanel({ round, activity, assigned, everyone, products }: {
  round: number;
  activity: number;
  /** 이미 이 회차에 들어 있는 메이트 */
  assigned: string[];
  /** 아직 이 회차에 없는 선정 메이트 전체(피드 스타일 구분 없음) */
  everyone: { id: string; styles: string[] }[];
  products: { id: string; name: string }[];
}) {
  const pick = useRoundPick();
  const [message, setMessage] = useState("");
  const [pending, startTransition] = useTransition();
  // 제품은 항상 모두 보낸다. 여러 제품 중 고를 개수는 회차 설정에서 정한다.
  const chosen = products.map((product) => product.id);
  const selected = pick.selected.filter((id) => !assigned.includes(id));

  function add(ids: string[], empty: string) {
    if (!ids.length) { window.alert(empty); return; }
    if (!chosen.length) { window.alert("보낼 제품을 선택해 주세요."); return; }
    startTransition(async () => {
      let result: Awaited<ReturnType<typeof assignMateProducts>>;
      try {
        result = await assignMateProducts(round, activity, ids, chosen);
      } catch {
        result = { error: "인원을 추가하지 못했습니다. 잠시 후 다시 시도해 주세요." };
      }
      setMessage(result.error ?? "");
      if (result.error) window.alert(result.error);
      if (result.success) pick.clear();
    });
  }

  return (
    <div className="space-y-2">
      {pick.picking && <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-x border-b border-slate-200 bg-blue-50/50 px-3 py-2">
        <div className="flex flex-wrap items-center gap-2">
          {(Object.keys(MATE_STYLES) as (keyof typeof MATE_STYLES)[]).map((style) => {
            const ids = everyone.filter((person) => person.styles.includes(style)).map((person) => person.id);
            const on = ids.length > 0 && ids.every((id) => pick.selected.includes(id));
            return <button key={style} type="button" disabled={!ids.length || pending} aria-pressed={on}
              onClick={() => pick.setSelected(on ? pick.selected.filter((id) => !ids.includes(id)) : [...new Set([...pick.selected, ...ids])])}
              className={chip + (on ? " border-blue-800 bg-blue-800 text-white" : " border-slate-300 bg-white text-slate-800") + " disabled:opacity-40"}>
              <MateFeedStyleIcon style={style} />{MATE_STYLES[style]} {ids.length}명
            </button>;
          })}
        </div>
        <span className="ml-auto flex flex-wrap items-center gap-2">
          <button type="button" disabled={pending} onClick={() => add(everyone.map((person) => person.id), "추가할 수 있는 메이트가 없습니다. 이미 모두 추가했거나 개인 링크를 발급하지 않았습니다.")}
            className={chip + " border-blue-800 bg-white text-blue-900 disabled:opacity-40"}>
            {pending ? "추가 중…" : `전체 대상 추가 (${everyone.length}명)`}
          </button>
          <button type="button" disabled={pending} onClick={() => add(selected, "아래 목록에서 추가할 메이트를 먼저 선택해 주세요. 개인 링크를 발급하지 않은 메이트는 선택할 수 없습니다.")}
            className={chip + " border-slate-900 bg-slate-900 text-white disabled:opacity-40"}>
            {selected.length ? `선택한 ${selected.length}명 추가` : "목록에서 선택"}
          </button>
        </span>
        {message && <p role="alert" className="w-full text-sm text-red-700">{message}</p>}
      </div>}
    </div>
  );
}

export function MateRoundRemove({ round, activity, id, name, activityLabel = `${activity}회차`, label = "제외" }: { round: number; activity: number; id: string; name: string; activityLabel?: string; label?: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [reason, setReason] = useState("");
  const [message, setMessage] = useState("");
  const [pending, startTransition] = useTransition();

  function open() {
    setReason("");
    setMessage("");
    dialog.current?.showModal();
  }

  function remove() {
    startTransition(async () => {
      try {
        const result = await removeMateFromActivity(round, activity, id, reason);
        setMessage(result.error ?? "");
        if (!result.error) dialog.current?.close();
      } catch {
        setMessage("제외 여부를 확인하지 못했습니다. 새로고침해 주세요.");
      }
    });
  }

  return (
    <>
      <button type="button" onClick={open} aria-label={`${name} 회차에서 제외`}
        className="min-h-11 rounded-md border border-slate-300 px-2 text-xs font-bold text-slate-700 hover:bg-slate-100 md:min-h-7">{label}</button>
      <dialog ref={dialog} aria-labelledby={titleId} className="fixed inset-0 m-auto w-[min(24rem,calc(100vw-2rem))] rounded-lg border border-slate-200 p-4 text-left text-slate-900 shadow-xl backdrop:bg-slate-900/40">
        <h3 id={titleId} className="text-sm font-bold">{name}님을 {activityLabel}에서 제외</h3>
        <p className="mt-1 text-xs text-slate-600">저장된 응답은 지워집니다. 사유는 수정 히스토리에 남습니다.</p>
        <label className="mt-3 block text-xs font-bold">제외 사유
          <textarea value={reason} onChange={(event) => setReason(event.target.value)} maxLength={200} rows={3} autoFocus
            className="mt-1 w-full rounded-md border border-slate-300 p-2 text-sm font-normal" />
        </label>
        {message && <p role="alert" className="mt-1 text-xs text-red-700">{message}</p>}
        <div className="mt-3 flex justify-end gap-2">
          <button type="button" onClick={() => dialog.current?.close()} className={chip + " border-slate-300 bg-white text-slate-700"}>취소</button>
          <button type="button" disabled={pending || !reason.trim()} onClick={remove} className={chip + " border-red-700 bg-red-700 text-white disabled:opacity-40"}>
            {pending ? "제외 중…" : "제외"}
          </button>
        </div>
      </dialog>
    </>
  );
}
