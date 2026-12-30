"use client";

import { Fragment, useContext, useRef, useState, useTransition, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { setMateInvoicePrinted } from "@/app/admin/mate/activities/actions";
import CountBadge from "@/components/admin/CountBadge";
import { useFillHeight, useWide } from "@/components/admin/useMasterDetail";
import MateInvoiceButton from "./MateInvoiceButton";
import { MateTabToolsSlot } from "./MateOperationsTabs";
import { TableEdit } from "./MateResponseEditor";

export type MateResponseBoardRow = {
  id: string;
  choice: "yes" | "no" | "none";
  search: string;
  /** 참여자의 접수 순번 */
  order: number | null;
  /** printed: 출력함, pending: 미출력, untracked: 데이터 없음 */
  invoice: "printed" | "pending" | "untracked" | null;
  name: ReactNode;
  sns: ReactNode;
  product: ReactNode;
  responded: ReactNode;
  result: ReactNode;
  invoiceCell: ReactNode;
  rating: ReactNode;
  detail: ReactNode;
};

const choices = { yes: ["참여", "bg-emerald-50 text-emerald-800"], no: ["불참", "bg-slate-100 text-slate-700"], none: ["미응답", "bg-amber-50 text-amber-800"] } as const;
const filters = [
  ["all", "전체", () => true],
  ["yes", "참여", (row: MateResponseBoardRow) => row.choice === "yes"],
  ["none", "미응답", (row: MateResponseBoardRow) => row.choice === "none"],
  ["no", "불참", (row: MateResponseBoardRow) => row.choice === "no"],
  ["pending", "송장 미출력", (row: MateResponseBoardRow) => row.invoice === "pending"],
  ["printed", "출력 완료", (row: MateResponseBoardRow) => row.invoice === "printed"],
] as const;
const button = "inline-flex min-h-9 items-center justify-center whitespace-nowrap rounded-md border px-3 text-sm font-bold disabled:opacity-40";

export default function MateResponseBoard({ round, activity, rows, tracked, history }: {
  round: number; activity: number; rows: MateResponseBoardRow[];
  /** 송장 출력 상태를 저장할 수 있는 회차인지 */
  tracked: boolean;
  history: ReactNode;
}) {
  const router = useRouter();
  const wide = useWide();
  const slot = useContext(MateTabToolsSlot);
  const [panelRef, height] = useFillHeight();
  const [filter, setFilter] = useState<(typeof filters)[number][0]>("all");
  const [keyword, setKeyword] = useState("");
  const [checked, setChecked] = useState<string[]>([]);
  const [openId, setOpenId] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const dirty = useRef(false);

  const match = filters.find(([key]) => key === filter)![2];
  const query = keyword.trim().toLowerCase();
  const shown = rows.filter((row) => match(row) && (!query || row.search.toLowerCase().includes(query)));
  const printable = shown.filter((row) => row.choice === "yes").map((row) => row.id);
  const selected = checked.filter((id) => rows.some((row) => row.id === id && row.choice === "yes"));
  const printed = selected.filter((id) => rows.some((row) => row.id === id && row.invoice === "printed"));
  const all = printable.length > 0 && printable.every((id) => selected.includes(id));
  const open = rows.find((row) => row.id === openId) ?? null;

  function select(id: string | null) {
    if (dirty.current && !window.confirm("저장하지 않은 변경사항이 있습니다. 저장하지 않고 닫을까요?")) return;
    dirty.current = false;
    setOpenId(id);
  }

  function undo() {
    if (!window.confirm(`선택한 ${printed.length}명의 송장을 '미출력'으로 되돌릴까요?`)) return;
    startTransition(async () => {
      const result = await setMateInvoicePrinted(round, activity, printed, false);
      if (result.error) window.alert(result.error);
      else { setChecked([]); router.refresh(); }
    });
  }

  const panel = open && (
    <TableEdit.Provider value={{ editing: true, setEditing: () => { dirty.current = false; }, markDirty: () => { dirty.current = true; }, close: () => select(null) }}>
      <div key={open.id} className="relative space-y-3 p-3 text-left" onChangeCapture={(event) => { if (!(event.target as HTMLElement).closest("dialog")) dirty.current = true; }}>
        <button type="button" onClick={() => select(null)} className={button + " absolute right-3 top-3 border-slate-300 bg-white text-slate-700 hover:bg-slate-50"}>닫기</button>
        {open.detail}
      </div>
    </TableEdit.Provider>
  );
  const columns = 9 + (wide ? 0 : 1);

  const tools = (
    <div className="flex flex-wrap items-center justify-end gap-2 font-normal">
      <input type="search" value={keyword} onChange={(event) => setKeyword(event.target.value)} placeholder="이름·SNS 검색" aria-label="이름·SNS 검색"
        className="min-h-9 w-44 rounded-md border border-slate-300 bg-white px-2 text-sm" />
      <MateInvoiceButton round={round} activity={activity} ids={selected} mark={tracked} label={`선택 송장다운 (${selected.length})`}
        onDone={() => setChecked([])} className={button + " border-blue-800 bg-blue-800 text-white hover:bg-blue-900"} />
      {printed.length > 0 && <button type="button" disabled={pending} onClick={undo}
        className={button + " border-slate-300 bg-white text-slate-700 hover:bg-slate-50"}>출력 상태 취소 ({printed.length})</button>}
      {history}
    </div>
  );

  return (
    <div className="space-y-2">
      {slot && createPortal(tools, slot)}
      <div className="flex flex-wrap items-center gap-2">
        {filters.filter(([key]) => tracked || (key !== "pending" && key !== "printed")).map(([key, label, test]) => (
          <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilter(key)}
            className={button + (filter === key ? " border-blue-600 bg-blue-50 text-blue-800" : " border-slate-200 bg-white text-slate-700 hover:bg-slate-50")}>
            {label}<CountBadge value={rows.filter(test).length} active={filter === key} />
          </button>
        ))}
      </div>
      <div className="grid gap-3 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <div ref={panelRef} style={wide && height ? { height: Math.max(360, height) } : undefined}
          className="min-w-0 overflow-auto rounded-lg border border-slate-200 bg-white">
          <table className="w-full min-w-[680px] border-collapse text-[13px]" aria-label="메이트 응답 목록">
            <thead className="sticky top-0 z-10 bg-slate-100 text-slate-700">
              <tr className="whitespace-nowrap [&>th]:px-2 [&>th]:py-1.5 [&>th]:text-left">
                <th scope="col" className="w-8">
                  <input type="checkbox" aria-label="참여자 전체 선택" checked={all} disabled={!printable.length}
                    onChange={() => setChecked(all ? selected.filter((id) => !printable.includes(id)) : [...new Set([...selected, ...printable])])} />
                </th>
                <th scope="col" className="w-12">접수순</th><th scope="col">이름</th><th scope="col">SNS</th>
                <th scope="col">제품 / 사이즈</th><th scope="col">응답일</th><th scope="col">결과물</th><th scope="col">송장</th><th scope="col">평점</th>
                {!wide && <th scope="col"><span className="sr-only">상세</span></th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {shown.map((row) => {
                const active = row.id === openId;
                const [label, color] = choices[row.choice];
                return (
                  <Fragment key={row.id}>
                    <tr onClick={(event) => { if (!(event.target as HTMLElement).closest("a, button, input")) select(row.id); }}
                      className={`cursor-pointer [&>*]:h-9 [&>*]:px-2 [&>*]:py-1 ${active ? "bg-blue-50" : "hover:bg-slate-50"}`}>
                      <td className={active ? "shadow-[inset_3px_0_0_#2563eb]" : undefined}>
                        {row.choice === "yes" && <input type="checkbox" aria-label={`${row.search.split(" ")[0]} 선택`} checked={selected.includes(row.id)}
                          onChange={(event) => setChecked(event.target.checked ? [...selected, row.id] : selected.filter((id) => id !== row.id))} />}
                      </td>
                      <td className="tabular-nums text-slate-600">{row.order ?? "—"}</td>
                      <th scope="row" className="whitespace-nowrap text-left font-semibold">
                        <span className="inline-flex items-center gap-1.5">
                          <span className={`rounded px-1.5 text-[11px] font-bold leading-5 ${color}`}>{label}</span>
                          <button type="button" onClick={() => select(active ? null : row.id)} aria-expanded={active} className="inline-flex items-center gap-1 text-slate-900 hover:text-blue-700">{row.name}</button>
                        </span>
                      </th>
                      <td className="max-w-32 truncate whitespace-nowrap">{row.sns}</td>
                      <td className="max-w-52 truncate whitespace-nowrap">{row.product}</td>
                      <td className="whitespace-nowrap tabular-nums">{row.responded}</td>
                      <td className="whitespace-nowrap tabular-nums">{row.result}</td>
                      <td className="whitespace-nowrap">{row.invoiceCell}</td>
                      <td className="whitespace-nowrap">{row.rating}</td>
                      {!wide && <td className="whitespace-nowrap text-xs font-bold text-blue-700">
                        <button type="button" onClick={() => select(active ? null : row.id)}>{active ? "닫기" : "상세"}</button>
                      </td>}
                    </tr>
                    {!wide && active && <tr><td colSpan={columns} className="bg-slate-50 p-0">{panel}</td></tr>}
                  </Fragment>
                );
              })}
              {!shown.length && <tr><td colSpan={columns} className="px-3 py-6 text-center text-slate-500">조건에 맞는 메이트가 없습니다.</td></tr>}
            </tbody>
          </table>
        </div>
        {wide && <aside aria-label="선택한 메이트 상세" style={height ? { height: Math.max(360, height) } : undefined}
          className="min-w-0 overflow-y-auto rounded-lg border border-slate-200 bg-white">
          {panel ?? <p className="p-4 text-center text-sm text-slate-500">목록에서 메이트를 선택해 주세요.</p>}
        </aside>}
      </div>
    </div>
  );
}
