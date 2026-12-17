"use client";

import { useState, useTransition } from "react";
import { assignMateProducts } from "@/app/admin/mate/activities/actions";
import { MATE_STYLES, mateSnsText } from "@/lib/mate";
import MateFeedStyleIcon from "./MateFeedStyleIcon";

type FeedStyle = keyof typeof MATE_STYLES;
type Candidate = { id: string; name: string; snsId: string; styles: FeedStyle[] };

const chip = "inline-flex min-h-11 items-center gap-1 rounded-md border px-3 text-sm font-bold md:min-h-9";

/** 열려 있는 활동 회차에 보낼 인원을 피드 스타일로 골라 추가한다. */
export function MateRoundAdd({ round, activity, candidates, products }: {
  round: number;
  activity: number;
  candidates: Candidate[];
  products: { id: string; name: string }[];
}) {
  const [open, setOpen] = useState(false);
  const [style, setStyle] = useState<FeedStyle | "">("");
  const [checked, setChecked] = useState<string[]>([]);
  const [picked, setPicked] = useState<string[]>(() => products.length === 1 ? [products[0].id] : []);
  const [message, setMessage] = useState("");
  const [pending, startTransition] = useTransition();
  const shown = candidates.filter((candidate) => !style || candidate.styles.includes(style));
  // 필터를 바꿔도 앞서 고른 사람은 유지한다.
  const selected = checked.filter((id) => candidates.some((candidate) => candidate.id === id));
  const chosen = picked.filter((id) => products.some((product) => product.id === id));
  const all = shown.length > 0 && shown.every((candidate) => selected.includes(candidate.id));

  function add() {
    startTransition(async () => {
      const result = await assignMateProducts(round, activity, selected, chosen);
      setMessage(result.error ?? result.success ?? "");
      if (result.success) setChecked([]);
    });
  }

  return (
    <div className="mt-3">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}
        className={chip + (open ? " border-slate-300 bg-slate-50 text-slate-800" : " border-blue-800 bg-blue-800 text-white hover:bg-blue-900")}>
        {open ? "추가 닫기" : "인원 추가"}
      </button>
      {message && <p role="status" className="mt-2 text-sm">{message}</p>}
      {open && <div className="mt-2 space-y-3 rounded-md border border-blue-200 bg-blue-50/50 p-3">
        <div role="group" aria-label="피드 스타일" className="flex flex-wrap gap-2">
          {[["", "전체"], ...Object.entries(MATE_STYLES)].map(([value, label]) => (
            <button key={value} type="button" aria-pressed={style === value} onClick={() => setStyle(value as FeedStyle | "")}
              className={chip + (style === value ? " border-blue-800 bg-white text-blue-900" : " border-slate-300 bg-white text-slate-600")}>
              {value && <span aria-hidden="true"><MateFeedStyleIcon style={value as FeedStyle} /></span>}{label}
            </button>
          ))}
        </div>
        {shown.length ? <>
          <label className="inline-flex min-h-11 items-center gap-2 text-sm font-bold md:min-h-9">
            <input type="checkbox" checked={all} disabled={pending} onChange={() => setChecked(all
              ? selected.filter((id) => !shown.some((candidate) => candidate.id === id))
              : [...new Set([...selected, ...shown.map((candidate) => candidate.id)])])} />
            보이는 {shown.length}명 전체 선택
          </label>
          <ul className="grid max-h-72 gap-1 overflow-y-auto sm:grid-cols-2 xl:grid-cols-3">
            {shown.map((candidate) => <li key={candidate.id}>
              <label className="flex min-h-11 cursor-pointer items-center gap-2 rounded-md border border-slate-200 bg-white px-2 text-sm">
                <input type="checkbox" checked={selected.includes(candidate.id)} disabled={pending}
                  onChange={(event) => setChecked(event.target.checked ? [...selected, candidate.id] : selected.filter((id) => id !== candidate.id))} />
                {candidate.styles.map((key) => <span key={key} title={MATE_STYLES[key]}><MateFeedStyleIcon style={key} /></span>)}
                <span className="font-bold">{candidate.name}</span>
                <span className="min-w-0 truncate text-slate-600">{mateSnsText(candidate.snsId)}</span>
              </label>
            </li>)}
          </ul>
        </> : <p className="text-sm text-slate-600">{candidates.length ? "이 스타일에 추가할 메이트가 없습니다." : "선정 메이트가 모두 이 회차에 추가되었습니다."}</p>}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-blue-200 pt-2">
          <span className="text-sm font-bold">보낼 제품</span>
          {products.map((product) => <label key={product.id} className="inline-flex min-h-11 items-center gap-2 text-sm md:min-h-9">
            <input type="checkbox" checked={chosen.includes(product.id)} disabled={pending}
              onChange={(event) => setPicked(event.target.checked ? [...chosen, product.id] : chosen.filter((id) => id !== product.id))} />
            {product.name}
          </label>)}
          <button type="button" disabled={!selected.length || !chosen.length || pending} onClick={add}
            className={chip + " ml-auto border-slate-900 bg-slate-900 text-white disabled:opacity-40"}>
            {pending ? "추가 중…" : selected.length ? `${selected.length}명 추가` : "메이트를 선택해 주세요"}
          </button>
        </div>
      </div>}
    </div>
  );
}

export function MateRoundRemove({ round, activity, id, name }: { round: number; activity: number; id: string; name: string }) {
  const [message, setMessage] = useState("");
  const [pending, startTransition] = useTransition();

  function remove() {
    if (!window.confirm(`${name}님을 ${activity}회차에서 제외하시겠습니까?\n저장된 응답은 지워집니다.`)) return;
    startTransition(async () => {
      const result = await assignMateProducts(round, activity, [id], []);
      setMessage(result.error ?? "");
    });
  }

  return (
    <>
      <button type="button" disabled={pending} onClick={remove} aria-label={`${name} 회차에서 제외`}
        className="min-h-11 rounded-md border border-slate-300 px-2 text-xs font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-40 md:min-h-7">제외</button>
      {message && <p role="alert" className="text-xs text-red-700">{message}</p>}
    </>
  );
}
