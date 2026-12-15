"use client";

import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import type { LunchDay, LunchLeave, LunchMember } from "@/lib/lunch-duty";
import ExtraDialog from "./ExtraDialog";
import LeaveDialog from "./LeaveDialog";
import SwapDialog from "./SwapDialog";
import { MAX_SUPPORT_SLOTS, STORE_HEADCOUNT, staffOf, storeOf, worksOn } from "@/lib/lunch-duty";
import {
  addExtras, addLeaves, assignNewMembers, bulkLeave, clearOverride, setHoliday, removeExtra, removeLeave, replaceCell, recordInitial, reshuffle, resetAssignments, setSlots, swapCells,
  type CellRef, type DutyResult,
} from "./actions";

type Props = {
  month: string;
  prevMonth: string;
  nextMonth: string;
  roster: LunchMember[];
  extras: Record<string, string[]>; // 날짜별 추가 투입 매니저
  days: LunchDay[];
  leaves: LunchLeave[];
  counts: Record<string, number>;
  newMembers?: string[]; // 명단에 추가됐지만 이 달 배정에 아직 반영되지 않은 직원
  today: string;
  token?: string; // 단독 페이지 공유 토큰(관리자 화면에서는 단독 페이지 링크용)
  basePath?: string; // 이 화면의 경로(기본: 관리자 화면, 단독 페이지는 /lunch-duty)
  initial?: { at: string; days: Record<string, (string | null)[]> }; // 초기 배정 현황(관리자 화면에서만 표시)
  log: { at: string; by: string; text: string }[];
};

const WEEKDAY_LABELS = ["일", "월", "화", "수", "목", "금", "토"];
const SUPPORT_LABELS = ["1차", "2차"];

export default function LunchDutyBoard({ month, prevMonth, nextMonth, roster, extras, days, leaves, counts, newMembers = [], today, initial, log, basePath = "/admin/lunch-duty", token }: Props) {
  const [changedOnly, setChangedOnly] = useState(true); // 초기 배정 비교: 변경된 날만 보기
  const [pending, startTransition] = useTransition();
  const isAdminView = basePath === "/admin/lunch-duty"; // 단독(외부) 페이지에서는 관리 기능을 숨긴다
  const [notice, setNotice] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  // 알림은 잠시 보여준 뒤 자동으로 사라진다
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), notice.kind === "ok" ? 3000 : 6000);
    return () => clearTimeout(t);
  }, [notice]);
  const [menu, setMenu] = useState<CellRef | null>(null); // 팝업이 열린 근무 칸
  const [leaveDraft, setLeaveDraft] = useState<string | null>(null); // 연차 등록 팝업
  const [extraDraft, setExtraDraft] = useState<string | null>(null); // 인원 추가 팝업
  const [bulkOpen, setBulkOpen] = useState(false);
  const [holidayOpen, setHolidayOpen] = useState(false);
  const [holidayDate, setHolidayDate] = useState(`${month}-01`);
  const [filterName, setFilterName] = useState(""); // 직원별 보기(해당 직원이 없는 날은 흐리게)
  // 이름 목록은 가나다순으로 표시한다
  const byName = (a: LunchMember, b: LunchMember) => a.name.localeCompare(b.name, "ko");
  const storeSorted = [...storeOf(roster)].sort(byName);
  const staffSorted = [...staffOf(roster)].sort(byName);
  const involves = (d: LunchDay) => !!filterName && (d.support.includes(filterName) || d.store.includes(filterName) || d.leaves.includes(filterName));
  const lastDay = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate();
  const [bulk, setBulk] = useState({
    name: "", from: `${month}-01`, to: `${month}-${String(lastDay).padStart(2, "0")}`,
    reason: "연차", weekdays: [1, 2, 3, 4, 5],
  });

  const titleOf = new Map(roster.map((m) => [m.name, m.title ?? ""]));
  const label = (name: string | null) => (name ? `${name}${titleOf.get(name) ? ` ${titleOf.get(name)}` : ""}` : "배정 불가");
  const [year, mon] = month.split("-").map(Number);

  const exec = (task: () => Promise<DutyResult>) => {
    startTransition(async () => {
      const res = await task();
      setNotice(res.ok ? { kind: "ok", text: res.message ?? "저장했습니다." } : { kind: "error", text: res.error });
    });
  };

  // 달력: 일~토 7열 주 단위로 배치(평일 데이터만 있으므로 주말 칸은 날짜만 표시)
  const dayByDate = new Map(days.map((d) => [d.date, d]));
  const firstWeekday = new Date(Date.UTC(year, mon - 1, 1)).getUTCDay();
  const lastDate = new Date(Date.UTC(year, mon, 0)).getUTCDate();
  const cells: (number | null)[] = [...Array(firstWeekday).fill(null), ...Array.from({ length: lastDate }, (_, i) => i + 1)];
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks = Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));

  // 1차·2차를 한 칸(한 줄)에 나란히 표시하고, 각각 눌러서 교환·대체한다. 직급은 생략한다.
  const supportRow = (day: LunchDay, past: boolean) => (
    <div>
      <div className={`flex divide-x overflow-hidden rounded border ${past ? "divide-slate-200 border-slate-200 bg-slate-100" : "divide-slate-200 border-slate-300 bg-white"}`}>
        {day.support.map((name, idx) => {
          const isLeaveHit = !!name && day.leaves.includes(name);
          const changed = day.base[idx] !== name; // 교환·대체·배제 기간으로 바뀐 칸
          return (
            <button
              key={idx}
              type="button"
              onClick={() => setMenu({ date: day.date, idx })}
              disabled={pending}
              title={past ? "지난 일정 수정" : "눌러서 교환·대체"}
              className={`flex min-h-9 flex-1 items-center justify-center gap-1 px-1 text-[13px] ${
                past ? "text-slate-400" : changed ? "bg-amber-50 hover:bg-amber-100" : "hover:bg-slate-50"
              } ${!past && (!name || isLeaveHit) ? "text-red-600" : ""}`}
            >
              <span className={`text-[11px] font-semibold ${past ? "text-slate-400" : "text-violet-600"}`}>{SUPPORT_LABELS[idx]}</span>
              <span>{name ?? "배정 불가"}</span>
              {changed && <span className="rounded bg-amber-400 px-1 text-[10px] font-bold text-white">변경</span>}
            </button>
          );
        })}
      </div>
    </div>
  );

  const addButton = (date: string, past: boolean) => storeOf(roster).length > 0 && (
    <button
      type="button"
      disabled={pending || past}
      onClick={() => setExtraDraft(date)}
      className="relative shrink-0 whitespace-nowrap rounded-full border border-emerald-300 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 after:absolute after:-inset-y-2 after:inset-x-0 hover:bg-emerald-100 disabled:opacity-40"
    >
      인원 추가
    </button>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h1 className="text-xl font-bold text-slate-900">매장 근무 스케쥴</h1>
          {isAdminView && (
            <Link href="/lunch-duty/pop" target="_blank" className="inline-flex min-h-11 items-center rounded border border-slate-300 bg-white px-3 text-sm font-semibold">단독 페이지</Link>
          )}
        </div>
        <div className="flex w-full flex-wrap items-center justify-between gap-2 md:w-auto md:justify-end">
          <label className="flex w-full items-center gap-1.5 whitespace-nowrap text-sm font-semibold md:w-auto">
            직원별 보기
            <select value={filterName} onChange={(e) => setFilterName(e.target.value)} className="min-h-11 min-w-0 flex-1 rounded border border-slate-300 bg-white px-2 text-sm font-normal">
              <option value="">전체</option>
              <optgroup label="매니저">
                {storeSorted.map((m) => <option key={m.name} value={m.name}>{m.name}</option>)}
              </optgroup>
              <optgroup label="사무실">
                {staffSorted.map((m) => <option key={m.name} value={m.name}>{m.name}</option>)}
              </optgroup>
            </select>
            {filterName && <span className="shrink-0 whitespace-nowrap text-xs font-normal text-slate-600">{days.filter(involves).length}일</span>}
          </label>
          <Link href={`${basePath}?month=${prevMonth}`} className="inline-flex min-h-11 shrink-0 items-center whitespace-nowrap rounded border border-slate-300 bg-white px-3 text-sm font-semibold">이전 달</Link>
          <span className="min-w-24 whitespace-nowrap text-center text-base font-bold">{year}년 {mon}월</span>
          <Link href={`${basePath}?month=${nextMonth}`} className="inline-flex min-h-11 shrink-0 items-center whitespace-nowrap rounded border border-slate-300 bg-white px-3 text-sm font-semibold">다음 달</Link>
        </div>
      </div>

      {notice && (
        <div role="status" className={`rounded border px-3 py-2 text-sm ${notice.kind === "ok" ? "border-emerald-300 bg-emerald-50 text-emerald-800" : "border-red-300 bg-red-50 text-red-700"}`}>
          {notice.text}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <ul className="min-w-64 flex-1 list-disc space-y-0.5 pl-4 text-xs text-slate-600">
          <li>하루 {STORE_HEADCOUNT}명 기준 (매니저 + 사무실 지원)</li>
          <li>이름 클릭: 다른 날 근무자와 교환 / 다른 직원으로 대체</li>
          <li>1차 : 12시 - 1시 근무 / 2차 : 1시 - 2시 근무</li>
        </ul>
        <div className="flex flex-wrap items-center gap-2">
        {isAdminView && (
          <>
        <button
          type="button"
          disabled={pending}
          onClick={() => { if (window.confirm("이 달 배정을 랜덤으로 새로 만들까요? 직접 교환한 내용은 초기화됩니다.")) exec(() => reshuffle(month)); }}
          className="min-h-11 rounded bg-[var(--admin-accent)] px-4 text-sm font-semibold text-white disabled:opacity-40"
        >
          랜덤 배정
        </button>
        {newMembers.length > 0 && (
          <button
            type="button"
            disabled={pending}
            title="기존 배정은 두고 새 직원만 끼워 넣습니다"
            onClick={() => { if (window.confirm(`${newMembers.join(", ")}님을 기존 배정은 유지한 채 오늘 이후 일부 칸에 넣을까요?`)) exec(() => assignNewMembers(month)); }}
            className="min-h-11 rounded border border-emerald-400 bg-emerald-50 px-3 text-sm font-semibold text-emerald-800 disabled:opacity-40"
          >
            새 인원 배정 ({newMembers.length})
          </button>
        )}
        <button
          type="button"
          disabled={pending}
          onClick={() => { if (window.confirm("이 달의 교환·대체와 직접 지정한 인원을 모두 지우고 기본 배정으로 되돌릴까요? 연차 기록은 유지됩니다.")) exec(() => resetAssignments(month)); }}
          className="min-h-11 rounded border border-slate-300 bg-white px-3 text-sm font-semibold disabled:opacity-40"
        >
          배정 초기화
        </button>
        <button type="button" aria-expanded={bulkOpen} onClick={() => setBulkOpen((v) => !v)} className="min-h-11 rounded border border-slate-300 bg-white px-3 text-sm font-semibold">
          일괄 등록 {bulkOpen ? "닫기" : "열기"}
        </button>
        <button type="button" aria-expanded={holidayOpen} onClick={() => setHolidayOpen((v) => !v)} className="min-h-11 rounded border border-slate-300 bg-white px-3 text-sm font-semibold">
          휴일 지정 {holidayOpen ? "닫기" : "열기"}
        </button>
        <Link href="/admin/lunch-duty/roster" className="inline-flex min-h-11 items-center rounded border border-slate-300 bg-white px-3 text-sm font-semibold">명단 관리</Link>
          </>
        )}
        </div>
      </div>

      {isAdminView && holidayOpen && (
        <div className="space-y-2 rounded border border-red-200 bg-red-50 p-3">
          <div className="flex flex-wrap items-end gap-2">
            <label className="text-sm">
              <span className="mb-1 block font-semibold">날짜</span>
              <input type="date" value={holidayDate} min={`${month}-01`} max={`${month}-${String(lastDay).padStart(2, "0")}`} onChange={(e) => setHolidayDate(e.target.value)} className="min-h-11 rounded border border-slate-300 bg-white px-2" />
            </label>
            <button type="button" disabled={pending || !holidayDate} onClick={() => exec(() => setHoliday(month, holidayDate, true))} className="min-h-11 rounded bg-red-600 px-4 text-sm font-semibold text-white disabled:opacity-40">휴일로 지정</button>
            <button type="button" disabled={pending || !holidayDate} onClick={() => exec(() => setHoliday(month, holidayDate, false))} className="min-h-11 rounded border border-slate-300 bg-white px-3 text-sm font-semibold disabled:opacity-40">근무일로 지정</button>
          </div>
          <p className="text-xs text-slate-600">
            이 달 휴일: {days.filter((d) => d.holiday).length === 0 ? "없음" : days.filter((d) => d.holiday).map((d) => `${Number(d.date.slice(5, 7))}/${Number(d.date.slice(8))}(${WEEKDAY_LABELS[d.weekday]})`).join(", ")}
          </p>
        </div>
      )}

      {isAdminView && bulkOpen && (
        <div className="flex flex-wrap items-end gap-3 rounded border border-sky-200 bg-sky-50 p-3">
          <label className="text-sm">
            <span className="mb-1 block font-semibold">매니저</span>
            <select value={bulk.name} onChange={(e) => setBulk({ ...bulk, name: e.target.value })} className="min-h-11 rounded border border-slate-300 bg-white px-2">
              <option value="">{storeOf(roster).length ? "선택" : "매장 매니저를 먼저 등록"}</option>
              {storeSorted.map((m) => <option key={m.name} value={m.name}>{label(m.name)}</option>)}
            </select>
          </label>
          <label className="text-sm">
            <span className="mb-1 block font-semibold">시작일</span>
            <input type="date" value={bulk.from} onChange={(e) => setBulk({ ...bulk, from: e.target.value })} className="min-h-11 rounded border border-slate-300 bg-white px-2" />
          </label>
          <label className="text-sm">
            <span className="mb-1 block font-semibold">종료일</span>
            <input type="date" value={bulk.to} onChange={(e) => setBulk({ ...bulk, to: e.target.value })} className="min-h-11 rounded border border-slate-300 bg-white px-2" />
          </label>
          <label className="text-sm">
            <span className="mb-1 block font-semibold">사유</span>
            <select value={bulk.reason} onChange={(e) => setBulk({ ...bulk, reason: e.target.value })} className="min-h-11 rounded border border-slate-300 bg-white px-2">
              {["연차", "타매장 지원", "교육", "기타"].map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
          </label>
          <div className="text-sm">
            <span className="mb-1 block font-semibold">요일</span>
            <div className="flex min-h-11 items-center gap-2.5">
              {[1, 2, 3, 4, 5].map((w) => (
                <label key={w} className="flex items-center gap-1">
                  <input
                    type="checkbox"
                    checked={bulk.weekdays.includes(w)}
                    onChange={(e) => setBulk({ ...bulk, weekdays: e.target.checked ? [...bulk.weekdays, w].sort() : bulk.weekdays.filter((x) => x !== w) })}
                  />
                  {WEEKDAY_LABELS[w]}
                </label>
              ))}
            </div>
          </div>
          <button
            type="button"
            className="min-h-11 rounded border border-slate-300 bg-white px-3 text-sm font-semibold"
            onClick={() => setBulk({ ...bulk, from: `${month}-01`, to: `${month}-${String(lastDay).padStart(2, "0")}` })}
          >
            이번 달 전체
          </button>
          <button type="button" disabled={pending || !bulk.name} onClick={() => exec(() => bulkLeave("add", bulk.name, bulk.from, bulk.to, bulk.weekdays, bulk.reason))} className="min-h-11 rounded bg-[var(--admin-accent)] px-4 text-sm font-semibold text-white disabled:opacity-40">일괄 등록</button>
          <button type="button" disabled={pending || !bulk.name} onClick={() => { if (window.confirm(`${bulk.name}님의 ${bulk.from} ~ ${bulk.to} 기록을 취소할까요?`)) exec(() => bulkLeave("remove", bulk.name, bulk.from, bulk.to, bulk.weekdays, "")); }} className="min-h-11 rounded border border-slate-300 bg-white px-4 text-sm font-semibold disabled:opacity-40">일괄 취소</button>
        </div>
      )}

      {/* 데스크톱: 7열 달력 / 모바일: 평일 세로 목록 */}
      <div className="hidden md:grid grid-cols-5 gap-px rounded border border-slate-300 bg-slate-300 text-center text-sm font-semibold">
        {WEEKDAY_LABELS.slice(1, 6).map((w) => (
          <div key={w} className="bg-slate-50 py-2">{w}</div>
        ))}
      </div>
      <div className="space-y-3 md:space-y-px md:rounded md:border md:border-slate-300 md:bg-slate-300">
        {weeks.map((week, wi) => (
          <div key={wi} className="grid grid-cols-1 gap-3 md:grid-cols-5 md:gap-px">
            {week.map((dateNum, ci) => {
              // 토·일은 표시하지 않는다
              if (ci === 0 || ci === 6) return null;
              if (dateNum === null) return <div key={ci} className="hidden md:block bg-slate-50" />;
              const date = `${month}-${String(dateNum).padStart(2, "0")}`;
              const day = dayByDate.get(date);
              if (!day) return <div key={ci} className="hidden md:block bg-slate-50" />;
              const past = date < today;
              const dayLeaves = leaves.filter((l) => l.date === date);
              return (
                <div key={ci} className={`space-y-1.5 border p-2 md:border-0 ${past ? "border-slate-200 bg-slate-100 text-slate-400" : "border-slate-200 bg-white"} ${filterName ? (involves(day) ? "ring-2 ring-inset ring-violet-500" : "hidden md:block md:opacity-30") : ""}`}>
                  <div className="flex items-center justify-between text-xs">
                    <span className={`whitespace-nowrap font-semibold ${past ? "text-slate-400" : "text-slate-700"}`}>{mon}/{dateNum} ({WEEKDAY_LABELS[day.weekday]}){date === today ? " · 오늘" : ""}</span>
                    {!day.holiday && <select
                      aria-label={`${mon}월 ${dateNum}일 사무실 지원 인원`}
                      className="min-h-8 rounded border border-slate-200 bg-white px-1 text-xs"
                      value={day.full ? 0 : day.support.length}
                      disabled={pending || past}
                      onChange={(e) => exec(() => setSlots(month, date, Number(e.target.value), token))}
                    >
                      <option value={0}>매장 4명</option>
                      {Array.from({ length: MAX_SUPPORT_SLOTS }, (_, i) => i + 1).map((n) => <option key={n} value={n}>지원 {n}명</option>)}
                    </select>}
                  </div>

                  {day.holiday ? (
                    <div className="flex items-center justify-between gap-2 rounded bg-red-50 px-2 py-3 text-sm font-semibold text-red-600">
                      <span>휴일</span>
                    </div>
                  ) : day.full ? (
                    <div className={`flex items-center justify-center gap-2 rounded py-3 text-sm font-semibold ${past ? "bg-slate-200 text-slate-400" : "bg-amber-100 text-amber-900"}`}><span>매장 4명</span>{addButton(date, past)}</div>
                  ) : (
                    <>
                      {storeOf(roster).length > 0 && (
                        <div className={`flex items-center justify-center gap-2 rounded border px-1.5 py-1 text-[12px] ${past ? "border-slate-200 bg-slate-200 text-slate-400" : "border-sky-200 bg-sky-50 text-sky-900"}`}>
                          <span><span className="font-semibold">매장 :</span> {[...day.store].sort((a, b) => a.localeCompare(b, "ko")).join(", ") || "-"}</span>
                          {addButton(date, past)}
                        </div>
                      )}
                      {supportRow(day, past)}
                    </>
                  )}

                  {day.warnings.length > 0 && <p className="text-xs font-semibold text-red-600">{day.warnings.join(" · ")}</p>}

                  {!day.holiday && (extras[date] ?? []).map((name) => (
                    <div key={name} className="flex items-center justify-between rounded bg-emerald-50 px-1.5 py-1 text-xs text-emerald-800">
                      <span>인원 추가 · {label(name)}</span>
                      <button type="button" disabled={pending || past} onClick={() => exec(() => removeExtra(month, date, name, token))} className="ml-1 min-h-8 px-1 font-semibold underline">취소</button>
                    </div>
                  ))}

                  {dayLeaves.map((l) => (
                    <div key={l.id} className="flex items-center justify-between rounded bg-red-50 px-1.5 py-1 text-xs text-red-700">
                      <span>{l.reason || "연차"} · {label(l.name)}</span>
                      <button type="button" disabled={pending || past} onClick={() => exec(() => removeLeave(month, l.id, token))} className="ml-1 min-h-8 px-1 font-semibold underline">취소</button>
                    </div>
                  ))}

                  {!day.holiday && <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={pending || past || storeOf(roster).length === 0}
                      onClick={() => setLeaveDraft(date)}
                      className="min-h-8 flex-1 rounded border border-slate-200 bg-white px-1 text-xs font-semibold disabled:opacity-50"
                    >
                      {storeOf(roster).length ? "연차/지원 등록" : "매장 매니저를 먼저 등록"}
                    </button>
                    {day.overridden && (
                      <button type="button" disabled={pending || past} onClick={() => exec(() => clearOverride(month, date, token))} className="min-h-8 rounded border border-slate-200 px-1.5 text-xs">변경 해제</button>
                    )}
                  </div>}
                </div>
              );
            })}
          </div>
        ))}
      </div>

      <section className="rounded border border-slate-200 bg-white p-3 text-sm">
        <h2 className="mb-2 font-semibold">사무실 직원 이 달 근무 횟수</h2>
        <ul className="grid grid-cols-2 gap-1.5 sm:grid-cols-4 lg:grid-cols-6 xl:grid-cols-8">
          {staffSorted.map((m) => (
            <li key={m.name} className="flex items-center justify-between rounded border border-slate-200 bg-slate-50 px-2 py-1.5">
              <span className="flex min-w-0 flex-col items-start leading-tight text-slate-700">
                <span className="truncate">{m.name}</span>
                {m.junior && <span className="mt-0.5 whitespace-nowrap rounded bg-amber-100 px-1 text-[10px] font-semibold text-amber-800">1년 미만</span>}
              </span>
              <b className="ml-2 shrink-0 whitespace-nowrap text-base text-slate-900">{counts[m.name] ?? 0}<span className="text-xs font-normal text-slate-500">회</span></b>
            </li>
          ))}
        </ul>
      </section>

      {leaveDraft && (() => {
        const target = dayByDate.get(leaveDraft);
        return (
          <LeaveDialog
            dateText={`${Number(leaveDraft.slice(5, 7))}/${Number(leaveDraft.slice(8))} (${WEEKDAY_LABELS[target?.weekday ?? 0]})`}
            managers={storeSorted.map((m) => ({ name: m.name, text: label(m.name), registered: !!target?.leaves.includes(m.name) }))}
            pending={pending}
            onClose={() => setLeaveDraft(null)}
            onConfirm={(reason, names) => { const date = leaveDraft; setLeaveDraft(null); exec(() => addLeaves(month, date, names, reason, token)); }}
          />
        );
      })()}

      {extraDraft && (() => {
        const target = dayByDate.get(extraDraft);
        const weekday = target?.weekday ?? 0;
        return (
          <ExtraDialog
            dateText={`${Number(extraDraft.slice(5, 7))}/${Number(extraDraft.slice(8))} (${WEEKDAY_LABELS[weekday]})`}
            managers={storeSorted.map((m) => ({
              name: m.name,
              text: label(m.name),
              status: target?.leaves.includes(m.name) ? "부재" : extras[extraDraft]?.includes(m.name) ? "추가됨" : worksOn(m, weekday) ? "근무" : null,
            }))}
            pending={pending}
            onClose={() => setExtraDraft(null)}
            onConfirm={(names) => { const date = extraDraft; setExtraDraft(null); exec(() => addExtras(month, date, names, token)); }}
          />
        );
      })()}

      {menu && (
        <SwapDialog
          cell={menu}
          days={days}
          roster={roster}
          pending={pending}
          label={label}
          onClose={() => setMenu(null)}
          onSwap={(target) => { const from = menu; setMenu(null); exec(() => swapCells(month, from, target, token)); }}
          onReplace={(name) => { const from = menu; setMenu(null); exec(() => replaceCell(month, from, name, token)); }}
        />
      )}

      {isAdminView && (() => {
        const fmt = (s: (string | null)[] | undefined) => (s && s.length > 0 ? s.map((n, i) => `${SUPPORT_LABELS[i]} ${n ?? "-"}`).join(" · ") : "배정 없음");
        const rows = days
          .filter((d) => !d.holiday)
          .map((d) => {
            const before = initial?.days[d.date];
            const now = d.full ? undefined : d.support;
            const changed = (before ?? []).join("|") !== (now ?? []).join("|");
            return { d, before, now, changed };
          });
        const changedRows = rows.filter((r) => r.changed);
        const shown = changedOnly ? changedRows : rows;
        return (
          <details className="rounded border border-slate-200 bg-white p-3 text-sm" open={!!initial && changedRows.length > 0}>
            <summary className="cursor-pointer font-semibold">
              초기 배정 현황{initial ? ` (${new Date(initial.at).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" })} 기준, ${changedRows.length}일 변경)` : ""}
            </summary>
            {!initial ? (
              <div className="mt-2 flex flex-wrap items-center gap-2 text-slate-600">
                <span>이 달은 초기 배정 기록이 없습니다. 랜덤 배정·배정 초기화 시 자동 기록됩니다.</span>
                <button type="button" disabled={pending} onClick={() => { if (window.confirm("지금 배정을 초기 배정으로 기록할까요? 이후 변경만 비교됩니다.")) exec(() => recordInitial(month)); }} className="min-h-11 rounded border border-slate-300 bg-white px-3 font-semibold disabled:opacity-40">현재 배정을 초기 배정으로 기록</button>
              </div>
            ) : (
              <div className="mt-2 space-y-2">
                <label className="flex min-h-11 items-center gap-2 text-slate-700">
                  <input type="checkbox" checked={changedOnly} onChange={(e) => setChangedOnly(e.target.checked)} className="size-4" />
                  변경된 날만 보기
                </label>
                {shown.length === 0 ? (
                  <p className="text-slate-500">초기 배정 이후 변경된 날이 없습니다.</p>
                ) : (
                  <ul className="divide-y divide-slate-100">
                    {shown.map(({ d, before, now, changed }) => (
                      <li key={d.date} className={`grid gap-x-3 gap-y-0.5 py-1.5 sm:grid-cols-[5.5rem_1fr_1fr] ${changed ? "bg-amber-50" : ""}`}>
                        <span className="font-semibold">{Number(d.date.slice(5, 7))}/{Number(d.date.slice(8))} ({WEEKDAY_LABELS[d.weekday]})</span>
                        <span className="text-slate-500">초기: {fmt(before)}</span>
                        <span className={changed ? "font-semibold text-amber-800" : "text-slate-700"}>현재: {fmt(now)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </details>
        );
      })()}

      {isAdminView && log.length > 0 && (
        <details className="rounded border border-slate-200 bg-white p-3 text-sm">
          <summary className="cursor-pointer font-semibold">최근 변경 이력</summary>
          <ul className="mt-2 space-y-1 text-slate-600">
            {log.map((l, i) => (
              <li key={i}>{new Date(l.at).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" })} · {l.by} · {l.text}</li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
