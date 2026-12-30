"use client";

import { Fragment, useEffect, useState, useTransition, type ReactNode } from "react";
import { removeMateApplications, setMateSelection } from "@/app/admin/mate/actions";
import { MATE_STATUSES, MATE_STYLES, mateSnsHref, mateSnsText } from "@/lib/mate";
import MateDisclosureIcon from "./MateDisclosureIcon";
import MateFeedStyleIcon from "./MateFeedStyleIcon";
import { useRoundPick } from "./MateRoundPick";

type FeedStyle = keyof typeof MATE_STYLES;

/** 블로그 주소에서 아이디만 뽑는다(naver는 첫 경로, tistory 등은 서브도메인). */
function blogId(url: string) {
  try {
    const { hostname, pathname } = new URL(url);
    const first = pathname.split("/").filter(Boolean)[0];
    return first ?? hostname.split(".")[0];
  } catch {
    return url;
  }
}

const statusColors = {
  received: "border-slate-200 bg-slate-50 text-slate-700",
  reviewing: "border-amber-200 bg-amber-50 text-amber-900",
  selected: "border-blue-200 bg-blue-50 text-blue-900",
  not_selected: "border-rose-200 bg-rose-50 text-rose-900",
} satisfies Record<keyof typeof MATE_STATUSES, string>;
const summaryCell = "inline-flex items-center gap-1 whitespace-nowrap rounded border px-2 py-1";
const applicantColumns = ["지원자", "SNS", "연락처", "주소지 지역", "성별", "심사 상태", "정보수정"];
const progressColumn = "진행 회차 (보냄/승인)";

type Row = {
  id: string;
  name: string;
  snsId: string;
  primaryFeedStyle?: FeedStyle;
  feedStyle: string;
  phone: string;
  region: string;
  gender: string;
  reviewStatus: keyof typeof MATE_STATUSES;
  detail: ReactNode;
  /** "정보수정" 팝업에 들어갈 지원 정보 수정 폼 */
  editForm?: ReactNode;
  participantLink?: ReactNode;
  manage?: ReactNode;
  /** 운영 중: 지정·참여·거절한 회차 수 */
  /** 개인 링크 발급 여부. 미발급이면 회차 대상에 넣을 수 없다. */
  linkIssued?: boolean;
  tally?: { assigned: number; joined: number; declined: number };
};

export default function MateApplicantsTable({ rows: allRows, round, title, quotas, filter, children, selectedView = false, alwaysOpen = false }: {
  rows: Row[];
  round: number;
  title: string;
  quotas: Record<FeedStyle, number | null>;
  filter: ReactNode;
  children?: ReactNode;
  /** 운영 중 탭: 선정 메이트만 보여주고 개인 링크·선정 관리 열을 더한다. */
  selectedView?: boolean;
  /** 탭 안에 넣을 때는 접지 않는다. */
  alwaysOpen?: boolean;
}) {
  const pick = useRoundPick();
  // 활동 회차에 인원을 추가하는 중에는 이미 들어 있는 메이트를 표시하고 고르지 못하게 한다.
  const picking = selectedView && pick.picking;
  const assigned = new Set(pick.target?.assigned);
  // 인원을 추가하는 중에는 이미 이 회차에 들어 있는 메이트를 목록에서 뺀다.
  const rows = picking ? allRows.filter((row) => !assigned.has(row.id)) : allRows;
  // 열린 회차에 인원이 이미 선정돼 있으면 목록을 접어 둔다. 직접 펼치거나 접은 값은 회차·선택 모드가 바뀌기 전까지만 유지한다.
  const foldKey = `${pick.target?.activity ?? ""}:${picking}`;
  const [fold, setFold] = useState<{ key: string; folded: boolean } | null>(null);
  const folded = alwaysOpen ? false : fold?.key === foldKey ? fold.folded : !picking && selectedView && assigned.size > 0;
  // 선택 컬럼 머리글은 "N회차"와 대상 스타일 아이콘만 둬서 표가 가로로 길어지지 않게 한다. 전체 이름은 title로 보여준다.
  const pickHead = `${pick.target?.label?.split(" · ")[0] ?? `${pick.target?.activity}회차`}`;
  const columns = selectedView ? [...applicantColumns, progressColumn, ...(picking ? [pickHead] : []), "개인 링크"] : applicantColumns;
  const columnCount = columns.length + 1;
  const [expanded, setExpanded] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const editingRow = rows.find((row) => row.id === editingId);
  const [checked, setChecked] = useState<string[]>([]);
  const [message, setMessage] = useState("");
  const [copyStatus, setCopyStatus] = useState<{ id: string; copied: boolean } | null>(null);
  const [pending, startTransition] = useTransition();
  const selected = checked.filter((id) => rows.some((row) => row.id === id));
  const blocked = (row: Row) => picking && (assigned.has(row.id) || !row.linkIssued);
  const selectable = rows.filter((row) => !blocked(row));
  const all = selectable.length > 0 && selectable.every((row) => selected.includes(row.id));
  const selectedKey = selected.join(",");
  const { setSelected, clearSignal } = pick;
  useEffect(() => { setSelected(selectedKey ? selectedKey.split(",") : []); }, [selectedKey, setSelected]);
  useEffect(() => { setChecked([]); }, [clearSignal]);
  // 위 인원 추가 패널의 피드 스타일 버튼이 바꾼 선택을 표에 반영한다.
  const pickedKey = pick.selected.join(",");
  useEffect(() => {
    if (picking && pickedKey !== selectedKey) setChecked(pickedKey ? pickedKey.split(",") : []);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pickedKey, picking]);
  const groups = [
    ...(Object.keys(MATE_STYLES) as FeedStyle[]).map((style) => ({
      style, label: MATE_STYLES[style], members: rows.filter((row) => row.primaryFeedStyle === style),
    })),
    { style: null, label: "미분류", members: rows.filter((row) => !row.primaryFeedStyle || !Object.hasOwn(MATE_STYLES, row.primaryFeedStyle)) },
  ].filter((group) => group.members.length > 0);

  async function copyId(row: Row) {
    try {
      await navigator.clipboard.writeText(row.snsId);
      setCopyStatus({ id: row.id, copied: true });
    } catch {
      setCopyStatus({ id: row.id, copied: false });
    }
  }

  function remove() {
    if (!selected.length || !window.confirm(`선택한 지원서 ${selected.length}건을 영구 삭제하시겠습니까?`)) return;
    startTransition(async () => {
      const result = await removeMateApplications(round, selected);
      setMessage(result.error ?? result.success ?? "");
      if (result.success) setChecked([]);
    });
  }

  function changeSelection() {
    if (!selected.length || !window.confirm(`선택한 ${selected.length}명을 ${selectedView ? "선정 취소" : "선정"}하시겠습니까?`)) return;
    startTransition(async () => {
      const result = await setMateSelection(round, selected, !selectedView);
      setMessage(result.error ?? result.success ?? "");
      if (result.success) setChecked([]);
    });
  }

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <div className="flex items-center gap-2">
          <h2 className="text-lg font-bold">{title}</h2>
            {!alwaysOpen && <button type="button" aria-expanded={!folded} onClick={() => setFold({ key: foldKey, folded: !folded })}
            className="inline-flex min-h-11 items-center rounded-md border border-slate-300 bg-white px-3 text-sm font-bold text-slate-800 hover:bg-slate-50 md:min-h-9">
            {folded ? "목록 펼치기" : "목록 접기"}
          </button>}
        </div>
        <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
          {filter}
          {selected.length > 0 && <>
          <button type="button" disabled={pending} onClick={changeSelection}
            className={`min-h-11 rounded-md border px-3 text-sm font-bold text-white disabled:opacity-40 md:min-h-9 ${selectedView
              ? "border-red-700 bg-red-700 hover:bg-red-800" : "border-blue-800 bg-blue-800 hover:bg-blue-900"}`}>
            {selectedView ? "선정 취소" : "선택 선정"} ({selected.length})
          </button>
          {!picking && <button type="button" disabled={pending} onClick={remove}
            className="min-h-11 rounded-md border border-red-200 px-3 text-sm font-bold text-red-700 hover:bg-red-50 disabled:opacity-40 md:min-h-9">
            {pending ? "처리 중…" : `선택 삭제 (${selected.length})`}
          </button>}
          </>}
        </div>
      </div>
      {message && <p role="status" className="mt-2 text-sm">{message}</p>}
      <p role="status" className="sr-only">{copyStatus?.copied ? "SNS 정보를 복사했습니다." : ""}</p>
      {!folded && rows.length > 0 && (
        <div className="mt-2 overflow-x-auto rounded-md border border-slate-200">
          <table className="w-full min-w-[1100px] text-center text-sm [&_tr>*:not(:last-child)]:border-r [&_tr>*]:border-slate-200" aria-label="지원자 목록">
            <thead className="bg-slate-100 text-slate-800">
              <tr>
                <th className="w-10 px-2 py-1" scope="col">
                  <label className="flex cursor-pointer items-center justify-center">
                    <input type="checkbox" aria-label="현재 목록 전체 선택" checked={all} disabled={pending}
                      onChange={() => setChecked(all ? [] : selectable.map((row) => row.id))} />
                  </label>
                </th>
                {columns.map((label) => (
                  picking && label === pickHead
                    ? <th key={label} scope="col" title={pick.target?.label} className="whitespace-nowrap px-3 py-2 font-bold">
                        <span className="inline-flex items-center gap-1.5">
                          {label}
                          {pick.target?.styles?.map((style) => <MateFeedStyleIcon key={style} style={style as FeedStyle} />)}
                        </span>
                        <span className="sr-only"> {pick.target?.label}</span>
                      </th>
                    : <th key={label} scope="col" className="whitespace-nowrap px-3 py-2 font-bold">{label}</th>
                ))}
              </tr>
            </thead>
            {groups.map(({ style, label, members }) => <tbody key={label} className="divide-y divide-slate-200">
              <tr className="border-t border-slate-200 bg-blue-50/70">
                <th scope="rowgroup" colSpan={columnCount} className="px-3 py-2 text-sm text-blue-950">
                  <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                    <span className="inline-flex items-center gap-1.5 font-bold">
                      {style && <span aria-hidden="true"><MateFeedStyleIcon style={style} /></span>}
                      {label}
                    </span>
                    <span className="ml-auto flex flex-wrap items-center justify-end gap-x-2 gap-y-1 text-xs font-normal text-slate-700">
                      <span className="inline-flex gap-1">
                        {style && <span className={`${summaryCell} border-slate-200 bg-white`}>
                          모집 <strong>{quotas[style] === null ? "미정" : `${quotas[style]}명`}</strong>
                        </span>}
                        <span className={`${summaryCell} border-slate-200 bg-white`}>{selectedView ? "선정" : "지원"} <strong>{members.length}명</strong></span>
                      </span>
                      {!selectedView && <span className="inline-flex gap-1 border-l border-slate-300 pl-2">
                        {(Object.keys(MATE_STATUSES) as Row["reviewStatus"][]).filter((status) => status !== "selected").map((status) => (
                          <span key={status} className={`${summaryCell} ${statusColors[status]}`}>
                            {MATE_STATUSES[status]} <strong>{members.filter((row) => row.reviewStatus === status).length}명</strong>
                          </span>
                        ))}
                      </span>}
                    </span>
                  </div>
                </th>
              </tr>
              {members.map((row) => {
                const open = expanded === row.id;
                const detailId = `applicant-detail-${row.id}`;
                return (
                  <Fragment key={row.id}>
                    <tr className={open || selected.includes(row.id) ? "bg-blue-50" : "hover:bg-slate-50"}>
                      <td className="px-2 py-0.5">
                        <label className="flex cursor-pointer items-center justify-center">
                          <input type="checkbox" aria-label={`${row.name} 지원서 선택`} disabled={pending || blocked(row)} checked={selected.includes(row.id)}
                            onChange={(event) => setChecked(event.target.checked ? [...selected, row.id] : selected.filter((id) => id !== row.id))} />
                        </label>
                      </td>
                      <th scope="row" className="whitespace-nowrap px-3 py-0.5">
                        <button type="button" onClick={() => setExpanded(open ? null : row.id)}
                          aria-expanded={open} aria-controls={open ? detailId : undefined}
                          className="inline-flex min-h-11 items-center gap-2 font-bold text-blue-800 md:min-h-9">
                          {style ? <span aria-hidden="true"><MateFeedStyleIcon style={style} /></span> : <MateDisclosureIcon open={open} />}
                          <span className="underline underline-offset-4">{row.name}</span><span className="sr-only"> 상세 보기</span>
                        </button>
                      </th>
                      <td className="whitespace-nowrap px-3 py-0.5">
                        <div className="inline-flex items-center gap-1">
                          <a href={mateSnsHref(row.snsId)} target="_blank" rel="noreferrer"
                            className={`inline-flex min-h-11 items-center font-medium text-blue-800 md:min-h-9${row.snsId.startsWith("https://") ? "" : " underline underline-offset-2"}`}
                            title={row.snsId.startsWith("https://") ? row.snsId : undefined}
                            aria-label={row.snsId.startsWith("https://") ? `${row.name} 블로그 열기` : undefined}>
                            {row.snsId.startsWith("https://")
                              ? <span className="inline-flex items-center gap-1 no-underline"><span className="inline-flex size-3.5 items-center justify-center rounded-full bg-emerald-500 text-[9px] font-black leading-none text-white">b</span><span className="max-w-40 truncate text-blue-800 underline underline-offset-2">{blogId(row.snsId)}</span></span>
                              : <span className="max-w-48 truncate">{mateSnsText(row.snsId)}</span>}
                          </a>
                          <button type="button" onClick={() => void copyId(row)} aria-label={`${row.snsId} 아이디 복사`}
                            className="inline-flex size-9 items-center justify-center rounded text-slate-600 hover:bg-slate-100 hover:text-blue-800 md:size-7"
                            title={copyStatus?.id === row.id && copyStatus.copied ? "복사 완료" : "아이디 복사"}>
                            <svg aria-hidden="true" className="size-4" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
                              {copyStatus?.id === row.id && copyStatus.copied
                                ? <path d="m4 10 4 4 8-8" />
                                : <><rect x="7" y="7" width="9" height="9" rx="1.5" /><path d="M12 4H5.5A1.5 1.5 0 0 0 4 5.5V12" /></>}
                            </svg>
                          </button>
                        </div>
                        {copyStatus?.id === row.id && !copyStatus.copied && <p role="alert" className="text-xs text-red-700">아이디를 복사하지 못했습니다.</p>}
                      </td>
                      <td className="whitespace-nowrap px-3 py-0.5 tabular-nums">{row.phone}</td>
                      <td className="whitespace-nowrap px-3 py-0.5">{row.region}</td>
                      <td className="whitespace-nowrap px-3 py-0.5">{row.gender}</td>
                      <td className="whitespace-nowrap px-3 py-0.5">
                        <span className={row.reviewStatus === "selected" ? "rounded bg-blue-50 px-2 py-0.5 font-semibold text-blue-800" : "text-slate-700"}>
                          {MATE_STATUSES[row.reviewStatus]}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-3 py-0.5">
                        {row.editForm && <button type="button" onClick={() => setEditingId(row.id)}
                          className="inline-flex min-h-11 items-center rounded-md border border-slate-300 bg-white px-2.5 text-xs font-bold text-slate-800 hover:bg-slate-50 md:min-h-7">수정<span className="sr-only"> {row.name} 지원 정보</span></button>}
                      </td>
                      {selectedView && <>
                        <td className="whitespace-nowrap px-3 py-1 tabular-nums">
                          <strong>{row.tally?.assigned ?? 0}건</strong>
                          <span className="text-slate-400"> / </span>
                          <strong className="text-emerald-800">{row.tally?.joined ?? 0}건</strong>
                          {row.tally?.declined ? <span className="ml-1 text-xs text-slate-500">거절 {row.tally.declined}</span> : null}
                        </td>
                        {picking && <td className="whitespace-nowrap px-3 py-1 font-semibold">{assigned.has(row.id) ? <span className="text-blue-800">대상</span> : row.linkIssued ? <span className="text-slate-400">—</span> : <span className="text-xs text-amber-700">링크 필요</span>}</td>}
                        <td className="px-3 py-1 [&>div]:justify-center [&_a]:whitespace-nowrap [&_a]:md:min-h-7 [&_a]:md:px-2 [&_a]:md:text-xs [&_button]:whitespace-nowrap [&_button]:min-h-11 [&_button]:md:min-h-7 [&_button]:md:px-2 [&_button]:md:text-xs">
                          {row.participantLink}
                        </td>
                      </>}
                    </tr>
                    {open && <tr id={detailId}><td colSpan={columnCount} className="bg-slate-50 p-2 text-left">{row.detail}</td></tr>}
                  </Fragment>
                );
              })}
            </tbody>)}
          </table>
        </div>
      )}
      {!folded && children}
      {editingRow?.editForm && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
        onMouseDown={(event) => { if (event.target === event.currentTarget) setEditingId(null); }}>
        <div role="dialog" aria-modal="true" aria-label={`${editingRow.name} 지원 정보 수정`}
          className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-md bg-white p-4 text-left shadow-xl">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h3 className="text-base font-bold">{editingRow.name} 지원 정보 수정</h3>
            <button type="button" onClick={() => setEditingId(null)}
              className="inline-flex min-h-9 items-center rounded-md border border-slate-300 bg-white px-3 text-sm font-bold text-slate-800 hover:bg-slate-50">닫기</button>
          </div>
          {editingRow.editForm}
        </div>
      </div>}
    </>
  );
}
