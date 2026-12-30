"use client";
import { Fragment, useEffect, useState, useCallback } from "react";
import { FIX_LOG_TARGETS, FIX_LOG_STATUSES, type FixLog } from "@/lib/fix-logs";

// 오류 수정 내역 — 출고패스·입고스케쥴처럼 외부 지점이 보는 화면의 오류를 상세히 기록한다.
const TARGET_CLS: Record<string, string> = {
  출고패스: "bg-orange-100 text-orange-700",
  입고스케쥴: "bg-blue-100 text-blue-700",
  기타: "bg-gray-100 text-gray-600",
};

const todayKst = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Seoul" });

type Form = {
  target: string; title: string; occurred_on: string; resolved_on: string;
  symptom: string; cause: string; action_taken: string; impact: string; prevention: string; status: string;
};
const emptyForm = (): Form => ({
  target: "출고패스", title: "", occurred_on: todayKst(), resolved_on: "",
  symptom: "", cause: "", action_taken: "", impact: "", prevention: "", status: "조치완료",
});
const toForm = (l: FixLog): Form => ({
  target: l.target, title: l.title, occurred_on: l.occurred_on ?? "", resolved_on: l.resolved_on ?? "",
  symptom: l.symptom ?? "", cause: l.cause ?? "", action_taken: l.action_taken ?? "",
  impact: l.impact ?? "", prevention: l.prevention ?? "", status: l.status,
});

// 내용에서 **이렇게** 감싼 핵심 구절만 강조한다. 증상·원인은 파란색, 조치·재발 방지는 빨간색
const SECTIONS: { key: keyof FixLog; label: string; mark: string }[] = [
  { key: "symptom", label: "증상", mark: "text-blue-700" },
  { key: "cause", label: "원인", mark: "text-blue-700" },
  { key: "action_taken", label: "조치", mark: "text-red-600" },
  { key: "impact", label: "영향 범위", mark: "text-blue-700" },
  { key: "prevention", label: "재발 방지 조치", mark: "text-red-600" },
];

const emphasize = (text: string, cls: string) =>
  text.split(/\*\*(.+?)\*\*/g).map((part, i) => (i % 2 ? <strong key={i} className={`font-bold ${cls}`}>{part}</strong> : part));

export default function FixLogTab() {
  const [rows, setRows] = useState<FixLog[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [needsMigration, setNeedsMigration] = useState(false);

  const [q, setQ] = useState("");
  const [appliedQ, setAppliedQ] = useState("");
  const [target, setTarget] = useState("all");
  const [page, setPage] = useState(1);
  const [openId, setOpenId] = useState<number | null>(null);
  const pageSize = 20;

  // 폼 모달 — editingId가 null이면 신규 등록
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<Form>(emptyForm());
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setNeedsMigration(false);
    try {
      const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
      if (appliedQ) params.set("q", appliedQ);
      if (target !== "all") params.set("target", target);
      const res = await fetch(`/api/admin/fix-logs?${params.toString()}`);
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setRows(data.rows ?? []);
        setTotal(data.total ?? 0);
      } else {
        if (data?.needsMigration) setNeedsMigration(true);
        setRows([]); setTotal(0);
      }
    } catch {
      setRows([]); setTotal(0);
    } finally {
      setLoading(false);
    }
  }, [page, appliedQ, target]);

  useEffect(() => { load(); }, [load]);

  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }));

  const openNew = () => { setEditingId(null); setForm(emptyForm()); setFormError(""); setFormOpen(true); };
  const openEdit = (l: FixLog) => { setEditingId(l.id); setForm(toForm(l)); setFormError(""); setFormOpen(true); };

  const save = async () => {
    if (!form.title.trim()) { setFormError("제목을 입력해주세요."); return; }
    setSaving(true); setFormError("");
    try {
      const res = await fetch(editingId ? `/api/admin/fix-logs/${editingId}` : "/api/admin/fix-logs", {
        method: editingId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { setFormError(data.error ?? "저장에 실패했습니다."); return; }
      setFormOpen(false);
      load();
    } catch {
      setFormError("네트워크 오류로 저장에 실패했습니다.");
    } finally {
      setSaving(false);
    }
  };

  const remove = async (l: FixLog) => {
    if (!confirm(`'${l.title}' 기록을 삭제할까요?`)) return;
    const res = await fetch(`/api/admin/fix-logs/${l.id}`, { method: "DELETE" });
    if (!res.ok) { const d = await res.json().catch(() => ({})); alert(d.error ?? "삭제에 실패했습니다."); return; }
    load();
  };

  const inputCls = "w-full border border-gray-200 px-3 py-2 text-[15px] rounded focus:outline-none focus:border-blue-600";
  const areaCls = `${inputCls} min-h-[80px] resize-y`;

  return (
    <div className="space-y-4 max-w-[1400px]">
      <h2 className="sr-only">오류 수정 내역</h2>

      {needsMigration && (
        <div className="p-5 bg-amber-50 border border-amber-200 rounded-xl text-base font-semibold text-amber-800">
          ⚠ fix_logs 테이블이 없습니다. <code className="bg-amber-100 px-1.5 py-0.5 rounded">supabase/migrate_add_fix_logs.sql</code> 을 SQL 에디터에서 실행해주세요.
        </div>
      )}

      {/* 필터 */}
      <div className="bg-white border border-gray-200 rounded-xl shadow-sm px-4 py-3 flex items-center flex-wrap gap-3">
        <div className="flex flex-wrap gap-1 rounded-lg bg-gray-100 p-1">
          {["all", ...FIX_LOG_TARGETS].map((t) => (
            <button key={t} type="button" aria-pressed={target === t} onClick={() => { setTarget(t); setPage(1); }}
              className={`rounded-md px-3 py-1.5 text-[13px] font-semibold ${target === t ? "bg-white text-blue-700 shadow-sm" : "text-gray-500 hover:text-gray-800"}`}>
              {t === "all" ? "전체" : t}
            </button>
          ))}
        </div>
        {/* 입력창과 버튼은 한 묶음 — 줄이 바뀌어도 떨어지지 않는다 */}
        <div className="flex items-center gap-2">
          <input value={q} onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && (setAppliedQ(q), setPage(1))}
            placeholder="제목·증상·원인 검색"
            className="w-56 min-w-0 border border-gray-200 px-3 py-2 text-[14px] rounded focus:outline-none focus:border-blue-600" />
          <button onClick={() => { setAppliedQ(q); setPage(1); }}
            className="px-4 py-2 bg-[#303236] text-white text-[14px] font-semibold rounded whitespace-nowrap hover:bg-[#243d5e]">검색</button>
          <button onClick={openNew}
            className="px-4 py-2 bg-[#303236] text-white text-[14px] font-semibold rounded whitespace-nowrap hover:bg-[#243d5e]">등록</button>
        </div>
        {(appliedQ || target !== "all") && (
          <button onClick={() => { setQ(""); setAppliedQ(""); setTarget("all"); setPage(1); }}
            className="px-4 py-2 border border-gray-200 text-[15px] text-gray-500 rounded hover:border-gray-400">초기화</button>
        )}
      </div>

      {/* 목록 */}
      {loading ? (
        <div className="flex items-center gap-3 py-20 text-base text-gray-400">
          <span className="w-6 h-6 border-2 border-[#E5541B] border-t-transparent rounded-full animate-spin" />
          불러오는 중...
        </div>
      ) : rows.length === 0 ? (
        <div className="bg-white border border-gray-200 rounded-xl shadow-sm py-20 text-center text-gray-400 text-base">
          {appliedQ || target !== "all" ? "조건에 맞는 기록이 없습니다." : "아직 기록된 오류 수정 내역이 없습니다."}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white shadow-sm">
            <table className="w-full min-w-[860px] text-[13px]">
              <thead>
                <tr className="border-b bg-gray-50 text-left text-[12px] text-gray-500">
                  {["번호", "발생일", "대상", "제목", "상태", "해결일", "작성자", "관리"].map((h) => (
                    <th key={h} className={`px-4 py-2.5 font-semibold whitespace-nowrap ${h === "제목" ? "!text-left" : ""}`}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {rows.map((l, i) => {
                  const open = openId === l.id;
                  return (
                    <Fragment key={l.id}>
                      <tr className={open ? "bg-blue-50/40" : "hover:bg-gray-50"}>
                        <td className="px-4 py-2.5 whitespace-nowrap text-gray-500">{total - (page - 1) * pageSize - i}</td>
                        <td className="px-4 py-2.5 whitespace-nowrap text-gray-500">{l.occurred_on ?? "-"}</td>
                        <td className="px-4 py-2.5 whitespace-nowrap">
                          <span className={`px-2 py-0.5 text-[12px] font-bold rounded-full ${TARGET_CLS[l.target] ?? TARGET_CLS["기타"]}`}>{l.target}</span>
                        </td>
                        <td className="w-full max-w-0 px-4 py-2.5 !text-left">
                          <button type="button" aria-expanded={open} onClick={() => setOpenId(open ? null : l.id)}
                            title={l.title} className="block w-full truncate text-left text-[14px] font-bold text-gray-900 hover:text-blue-700">{l.title}</button>
                        </td>
                        <td className="px-4 py-2.5 whitespace-nowrap">
                          <span className={`px-2 py-0.5 text-[12px] font-bold rounded-full ${l.status === "조치완료" ? "bg-green-100 text-green-700" : "bg-amber-100 text-amber-700"}`}>{l.status}</span>
                        </td>
                        <td className="px-4 py-2.5 whitespace-nowrap text-gray-500">{l.resolved_on ?? "-"}</td>
                        <td className="px-4 py-2.5 whitespace-nowrap text-gray-500">{l.author_name}</td>
                        <td className="px-4 py-2.5 whitespace-nowrap">
                          <div className="flex gap-1.5">
                            <button onClick={() => openEdit(l)} className="px-3 py-1 border border-gray-200 rounded hover:bg-white">수정</button>
                            <button onClick={() => remove(l)} className="px-3 py-1 border border-red-200 text-red-600 rounded hover:bg-red-50">삭제</button>
                          </div>
                        </td>
                      </tr>
                      {open && (
                        <tr>
                          <td colSpan={8} className="bg-gray-50/60 px-4 py-3">
                            <table className="w-full border-collapse bg-white text-[14px]">
                              <tbody>
                                {SECTIONS.map(({ key, label, mark }) => (
                                  <tr key={key}>
                                    <th scope="row" className="w-36 border border-gray-200 bg-gray-50 px-3 py-2 !text-left align-top text-[13px] font-bold text-gray-600">{label}</th>
                                    <td className="border border-gray-200 px-3 py-2 !text-left whitespace-pre-wrap text-gray-800">{l[key] ? emphasize(String(l[key]), mark) : <span className="text-gray-400">-</span>}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-1.5 py-2">
              <button onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page === 1}
                className="px-3 py-1.5 text-[14px] border border-gray-200 rounded disabled:opacity-40 hover:bg-gray-50">이전</button>
              <span className="px-4 text-[14px] text-gray-600">{page} / {totalPages}</span>
              <button onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={page === totalPages}
                className="px-3 py-1.5 text-[14px] border border-gray-200 rounded disabled:opacity-40 hover:bg-gray-50">다음</button>
            </div>
          )}
        </div>
      )}

      {/* 등록/수정 모달 */}
      {formOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-start justify-center overflow-y-auto p-4" onClick={() => !saving && setFormOpen(false)}>
          <div className="bg-white rounded-xl shadow-xl w-full max-w-[720px] my-6 p-6 space-y-4" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-xl font-bold text-gray-900">{editingId ? "수정 내역 편집" : "수정 내역 등록"}</h2>

            <div className="grid sm:grid-cols-2 gap-3">
              <label className="block text-[14px] font-semibold text-gray-600">대상
                <select value={form.target} onChange={(e) => set("target", e.target.value)} className={`${inputCls} mt-1 bg-white`}>
                  {FIX_LOG_TARGETS.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              </label>
              <label className="block text-[14px] font-semibold text-gray-600">상태
                <select value={form.status} onChange={(e) => set("status", e.target.value)} className={`${inputCls} mt-1 bg-white`}>
                  {FIX_LOG_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </label>
              <label className="block text-[14px] font-semibold text-gray-600">발생일
                <input type="date" value={form.occurred_on} onChange={(e) => set("occurred_on", e.target.value)} className={`${inputCls} mt-1`} />
              </label>
              <label className="block text-[14px] font-semibold text-gray-600">해결일
                <input type="date" value={form.resolved_on} onChange={(e) => set("resolved_on", e.target.value)} className={`${inputCls} mt-1`} />
              </label>
            </div>

            <label className="block text-[14px] font-semibold text-gray-600">제목 *
              <input value={form.title} onChange={(e) => set("title", e.target.value)} placeholder="예: 마감 후 등록한 공지가 '출고 (최종)'으로 표시" className={`${inputCls} mt-1`} />
            </label>
            <p className="text-[13px] text-gray-500">핵심 구절은 **이렇게** 감싸면 굵은 색 글씨로 보입니다.</p>
            {SECTIONS.map(({ key, label }) => (
              <label key={key} className="block text-[14px] font-semibold text-gray-600">{label}
                <textarea value={form[key as keyof Form]} onChange={(e) => set(key as keyof Form, e.target.value)} className={`${areaCls} mt-1`} />
              </label>
            ))}

            {formError && <p className="text-[14px] text-red-600">{formError}</p>}
            <div className="flex justify-end gap-2 pt-1">
              <button onClick={() => setFormOpen(false)} disabled={saving} className="px-5 py-2 border border-gray-200 text-[15px] rounded hover:bg-gray-50">취소</button>
              <button onClick={save} disabled={saving} className="px-6 py-2 bg-[#303236] text-white text-[15px] font-semibold rounded hover:bg-[#243d5e] disabled:opacity-50">
                {saving ? "저장 중..." : "저장"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
