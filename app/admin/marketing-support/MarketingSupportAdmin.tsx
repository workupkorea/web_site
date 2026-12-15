"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  SUPPORT_FILE_KINDS, SUPPORT_STATUSES, fmtSize, fmtWon, isWithinPeriod,
  type SupportApplication, type SupportCampaign, type SupportStatus,
} from "@/lib/branch-support";

type AppRow = SupportApplication & { stores?: { name: string; store_code?: string | null } | null };
type StoreRow = { id: number; name: string };

const BTN = "rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50";
const BTN_PRIMARY = "rounded-md bg-slate-900 px-3 py-1.5 text-sm font-semibold text-white hover:bg-slate-700 disabled:opacity-50";
const INPUT = "w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-sm";
const STATUS_COLOR: Record<SupportStatus, string> = {
  접수: "bg-blue-50 text-blue-700", 보완요청: "bg-amber-50 text-amber-700", 승인: "bg-emerald-50 text-emerald-700",
  지급완료: "bg-slate-100 text-slate-700", 반려: "bg-red-50 text-red-600",
};

const EMPTY_CAMPAIGN = {
  title: "", start_date: "", end_date: "", support_amount: 200000, min_cost: 300000, min_followers: 10000,
  intro_text: "", contact_text: "", is_active: true,
};

export default function MarketingSupportAdmin() {
  const [campaigns, setCampaigns] = useState<SupportCampaign[]>([]);
  const [campaignId, setCampaignId] = useState<number | null>(null);
  const [apps, setApps] = useState<AppRow[]>([]);
  const [stores, setStores] = useState<StoreRow[]>([]);
  const [filter, setFilter] = useState<SupportStatus | "전체">("전체");
  const [openId, setOpenId] = useState<number | null>(null);
  const [editing, setEditing] = useState<(Partial<SupportCampaign> & typeof EMPTY_CAMPAIGN) | null>(null);
  const [msg, setMsg] = useState<{ text: string; err?: boolean } | null>(null);
  const [needsMigration, setNeedsMigration] = useState(false);
  const [loading, setLoading] = useState(true);

  const flash = (text: string, err = false) => { setMsg({ text, err }); setTimeout(() => setMsg(null), 4000); };

  const load = useCallback(async (id?: number | null) => {
    setLoading(true);
    const res = await fetch(`/api/admin/marketing-support${id ? `?campaignId=${id}` : ""}`, { cache: "no-store" });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) { setNeedsMigration(Boolean(d.needsMigration)); flash(d.error ?? "불러오지 못했습니다.", true); setLoading(false); return; }
    setNeedsMigration(false);
    setCampaigns(d.campaigns); setCampaignId(d.campaignId); setApps(d.applications); setStores(d.stores);
    setLoading(false);
  }, []);
  useEffect(() => { load(); }, [load]);

  const campaign = campaigns.find((c) => c.id === campaignId) ?? null;
  const shown = filter === "전체" ? apps : apps.filter((a) => a.status === filter);
  const notApplied = useMemo(() => {
    const done = new Set(apps.filter((a) => a.status !== "반려").map((a) => a.store_id));
    return stores.filter((s) => !done.has(s.id));
  }, [apps, stores]);
  const counts = useMemo(() => {
    const m: Record<string, number> = {};
    for (const a of apps) m[a.status] = (m[a.status] ?? 0) + 1;
    return m;
  }, [apps]);

  const saveCampaign = async () => {
    if (!editing) return;
    const res = await fetch("/api/admin/marketing-support", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(editing) });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) { flash(d.error ?? "저장 실패", true); return; }
    flash("회차를 저장했습니다.");
    setEditing(null);
    load(d.campaign.id);
  };

  const saveApp = async (a: AppRow, patch: { status?: SupportStatus; admin_memo?: string; pay_month?: string }) => {
    const res = await fetch(`/api/admin/marketing-support/${a.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(patch) });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) { flash(d.error ?? "저장 실패", true); return; }
    setApps((list) => list.map((x) => (x.id === a.id ? d.application : x)));
    flash("저장했습니다.");
  };

  // CSV(엑셀에서 바로 열림 — UTF-8 BOM) 내려받기. 지급 명세서 정리용.
  const downloadCsv = () => {
    const head = ["지점", "인스타 계정", "팔로워", "촬영비", "지원금", "릴스 URL", "담당자", "연락처", "상태", "지급 반영 월", "메모", "신청일"];
    const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const rows = apps.map((a) => [
      a.stores?.name, "@" + a.influencer_handle, a.followers, a.cost, campaign?.support_amount, a.reels_url,
      a.contact_name, a.contact_phone, a.status, a.pay_month, a.admin_memo, a.created_at.slice(0, 10),
    ].map(esc).join(","));
    const blob = new Blob(["﻿" + [head.map(esc).join(","), ...rows].join("\r\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const el = document.createElement("a");
    el.href = url; el.download = `지점마케팅지원_${campaign?.title ?? ""}.csv`; el.click();
    URL.revokeObjectURL(url);
  };

  if (needsMigration) {
    return (
      <div className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
        DB 테이블이 아직 없습니다. <b>supabase/migrate_add_branch_support.sql</b> 내용을 <b>/admin/db-status</b> SQL 에디터에서 1회 실행해 주세요.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {msg && <div role="status" className={`rounded-md px-3 py-2 text-sm font-semibold ${msg.err ? "bg-red-50 text-red-600" : "bg-emerald-50 text-emerald-700"}`}>{msg.text}</div>}

      {/* 회차 선택·설정 */}
      <section className="rounded-lg border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-center gap-2">
          <select className="rounded-md border border-slate-300 px-2.5 py-1.5 text-sm" value={campaignId ?? ""} onChange={(e) => load(Number(e.target.value))}>
            {campaigns.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
          </select>
          {campaign && (
            <>
              <span className="text-sm text-slate-500">{campaign.start_date} ~ {campaign.end_date} · 지점당 {fmtWon(campaign.support_amount)}</span>
              <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${campaign.is_active && isWithinPeriod(campaign) ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>
                {!campaign.is_active ? "비노출" : isWithinPeriod(campaign) ? "지점 화면 노출 중" : "기간 외(비노출)"}
              </span>
              <button className={BTN} onClick={() => setEditing({ ...EMPTY_CAMPAIGN, ...campaign, intro_text: campaign.intro_text ?? "", contact_text: campaign.contact_text ?? "" })}>설정 수정</button>
            </>
          )}
          <button className={BTN} onClick={() => setEditing({ ...EMPTY_CAMPAIGN })}>새 회차 만들기</button>
        </div>

        {editing && (
          <div className="mt-4 grid gap-3 border-t border-slate-100 pt-4 sm:grid-cols-2">
            <label className="sm:col-span-2 text-sm font-semibold">제목
              <input className={INPUT} value={editing.title} onChange={(e) => setEditing({ ...editing, title: e.target.value })} placeholder="예: SNS(릴스) 마케팅 비용 5차 지원" /></label>
            <label className="text-sm font-semibold">시작일(이 날부터 노출)
              <input type="date" className={INPUT} value={editing.start_date} onChange={(e) => setEditing({ ...editing, start_date: e.target.value })} /></label>
            <label className="text-sm font-semibold">종료일(포함)
              <input type="date" className={INPUT} value={editing.end_date} onChange={(e) => setEditing({ ...editing, end_date: e.target.value })} /></label>
            <label className="text-sm font-semibold">지원금(원)
              <input type="number" className={INPUT} value={editing.support_amount} onChange={(e) => setEditing({ ...editing, support_amount: Number(e.target.value) })} /></label>
            <label className="text-sm font-semibold">촬영비 최소(원)
              <input type="number" className={INPUT} value={editing.min_cost} onChange={(e) => setEditing({ ...editing, min_cost: Number(e.target.value) })} /></label>
            <label className="text-sm font-semibold">최소 팔로워
              <input type="number" className={INPUT} value={editing.min_followers} onChange={(e) => setEditing({ ...editing, min_followers: Number(e.target.value) })} /></label>
            <label className="text-sm font-semibold">문의처
              <input className={INPUT} value={editing.contact_text} onChange={(e) => setEditing({ ...editing, contact_text: e.target.value })} /></label>
            <label className="sm:col-span-2 text-sm font-semibold">안내문(줄바꿈 그대로 노출)
              <textarea rows={10} className={INPUT} value={editing.intro_text} onChange={(e) => setEditing({ ...editing, intro_text: e.target.value })} /></label>
            <label className="flex items-center gap-2 text-sm font-semibold">
              <input type="checkbox" checked={editing.is_active} onChange={(e) => setEditing({ ...editing, is_active: e.target.checked })} /> 지점 화면에 노출(기간 안일 때)</label>
            <div className="flex justify-end gap-2 sm:col-span-2">
              <button className={BTN} onClick={() => setEditing(null)}>취소</button>
              <button className={BTN_PRIMARY} onClick={saveCampaign}>저장</button>
            </div>
          </div>
        )}
      </section>

      {/* 현황 요약 */}
      {campaign && (
        <section className="flex flex-wrap items-center gap-2">
          <button className={`${BTN} ${filter === "전체" ? "!bg-slate-900 !text-white" : ""}`} onClick={() => setFilter("전체")}>전체 {apps.length}</button>
          {SUPPORT_STATUSES.map((s) => (
            <button key={s} className={`${BTN} ${filter === s ? "!bg-slate-900 !text-white" : ""}`} onClick={() => setFilter(s)}>{s} {counts[s] ?? 0}</button>
          ))}
          <span className="ml-auto text-sm text-slate-500">승인·지급 예정액 {fmtWon(((counts["승인"] ?? 0) + (counts["지급완료"] ?? 0)) * campaign.support_amount)}</span>
          <button className={BTN} onClick={downloadCsv} disabled={!apps.length}>엑셀(CSV) 다운로드</button>
        </section>
      )}

      {/* 신청 목록 */}
      <section className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        {loading ? <p className="p-6 text-sm text-slate-500">불러오는 중...</p> : shown.length === 0 ? (
          <p className="p-6 text-sm text-slate-500">신청 내역이 없습니다.</p>
        ) : shown.map((a) => (
          <AppItem key={a.id} a={a} open={openId === a.id} onToggle={() => setOpenId(openId === a.id ? null : a.id)} onSave={saveApp} />
        ))}
      </section>

      {/* 미신청 지점 */}
      {campaign && (
        <details className="rounded-lg border border-slate-200 bg-white p-4">
          <summary className="cursor-pointer text-sm font-semibold text-slate-700">미신청 지점 {notApplied.length}곳</summary>
          <p className="mt-2 text-sm text-slate-600">{notApplied.map((s) => s.name).join(", ") || "모든 지점이 신청했습니다."}</p>
        </details>
      )}
    </div>
  );
}

function AppItem({ a, open, onToggle, onSave }: {
  a: AppRow; open: boolean; onToggle: () => void;
  onSave: (a: AppRow, patch: { status?: SupportStatus; admin_memo?: string; pay_month?: string }) => void;
}) {
  const [status, setStatus] = useState<SupportStatus>(a.status);
  const [memo, setMemo] = useState(a.admin_memo ?? "");
  const [payMonth, setPayMonth] = useState(a.pay_month ?? "");
  return (
    <div className="border-b border-slate-100 last:border-0">
      <button type="button" onClick={onToggle} className="flex w-full flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 text-left hover:bg-slate-50">
        <span className="w-40 truncate text-sm font-bold text-slate-900">{a.stores?.name ?? `지점 ${a.store_id}`}</span>
        <span className="text-sm text-slate-600">@{a.influencer_handle} · {a.followers.toLocaleString()}명</span>
        <span className="text-sm text-slate-600">{fmtWon(a.cost)}</span>
        <span className="text-xs text-slate-400">{a.created_at.slice(0, 10)}</span>
        <span className={`ml-auto rounded-full px-2.5 py-0.5 text-xs font-bold ${STATUS_COLOR[a.status]}`}>{a.status}</span>
      </button>
      {open && (
        <div className="grid gap-4 bg-slate-50 px-4 py-4 md:grid-cols-2">
          <div className="space-y-2 text-sm text-slate-700">
            <p>담당자: {a.contact_name || "-"} / {a.contact_phone || "-"}</p>
            <p>릴스: {a.reels_url ? <a className="text-blue-600 underline" href={a.reels_url} target="_blank" rel="noreferrer">{a.reels_url}</a> : "-"}</p>
            <p>인스타: <a className="text-blue-600 underline" href={`https://www.instagram.com/${a.influencer_handle}`} target="_blank" rel="noreferrer">@{a.influencer_handle}</a></p>
            <div>
              <p className="mb-1 font-semibold">증빙 파일</p>
              {SUPPORT_FILE_KINDS.map((k) => (
                <div key={k.key} className="mb-1">
                  <span className="text-xs font-bold text-slate-500">{k.label}</span>
                  {(a.files ?? []).filter((f) => f.kind === k.key).map((f) => (
                    <a key={f.path} className="block truncate text-blue-600 underline" target="_blank" rel="noreferrer"
                      href={`/api/admin/marketing-support/file?path=${encodeURIComponent(f.path)}`}>{f.name} ({fmtSize(f.size)})</a>
                  ))}
                </div>
              ))}
            </div>
          </div>
          <div className="space-y-2">
            <label className="block text-sm font-semibold">상태
              <select className={INPUT} value={status} onChange={(e) => setStatus(e.target.value as SupportStatus)}>
                {SUPPORT_STATUSES.map((s) => <option key={s}>{s}</option>)}
              </select></label>
            <label className="block text-sm font-semibold">지급 반영 월 (예: 2027-02)
              <input className={INPUT} value={payMonth} onChange={(e) => setPayMonth(e.target.value)} placeholder="YYYY-MM" /></label>
            <label className="block text-sm font-semibold">지점에 보이는 안내(보완·반려 사유)
              <textarea rows={3} className={INPUT} value={memo} onChange={(e) => setMemo(e.target.value)} /></label>
            <button className={BTN_PRIMARY} onClick={() => onSave(a, { status, admin_memo: memo, pay_month: payMonth })}>저장</button>
          </div>
        </div>
      )}
    </div>
  );
}
