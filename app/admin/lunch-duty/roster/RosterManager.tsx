"use client";

import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import type { LunchMember, LunchRole } from "@/lib/lunch-duty";
import { isStoreManager } from "@/lib/lunch-duty";
import { addAbsence, addMember, moveMember, removeAbsence, removeMember, updateMember } from "../actions";
import type { DutyResult } from "../actions";

const ALL_DAYS = [1, 2, 3, 4, 5];
const DAY_LABELS = ["일", "월", "화", "수", "목", "금", "토"];

const GROUPS: { role: LunchRole; title: string; desc: string; empty: string }[] = [
  {
    role: "store",
    title: "매장 매니저",
    desc: "지정한 근무 요일에 매장에 상주하며 연차 등록 대상입니다. 연차를 내면 그 날 매장 인원이 줄어 사무실 직원이 그만큼 더 투입됩니다.",
    empty: "등록된 매장 매니저가 없습니다. 등록하지 않으면 요일별 기본 지원 인원(월·금 1명, 화~목 2명)으로 배정됩니다.",
  },
  {
    role: "staff",
    title: "사무실 직원 (점심 근무 순번)",
    desc: "부족한 매장 인원을 인원별 횟수가 비슷하도록 랜덤으로 채웁니다(최대 1차·2차). 1년 미만으로 표시한 직원은 조금 더 많이 투입됩니다.",
    empty: "등록된 사무실 직원이 없습니다.",
  },
];

function DayPicker({ value, onChange }: { value: number[]; onChange: (v: number[]) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5 text-sm">
      <span className="font-semibold">근무 요일</span>
      {ALL_DAYS.map((d) => (
        <label key={d} className="flex min-h-11 items-center gap-1">
          <input type="checkbox" checked={value.includes(d)} onChange={(e) => onChange(e.target.checked ? [...value, d].sort() : value.filter((x) => x !== d))} />
          {DAY_LABELS[d]}
        </label>
      ))}
    </div>
  );
}

export default function RosterManager({ roster }: { roster: LunchMember[] }) {
  const [pending, startTransition] = useTransition();
  const [notice, setNotice] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  // 알림은 잠시 보여준 뒤 자동으로 사라진다
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), notice.kind === "ok" ? 3000 : 6000);
    return () => clearTimeout(t);
  }, [notice]);
  const [editing, setEditing] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editJunior, setEditJunior] = useState(false);
  const [absenceFor, setAbsenceFor] = useState<string | null>(null); // 배제 기간 입력 중인 직원
  const [absence, setAbsence] = useState({ from: "", to: "", reason: "" });
  const [editDays, setEditDays] = useState<number[]>(ALL_DAYS);
  const [forms, setForms] = useState<Record<LunchRole, { name: string; title: string; junior: boolean; days: number[] }>>({
    store: { name: "", title: "", junior: false, days: ALL_DAYS },
    staff: { name: "", title: "", junior: false, days: ALL_DAYS },
  });

  const exec = (task: () => Promise<DutyResult>, after?: () => void) => {
    startTransition(async () => {
      const res = await task();
      setNotice(res.ok ? { kind: "ok", text: res.message ?? "저장했습니다." } : { kind: "error", text: res.error });
      if (res.ok) after?.();
    });
  };

  const small = "min-h-9 rounded border border-slate-300 bg-white px-1 text-xs font-semibold disabled:opacity-40";
  const btn = "min-h-11 rounded border border-slate-300 bg-white px-3 text-sm font-semibold disabled:opacity-40";

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold text-slate-900">매장 근무 명단 관리</h1>
        <Link href="/admin/lunch-duty" className={`${btn} inline-flex items-center`}>스케줄로 돌아가기</Link>
      </div>

      {notice && (
        <div role="status" className={`rounded border px-3 py-2 text-sm ${notice.kind === "ok" ? "border-emerald-300 bg-emerald-50 text-emerald-800" : "border-red-300 bg-red-50 text-red-700"}`}>
          {notice.text}
        </div>
      )}

      {GROUPS.map((g) => {
        const members = roster.filter((m) => isStoreManager(m) === (g.role === "store"));
        const form = forms[g.role];
        const setForm = (patch: Partial<{ name: string; title: string; junior: boolean; days: number[] }>) => setForms({ ...forms, [g.role]: { ...form, ...patch } });
        return (
          <section key={g.role} className="rounded border border-slate-200 bg-white">
            <header className="border-b border-slate-200 px-3 py-2">
              <h2 className="font-bold text-slate-900">{g.title} <span className="text-sm font-normal text-slate-500">{members.length}명</span></h2>
              <p className="text-xs text-slate-600">{g.desc}</p>
            </header>

            <form
              className="flex flex-wrap items-end gap-3 border-b border-slate-100 p-3"
              onSubmit={(e) => {
                e.preventDefault();
                exec(() => addMember(form.name, form.title, g.role, form.junior, form.days), () => setForm({ name: "", title: "", junior: false, days: ALL_DAYS }));
              }}
            >
              <label className="text-sm">
                <span className="mb-1 block font-semibold">이름</span>
                <input value={form.name} onChange={(e) => setForm({ name: e.target.value })} maxLength={20} required className="min-h-11 w-32 rounded border border-slate-300 px-2" />
              </label>
              <label className="text-sm">
                <span className="mb-1 block font-semibold">직급</span>
                <input value={form.title} onChange={(e) => setForm({ title: e.target.value })} maxLength={10} placeholder="예: 과장" className="min-h-11 w-28 rounded border border-slate-300 px-2" />
              </label>
              {g.role === "store" && <DayPicker value={form.days} onChange={(days) => setForm({ days })} />}
              {g.role === "staff" && (
                <label className="flex min-h-11 items-center gap-1.5 text-sm">
                  <input type="checkbox" checked={form.junior} onChange={(e) => setForm({ junior: e.target.checked })} />
                  1년 미만
                </label>
              )}
              <button type="submit" disabled={pending || !form.name.trim()} className="min-h-11 rounded bg-[var(--admin-accent)] px-4 text-sm font-semibold text-white disabled:opacity-40">
                {g.title.split(" ")[0]} 추가
              </button>
            </form>

            {members.length === 0 ? (
              <p className="px-3 py-4 text-sm text-slate-500">{g.empty}</p>
            ) : (
              <ol className="grid grid-cols-1 gap-2 p-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
                {members.map((m, i) => (
                  <li key={m.name} className="rounded border border-slate-200 bg-slate-50 p-2.5">
                    {editing === m.name ? (
                      <div className="space-y-2">
                        <div className="font-semibold">{i + 1}. {m.name}</div>
                        <input value={editTitle} onChange={(e) => setEditTitle(e.target.value)} maxLength={10} aria-label={`${m.name} 직급`} placeholder="직급" className="min-h-11 w-full rounded border border-slate-300 bg-white px-2 text-sm" />
                        {g.role === "store" && <DayPicker value={editDays} onChange={setEditDays} />}
                        {g.role === "staff" && (
                          <label className="flex min-h-11 items-center gap-1.5 text-sm">
                            <input type="checkbox" checked={editJunior} onChange={(e) => setEditJunior(e.target.checked)} />
                            1년 미만
                          </label>
                        )}
                        <div className="flex gap-1.5">
                          <button type="button" disabled={pending} className={`${btn} flex-1`} onClick={() => exec(() => updateMember(m.name, editTitle, g.role, editJunior, editDays), () => setEditing(null))}>저장</button>
                          <button type="button" className={`${btn} flex-1`} onClick={() => setEditing(null)}>취소</button>
                        </div>
                        {g.role === "store" && (
                          <button
                            type="button"
                            disabled={pending}
                            className={`${btn} w-full`}
                            onClick={() => exec(() => updateMember(m.name, editTitle, g.role === "store" ? "staff" : "store", editJunior, editDays), () => setEditing(null))}
                          >
                            {g.role === "store" ? "사무실 직원으로 이동" : "매장 매니저로 이동"}
                          </button>
                        )}
                      </div>
                    ) : (
                      <>
                        <div className="flex flex-wrap items-baseline gap-1.5">
                          <span className="text-sm font-semibold text-slate-500">{i + 1}</span>
                          <span className="font-bold text-slate-900">{m.name}</span>
                          <span className="text-sm text-slate-600">{m.title ?? ""}</span>
                          {g.role === "store" && <span className="rounded bg-sky-100 px-1.5 text-[11px] font-semibold text-sky-800">{m.workdays ? m.workdays.map((d) => DAY_LABELS[d]).join("·") : "매일"}</span>}
                          {m.junior && <span className="rounded bg-amber-100 px-1.5 text-[11px] font-semibold text-amber-800">1년 미만</span>}
                        </div>
                        <div className="mt-2 grid grid-cols-4 gap-1">
                          <button type="button" disabled={pending || i === 0} className={small} onClick={() => exec(() => moveMember(m.name, "up"))}>위로</button>
                          <button type="button" disabled={pending || i === members.length - 1} className={small} onClick={() => exec(() => moveMember(m.name, "down"))}>아래로</button>
                          <button type="button" disabled={pending} className={small} onClick={() => { setEditing(m.name); setEditTitle(m.title ?? ""); setEditJunior(!!m.junior); setEditDays(m.workdays ?? ALL_DAYS); }}>수정</button>
                          <button
                            type="button"
                            disabled={pending}
                            className={`${small} text-red-600`}
                            onClick={() => { if (window.confirm(`${m.name}님을 명단에서 삭제할까요?\n이미 입력된 연차 기록은 남아 있습니다.`)) exec(() => removeMember(m.name)); }}
                          >
                            삭제
                          </button>
                        </div>
                        {g.role === "staff" && (
                          <div className="mt-2 space-y-1.5 border-t border-slate-200 pt-2">
                            {(m.absences ?? []).map((a) => (
                              <div key={a.id} className="flex items-center justify-between gap-1 rounded bg-violet-50 px-1.5 py-1 text-xs text-violet-900">
                                <span>배제 {a.from.slice(2)} ~ {a.to.slice(2)}{a.reason ? ` · ${a.reason}` : ""}</span>
                                <button type="button" disabled={pending} className="min-h-9 px-1 font-semibold underline" onClick={() => { if (window.confirm(`${m.name}님의 배제 기간을 해제할까요?`)) exec(() => removeAbsence(m.name, a.id)); }}>해제</button>
                              </div>
                            ))}
                            {absenceFor === m.name ? (
                              <div className="space-y-1.5">
                                <div className="flex gap-1.5">
                                  <input type="date" aria-label="배제 시작일" value={absence.from} onChange={(e) => setAbsence({ ...absence, from: e.target.value, to: absence.to || e.target.value })} className="min-h-11 min-w-0 flex-1 rounded border border-slate-300 bg-white px-1 text-sm" />
                                  <input type="date" aria-label="배제 종료일" value={absence.to} min={absence.from} onChange={(e) => setAbsence({ ...absence, to: e.target.value })} className="min-h-11 min-w-0 flex-1 rounded border border-slate-300 bg-white px-1 text-sm" />
                                </div>
                                <input value={absence.reason} maxLength={30} placeholder="사유 (예: 휴직)" onChange={(e) => setAbsence({ ...absence, reason: e.target.value })} className="min-h-11 w-full rounded border border-slate-300 bg-white px-2 text-sm" />
                                <div className="flex gap-1.5">
                                  <button type="button" disabled={pending || !absence.from || !absence.to} className={`${btn} flex-1`} onClick={() => exec(() => addAbsence(m.name, absence.from, absence.to, absence.reason), () => { setAbsenceFor(null); setAbsence({ from: "", to: "", reason: "" }); })}>등록</button>
                                  <button type="button" className={`${btn} flex-1`} onClick={() => setAbsenceFor(null)}>취소</button>
                                </div>
                                <p className="text-[11px] text-slate-500">이 기간에는 배정에서 빠지고, 빠진 칸만 다른 직원으로 채워집니다.</p>
                              </div>
                            ) : (
                              <button type="button" disabled={pending} className={`${small} w-full`} onClick={() => { setAbsenceFor(m.name); setAbsence({ from: "", to: "", reason: "" }); }}>배제 기간 추가</button>
                            )}
                          </div>
                        )}
                      </>
                    )}
                  </li>
                ))}
              </ol>
            )}
          </section>
        );
      })}

      <p className="text-xs text-slate-500">이름은 연차·교환 기록과 연결되어 수정할 수 없습니다. 이름을 바꾸려면 삭제 후 다시 추가해 주세요. 사무실 직원은 인원별 횟수가 비슷하도록 랜덤 배정되며, 순서는 단순 표시용입니다.</p>
    </div>
  );
}
