"use client";

import { createContext, useContext, useState, useTransition, useRef, type ReactNode, type MouseEvent } from "react";
import { useRouter } from "next/navigation";
import { addMateProductByAdmin, updateMateResponseByAdmin, updateMateResultByAdmin } from "@/app/admin/mate/activities/actions";
import { MATE_RANDOM_COLOR, formatMateSize, mateRandomColor } from "@/lib/mate-activities";

type Product = { id: string; name: string; size_options: string[]; color_options: string[] };
type Selection = { size: string; color: string };

const field = "min-h-8 w-full min-w-0 rounded-md border border-slate-300 bg-white px-2 text-sm font-normal";
const button = "inline-flex min-h-9 items-center justify-center rounded-md border border-slate-300 bg-white px-3 text-sm font-bold text-slate-800 hover:bg-slate-50 disabled:opacity-50";

const TableEdit = createContext<{ editing: boolean; setEditing: (value: boolean) => void; markDirty: () => void; close: () => void }>({ editing: false, setEditing: () => {}, markDirty: () => {}, close: () => {} });

export function useMateTableEditing() {
  return useContext(TableEdit).editing;
}

export function MateResponseRow({ children }: { children: ReactNode }) {
  const { editing, close } = useContext(TableEdit);
  function closeOnBlank(event: MouseEvent<HTMLTableRowElement>) {
    if (!editing) return;
    const target = event.target as HTMLElement;
    if (target.closest("[data-mate-selection], button, input, select, textarea, a, label, summary, [role='button']")) return;
    if (target.matches("tr, td, th, div")) close();
  }
  return <tr onClick={closeOnBlank}>{children}</tr>;
}

export function MateResponseNameCell({ children, hasLinkRow }: { children: ReactNode; hasLinkRow: boolean }) {
  const { editing } = useContext(TableEdit);
  return <th scope="row" rowSpan={editing && hasLinkRow ? 2 : 1} className="whitespace-nowrap px-3 py-1 font-bold">{children}</th>;
}

/** 응답표를 "표에서 바로 수정" 모드로 바꾸는 상태를 표와 버튼이 함께 쓴다. */
export function MateTableEditProvider({ children }: { children: ReactNode }) {
  const [editing, setEditing] = useState(false);
  const dirty = useRef(false);
  function changeEditing(value: boolean) {
    dirty.current = false;
    setEditing(value);
  }
  function close() {
    if (dirty.current && !window.confirm("저장하지 않은 변경사항이 있습니다. 저장하지 않고 닫을까요?")) return;
    changeEditing(false);
  }
  return <TableEdit.Provider value={{ editing, setEditing: changeEditing, markDirty: () => { dirty.current = true; }, close }}>{children}</TableEdit.Provider>;
}

export function MateTableEditToggle() {
  const { editing, setEditing } = useContext(TableEdit);
  return <button type="button" aria-pressed={editing} onClick={() => setEditing(!editing)}
    className={button + (editing ? " !border-blue-800 !bg-blue-800 !text-white hover:!bg-blue-900" : "")}>{editing ? "전체수정 끝내기" : "전체수정"}</button>;
}

/** 표 수정 모드이면 edit, 아니면 view를 보여 준다. */
export function MateEditSwitch({ view, edit }: { view: ReactNode; edit: ReactNode }) {
  return useContext(TableEdit).editing ? edit : view;
}

export function MateInlineEditSwitch({ view, edit }: { view: ReactNode; edit: ReactNode }) {
  const { editing, setEditing, markDirty } = useContext(TableEdit);
  return editing ? <div data-mate-selection className="relative" onChangeCapture={markDirty}>
    {edit}
  </div> : <div className="relative space-y-1 pr-10">
    {view}
    <button type="button" onClick={() => setEditing(true)} className="absolute right-0 top-0 rounded border border-slate-300 bg-white px-1.5 py-0.5 text-[11px] font-semibold text-blue-800 hover:bg-blue-50">수정</button>
  </div>;
}

/** 개별수정 모드일 때만 children을 보여 준다. */
export function MateEditOnly({ children }: { children: ReactNode }) {
  return useContext(TableEdit).editing ? children : null;
}

/** 개별수정 모드에서 결과물 링크를 바로 고친다. 비우고 저장하면 제출이 취소된다. */
export function MateResultEditor({ round, activity, applicationId, initial }: { round: number; activity: number; applicationId: string; initial: string }) {
  const router = useRouter();
  const { setEditing, markDirty } = useContext(TableEdit);
  const [url, setUrl] = useState(initial);
  const [message, setMessage] = useState("");
  const [pending, startTransition] = useTransition();
  function save() {
    startTransition(async () => {
      const result = await updateMateResultByAdmin(round, activity, applicationId, url);
      setMessage(result.error ?? (result.success ? "저장했습니다." : ""));
      if (result.success) { setEditing(false); router.refresh(); }
    });
  }
  return <div className="w-full min-w-0 space-y-1 text-left text-sm font-normal" onChangeCapture={markDirty}>
    <div className="flex items-center gap-2">
      <span className="shrink-0 text-xs font-bold text-slate-700">결과물 링크</span>
      <input type="url" inputMode="url" aria-label="결과물 링크" className={field} value={url} maxLength={500} onChange={(event) => setUrl(event.target.value)} placeholder="https://www.instagram.com/…" />
      <button type="button" className={button + " !min-h-8 shrink-0 !px-2 text-xs"} disabled={pending} onClick={save}>{pending ? "저장 중…" : "저장"}</button>
    </div>
    {message && <p role="alert" className={`text-xs ${message === "저장했습니다." ? "text-emerald-700" : "text-red-700"}`}>{message}</p>}
  </div>;
}

/** 메이트가 잘못 낸 응답을 관리자가 대신 고친다. pickCount가 있으면 제품 중에서 그 개수만큼 고르는 회차다. */
export default function MateResponseEditor({ round, activity, applicationId, products, pickCount, initial, addable = [] }: {
  round: number;
  activity: number;
  applicationId: string;
  /** 고를 수 있는(또는 지정받은) 제품 */
  products: Product[];
  pickCount: number;
  /** 이 메이트에게 아직 붙지 않은 추가 제품(관리자가 1개 더 붙일 수 있는 후보) */
  addable?: Product[];
  initial: { choice: "yes" | "no" | ""; reason: string; chosen: string[]; selections: Record<string, Selection> };
}) {
  const router = useRouter();
  const [choice, setChoice] = useState(initial.choice);
  const [reason, setReason] = useState(initial.reason);
  const [chosen, setChosen] = useState(initial.chosen);
  const [selections, setSelections] = useState(initial.selections);
  const [message, setMessage] = useState("");
  const [pending, startTransition] = useTransition();
  const shown = pickCount ? products.filter((product) => chosen.includes(product.id)) : products;
  const { setEditing } = useContext(TableEdit);

  function change(id: string, patch: Partial<Selection>) {
    setSelections((previous) => ({ ...previous, [id]: { ...(previous[id] ?? { size: "", color: "" }), ...patch } }));
  }

  function save() {
    if (!choice) { setMessage("참여 또는 불참을 선택해 주세요."); return; }
    if (choice === "no" && !reason.trim()) { setMessage("불참 사유를 입력해 주세요."); return; }
    if (choice === "yes" && pickCount && chosen.length !== pickCount) { setMessage(`제품을 ${pickCount}개 선택해 주세요.`); return; }
    if (choice === "yes" && shown.some((product) => !selections[product.id]?.size || (product.color_options.length > 0 && !mateRandomColor(product.color_options) && !selections[product.id]?.color))) {
      setMessage("선택한 제품의 사이즈와 컬러를 모두 입력해 주세요.");
      return;
    }
    startTransition(async () => {
      const result = await updateMateResponseByAdmin(round, activity, applicationId, {
        choice, reason,
        selections: choice === "yes" ? shown.map((product) => ({
          product_id: product.id, size: selections[product.id]?.size ?? "",
          color: mateRandomColor(product.color_options) ? MATE_RANDOM_COLOR : product.color_options.length ? selections[product.id]?.color ?? "" : null,
        })) : [],
      });
      setMessage(result.error ?? (result.success ? "저장했습니다." : ""));
      if (result.success) { setEditing(false); router.refresh(); }
    });
  }

  return (
    <div className="min-w-56 space-y-1 text-left text-sm font-normal">
      <div className="flex items-center justify-between gap-3">
      <div className="flex items-center gap-3">
          {([["yes", "참여"], ["no", "불참"]] as const).map(([value, label]) => <label key={value} className="inline-flex min-h-9 items-center gap-1.5">
            <input type="radio" name={`edit-${applicationId}-${activity}`} checked={choice === value} onChange={() => setChoice(value)} />{label}
          </label>)}
        </div>
        <button type="button" className={button + " !min-h-8 !border-blue-800 !bg-blue-800 !px-2 text-xs !text-white hover:!bg-blue-900"} disabled={pending} onClick={save}>{pending ? "저장 중…" : "저장"}</button>
      </div>
      {choice === "no" && <textarea className={field + " py-1"} rows={2} maxLength={300} value={reason} onChange={(event) => setReason(event.target.value)} placeholder="불참 사유" />}
      {choice === "yes" && pickCount > 0 && <div className="space-y-1">
        {products.map((product) => {
          const on = chosen.includes(product.id);
          return <label key={product.id} className="flex min-h-7 items-center gap-1">
            {pickCount === 1
              ? <input type="radio" name={`pick-${applicationId}-${activity}`} checked={on} onChange={() => setChosen([product.id])} />
              : <input type="checkbox" checked={on} disabled={!on && chosen.length >= pickCount}
                onChange={(event) => setChosen(event.target.checked ? [...chosen, product.id] : chosen.filter((id) => id !== product.id))} />}
            {product.name}
          </label>;
        })}
      </div>}
      {choice === "yes" && shown.map((product) => <div key={product.id} className="space-y-1 border-t border-slate-200 pt-2">
        {(pickCount > 0 || products.length > 1) && <p className="text-xs font-bold">{product.name}</p>}
        <div className="grid grid-cols-2 gap-1">
          {product.size_options.length
            ? <select aria-label={product.name + " 사이즈"} className={field} value={selections[product.id]?.size ?? ""} onChange={(event) => change(product.id, { size: event.target.value })}>
              <option value="">사이즈</option>
              {product.size_options.map((option) => <option key={option} value={option}>{formatMateSize(option)}</option>)}
            </select>
            : <input aria-label={product.name + " 사이즈"} className={field} placeholder="사이즈" maxLength={60} value={selections[product.id]?.size ?? ""} onChange={(event) => change(product.id, { size: event.target.value })} />}
          {mateRandomColor(product.color_options) && <p className="self-center text-xs text-slate-600">컬러 랜덤 발송</p>}
          {product.color_options.length > 0 && !mateRandomColor(product.color_options) && <select aria-label={product.name + " 컬러"} className={field} value={selections[product.id]?.color ?? ""} onChange={(event) => change(product.id, { color: event.target.value })}>
            <option value="">컬러</option>
            {product.color_options.map((option) => <option key={option}>{option}</option>)}
          </select>}
        </div>
      </div>)}
      {message && <p role="alert" className={`text-xs ${message === "저장했습니다." ? "text-emerald-700" : "text-red-700"}`}>{message}</p>}
      {initial.choice === "yes" && pickCount === 0 && addable.length > 0 && <AddProduct round={round} activity={activity} applicationId={applicationId} addable={addable} />}
    </div>
  );
}

/** 이미 접수한 메이트에게 제품 1개를 더 붙이고 옵션을 관리자가 넣는다(커플템 등 세트). */
function AddProduct({ round, activity, applicationId, addable }: { round: number; activity: number; applicationId: string; addable: Product[] }) {
  const router = useRouter();
  const { setEditing } = useContext(TableEdit);
  const [productId, setProductId] = useState("");
  const [size, setSize] = useState("");
  const [color, setColor] = useState("");
  const [message, setMessage] = useState("");
  const [pending, startTransition] = useTransition();
  const product = addable.find((item) => item.id === productId);
  const randomColor = product ? mateRandomColor(product.color_options) : false;

  function save() {
    if (!product) { setMessage("추가할 제품을 선택해 주세요."); return; }
    if (!size) { setMessage("사이즈를 입력해 주세요."); return; }
    if (product.color_options.length > 0 && !randomColor && !color) { setMessage("컬러를 선택해 주세요."); return; }
    startTransition(async () => {
      const result = await addMateProductByAdmin(round, activity, applicationId, {
        product_id: product.id, size,
        color: randomColor ? MATE_RANDOM_COLOR : product.color_options.length ? color : null,
      });
      setMessage(result.error ?? (result.success ? "추가했습니다." : ""));
      if (result.success) { setEditing(false); router.refresh(); }
    });
  }

  return <div className="space-y-1 border-t border-slate-200 pt-2">
    <p className="text-xs font-bold">제품 1개 추가 (관리자 지정)</p>
    <select aria-label="추가할 제품" className={field} value={productId} onChange={(event) => { setProductId(event.target.value); setSize(""); setColor(""); }}>
      <option value="">추가할 제품</option>
      {addable.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
    </select>
    {product && <div className="grid grid-cols-2 gap-1">
      {product.size_options.length
        ? <select aria-label={product.name + " 사이즈"} className={field} value={size} onChange={(event) => setSize(event.target.value)}>
          <option value="">사이즈</option>
          {product.size_options.map((option) => <option key={option} value={option}>{formatMateSize(option)}</option>)}
        </select>
        : <input aria-label={product.name + " 사이즈"} className={field} placeholder="사이즈" maxLength={60} value={size} onChange={(event) => setSize(event.target.value)} />}
      {randomColor && <p className="self-center text-xs text-slate-600">컬러 랜덤 발송</p>}
      {product.color_options.length > 0 && !randomColor && <select aria-label={product.name + " 컬러"} className={field} value={color} onChange={(event) => setColor(event.target.value)}>
        <option value="">컬러</option>
        {product.color_options.map((option) => <option key={option}>{option}</option>)}
      </select>}
    </div>}
    <button type="button" className={button + " !min-h-8 !px-2 text-xs"} disabled={pending} onClick={save}>{pending ? "추가 중…" : "제품 추가"}</button>
    {message && <p role="alert" className={`text-xs ${message === "추가했습니다." ? "text-emerald-700" : "text-red-700"}`}>{message}</p>}
  </div>;
}
