"use client";
import { useEffect, useState, useCallback } from "react";
import { BTN, CARD, EMPTY, FIELD, ROW, Segmented, TABLE_CARD, THEAD } from "./ui";

type Log = {
  id: number;
  actor_id: string | null;
  actor_name: string;
  action: "create" | "update" | "delete";
  resource: string;
  resource_label: string | null;
  target: string | null;
  target_id: string | null;
  summary: string;
  created_at: string;
};

// 분류 필터 목록 (로깅 시 쓰는 resource 키와 일치)
const RESOURCES: { value: string; label: string }[] = [
  { value: "all",            label: "전체 분류" },
  { value: "products",       label: "상품" },
  { value: "stores",         label: "매장" },
  { value: "members",        label: "회원" },
  { value: "brands",         label: "브랜드" },
  { value: "manufacturers",  label: "제조사" },
  { value: "catalog",        label: "카탈로그" },
  { value: "brand-catalogs", label: "브랜드 카탈로그" },
  { value: "hero-slides",    label: "메인 비주얼" },
  { value: "site-settings",  label: "사이트 설정" },
  { value: "inquiries",      label: "문의" },
  { value: "analytics",      label: "분석/픽셀" },
  { value: "fix-logs",       label: "오류 수정 내역" },
];
const RESOURCE_LABEL: Record<string, string> = Object.fromEntries(RESOURCES.map(r => [r.value, r.label]));

const ACTION_META: Record<Log["action"], { label: string; cls: string }> = {
  create: { label: "등록", cls: "bg-emerald-50 text-emerald-700" },
  update: { label: "수정", cls: "bg-blue-50 text-blue-600" },
  delete: { label: "삭제", cls: "bg-red-50 text-red-600" },
};

function fmt(iso: string): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

export default function LogsTab() {
  const [rows, setRows]       = useState<Log[]>([]);
  const [total, setTotal]     = useState(0);
  const [loading, setLoading] = useState(true);
  const [needsMigration, setNeedsMigration] = useState(false);

  // 필터 입력값
  const [q, setQ]                 = useState("");
  const [appliedQ, setAppliedQ]   = useState("");
  const [action, setAction]       = useState("all");
  const [resource, setResource]   = useState("all");
  const [dateStart, setDateStart] = useState("");
  const [dateEnd, setDateEnd]     = useState("");
  const [page, setPage]           = useState(1);
  const pageSize = 30;

  const load = useCallback(async () => {
    setLoading(true);
    setNeedsMigration(false);
    try {
      const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
      if (appliedQ)  params.set("q", appliedQ);
      if (action !== "all")   params.set("action", action);
      if (resource !== "all") params.set("resource", resource);
      if (dateStart) params.set("dateStart", dateStart);
      if (dateEnd)   params.set("dateEnd", dateEnd);

      const res = await fetch(`/api/admin/logs?${params.toString()}`);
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
  }, [page, appliedQ, action, resource, dateStart, dateEnd]);

  useEffect(() => { load(); }, [load]);

  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const isFiltered = appliedQ || action !== "all" || resource !== "all" || dateStart || dateEnd;

  const reset = () => {
    setQ(""); setAppliedQ(""); setAction("all"); setResource("all");
    setDateStart(""); setDateEnd(""); setPage(1);
  };
  const applySearch = () => { setAppliedQ(q); setPage(1); };

  return (
    <div className="space-y-3">
      <h2 className="sr-only">활동 로그</h2>

      {needsMigration && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm font-semibold text-amber-800">
          audit_logs 테이블이 없습니다. <code className="rounded bg-amber-100 px-1.5 py-0.5">supabase/migrate_add_audit_logs.sql</code> 을 Supabase SQL Editor에서 실행해주세요.
        </div>
      )}

      <div className={`${CARD} flex flex-wrap items-center gap-2 p-2`}>
        <input aria-label="검색어" value={q} onChange={e => setQ(e.target.value)}
          onKeyDown={e => e.key === "Enter" && applySearch()}
          placeholder="담당자 이름 또는 내용 검색 후 Enter" className={`${FIELD} min-w-[200px] max-w-72 flex-1`} />
        <Segmented label="작업" value={action} onChange={v => { setAction(v); setPage(1); }}
          options={[["all", "전체"], ["create", "등록"], ["update", "수정"], ["delete", "삭제"]]} />
        <select aria-label="분류" value={resource} onChange={e => { setResource(e.target.value); setPage(1); }} className={FIELD}>
          {RESOURCES.map(r => <option key={r.value} value={r.value}>{r.label}</option>)}
        </select>
        <span className="flex items-center gap-1 text-xs text-slate-500">
          <input type="date" aria-label="기간 시작" value={dateStart} onChange={e => { setDateStart(e.target.value); setPage(1); }} className={FIELD} />
          ~
          <input type="date" aria-label="기간 끝" value={dateEnd} onChange={e => { setDateEnd(e.target.value); setPage(1); }} className={FIELD} />
        </span>
        {isFiltered && <button type="button" onClick={reset} className="ml-auto text-xs text-slate-500 hover:underline">초기화</button>}
      </div>

      {loading ? (
        <div className={EMPTY}>불러오는 중...</div>
      ) : rows.length === 0 ? (
        <div className={`${CARD} ${EMPTY}`}>{isFiltered ? "조건에 맞는 로그가 없습니다." : "아직 기록된 활동 로그가 없습니다."}</div>
      ) : (
        <div className={TABLE_CARD}>
          <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="활동 로그 표">
            <table className="w-full min-w-[720px] table-fixed">
              <thead className={THEAD}>
                <tr>
                  <th scope="col" className="w-36">일시</th>
                  <th scope="col" className="w-28">담당자</th>
                  <th scope="col" className="w-20">작업</th>
                  <th scope="col" className="w-32">분류</th>
                  <th scope="col">내용</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(log => {
                  const meta = ACTION_META[log.action];
                  return (
                    <tr key={log.id} className={`${ROW} hover:bg-slate-50`}>
                      <td className="whitespace-nowrap tabular-nums text-slate-500">{fmt(log.created_at)}</td>
                      <td className="truncate font-semibold text-slate-800">{log.actor_name}</td>
                      <td className="whitespace-nowrap">
                        <span className={`inline-block rounded-full px-2 font-semibold ${meta?.cls ?? "bg-slate-100 text-slate-600"}`}>{meta?.label ?? log.action}</span>
                      </td>
                      <td className="truncate text-slate-600">{log.resource_label ?? RESOURCE_LABEL[log.resource] ?? log.resource}</td>
                      <td data-align-start className="truncate text-slate-700" title={log.summary}>{log.summary}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-2 border-t border-slate-100 px-3 py-2">
              <button type="button" onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1} className={`${BTN} py-1`}>이전</button>
              <span className="text-xs tabular-nums text-slate-600">{page} / {totalPages}</span>
              <button type="button" onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page === totalPages} className={`${BTN} py-1`}>다음</button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
