"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { downloadXlsx } from "@/lib/ih/exportXlsx";
import {
  SUPPORT_CHANGED_EVENT, SUPPORT_FILE_KINDS, SUPPORT_STATUSES, fmtSize, fmtWon, isWithinPeriod,
  type SupportApplication, type SupportCampaign, type SupportStatus,
} from "@/lib/branch-support";
import { kstDate } from "@/lib/kst";

type AppRow = SupportApplication & { stores?: { name: string; store_code?: string | null; pass_link_token?: string | null } | null };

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
  const [sample, setSample] = useState(false);          // 샘플 데이터 미리보기(DB 저장 없음)
  const [sampleApps, setSampleApps] = useState<AppRow[]>([]);
  const [filter, setFilter] = useState<SupportStatus | "전체">("전체");
  const [openId, setOpenId] = useState<number | null>(null);
  const [editing, setEditing] = useState<(Partial<SupportCampaign> & typeof EMPTY_CAMPAIGN) | null>(null);
  const [msg, setMsg] = useState<{ text: string; err?: boolean } | null>(null);
  const [needsMigration, setNeedsMigration] = useState(false);
  const [loading, setLoading] = useState(true);
  const [sampleStores, setSampleStores] = useState<{ id: number; name: string; pass_link_token?: string | null }[]>([]);
  const [previewToken, setPreviewToken] = useState<string | null>(null);

  const flash = (text: string, err = false) => { setMsg({ text, err }); setTimeout(() => setMsg(null), 4000); };

  const load = useCallback(async (id?: number | null) => {
    setLoading(true);
    const res = await fetch(`/api/admin/marketing-support${id ? `?campaignId=${id}` : ""}`, { cache: "no-store" });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) { setNeedsMigration(Boolean(d.needsMigration)); flash(d.error ?? "불러오지 못했습니다.", true); setLoading(false); return; }
    setNeedsMigration(false);
    setCampaigns(d.campaigns); setCampaignId(d.campaignId); setApps(d.applications); setPreviewToken(d.previewToken ?? null); setSampleStores(d.sampleStores ?? []);
    setLoading(false);
  }, []);
  useEffect(() => { load(); }, [load]);

  const campaign = campaigns.find((c) => c.id === campaignId) ?? null;
  const list = sample ? sampleApps : apps;
  const orderNo = useMemo(() => {
    const m = new Map<number, number>();
    [...list].sort((a, b) => a.created_at.localeCompare(b.created_at)).forEach((a, i) => m.set(a.id, i + 1));
    return m;
  }, [list]);
  const shown = filter === "전체" ? list : list.filter((a) => a.status === filter);
  const counts = useMemo(() => {
    const m: Record<string, number> = {};
    for (const a of list) m[a.status] = (m[a.status] ?? 0) + 1;
    return m;
  }, [list]);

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
    if (sample) {
      setSampleApps((l) => l.map((x) => (x.id === a.id ? { ...x, ...patch } : x)));
      flash("샘플 데이터입니다. 화면에서만 바뀌고 저장되지 않습니다.");
      return;
    }
    const res = await fetch(`/api/admin/marketing-support/${a.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(patch) });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) { flash(d.error ?? "저장 실패", true); return; }
    setApps((list) => list.map((x) => (x.id === a.id ? d.application : x)));
    window.dispatchEvent(new Event(SUPPORT_CHANGED_EVENT)); // 사이드바 빨간 점 갱신
    flash("저장했습니다.");
  };

  // 신청 목록을 엑셀(.xlsx) 표로 저장 — 지급 명세서 정리용. 지금 화면의 필터(전체/상태)와 상관없이 회차 전체를 담는다.
  const downloadExcel = () => {
    downloadXlsx(`지점마케팅지원_${campaign?.title ?? ""}.xlsx`, "신청 목록", list.map((a) => ({
      번호: orderNo.get(a.id) ?? 0, 지점: a.stores?.name ?? "", "인스타 계정": "@" + a.influencer_handle, 팔로워: a.followers, 촬영비: a.cost,
      지원금: campaign?.support_amount ?? 0, "릴스 URL": a.reels_url ?? "", 담당자: a.contact_name ?? "", 연락처: a.contact_phone ?? "",
      상태: a.status, "지급 반영 월": a.pay_month ?? "", 메모: a.admin_memo ?? "", 신청일: kstDate(a.created_at),
    })));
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
          <select className="w-auto min-w-[22rem] max-w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-sm" value={campaignId ?? ""} onChange={(e) => load(Number(e.target.value))}>
            {campaigns.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
          </select>
          {campaign && (
            <>
              <span className="text-sm text-slate-500">{campaign.start_date} ~ {campaign.end_date} · 지점당 {fmtWon(campaign.support_amount)}</span>
              <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${campaign.is_active && isWithinPeriod(campaign) ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>
                {!campaign.is_active ? "비노출" : isWithinPeriod(campaign) ? "지점 화면 노출 중" : "기간 외(비노출)"}
              </span>
            </>
          )}
          {/* 버튼은 오른쪽 끝으로 붙여서 정렬 */}
          <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
            {campaign && (
              <button className={BTN} onClick={() => setEditing({ ...EMPTY_CAMPAIGN, ...campaign, intro_text: campaign.intro_text ?? "", contact_text: campaign.contact_text ?? "" })}>설정 수정</button>
            )}
            <button className={BTN} onClick={() => setEditing({ ...EMPTY_CAMPAIGN })}>새 회차 만들기</button>
            {previewToken && (
              <a className={BTN} href={`/b/${previewToken}?preview=1`} target="_blank" rel="noreferrer">지점 신청 화면 보기</a>
            )}
          </div>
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
              <input inputMode="numeric" className={INPUT} value={editing.support_amount.toLocaleString("ko-KR")} onChange={(e) => setEditing({ ...editing, support_amount: Number(e.target.value.replace(/[^0-9]/g, "")) || 0 })} /></label>
            <label className="text-sm font-semibold">촬영비 최소(원)
              <input inputMode="numeric" className={INPUT} value={editing.min_cost.toLocaleString("ko-KR")} onChange={(e) => setEditing({ ...editing, min_cost: Number(e.target.value.replace(/[^0-9]/g, "")) || 0 })} /></label>
            <label className="text-sm font-semibold">최소 팔로워
              <input inputMode="numeric" className={INPUT} value={editing.min_followers.toLocaleString("ko-KR")} onChange={(e) => setEditing({ ...editing, min_followers: Number(e.target.value.replace(/[^0-9]/g, "")) || 0 })} /></label>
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
          <button className={`${BTN} ${filter === "전체" ? "!bg-slate-900 !text-white" : ""}`} onClick={() => setFilter("전체")}>전체 {list.length}</button>
          {SUPPORT_STATUSES.map((s) => (
            <button key={s} className={`${BTN} ${filter === s ? "!bg-slate-900 !text-white" : ""}`} onClick={() => setFilter(s)}>{s} {counts[s] ?? 0}</button>
          ))}
          <span className="ml-auto text-sm text-slate-500">승인·지급 예정액 {fmtWon(((counts["승인"] ?? 0) + (counts["지급완료"] ?? 0)) * campaign.support_amount)}</span>
          <button className={`${BTN} ${sample ? "!border-amber-400 !bg-amber-50 !text-amber-800" : ""}`}
            onClick={() => { setSample((v) => !v); setSampleApps(makeSamples(campaign.id, sampleStores)); setFilter("전체"); setOpenId(null); }}>
            {sample ? "샘플 보기 끄기" : "샘플 데이터로 보기"}
          </button>
          <a className={`${BTN} ${sample || !apps.length ? "pointer-events-none opacity-50" : ""}`} href={`/api/admin/marketing-support/zip?campaignId=${campaignId}`}>증빙 전체 저장(ZIP)</a>
          <button className={BTN} onClick={downloadExcel} disabled={!list.length}>엑셀로 저장</button>
        </section>
      )}

      {/* 신청 목록 */}
      <section className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        {loading ? <p className="p-6 text-sm text-slate-500">불러오는 중...</p> : shown.length === 0 ? (
          <p className="p-6 text-sm text-slate-500">신청 내역이 없습니다.</p>
        ) : shown.map((a) => (
          <AppItem key={a.id} no={orderNo.get(a.id) ?? 0} a={a} sample={sample} open={openId === a.id} onToggle={() => setOpenId(openId === a.id ? null : a.id)} onSave={saveApp} />
        ))}
      </section>

      {sample && <p className="text-xs font-semibold text-amber-700">샘플 데이터를 보는 중입니다. 실제 신청 내역이 아니며 변경해도 저장되지 않습니다.</p>}
    </div>
  );
}

function AppItem({ no, a, sample, open, onToggle, onSave }: {
  no: number; a: AppRow; sample: boolean; open: boolean; onToggle: () => void;
  onSave: (a: AppRow, patch: { status?: SupportStatus; admin_memo?: string; pay_month?: string }) => void;
}) {
  const [status, setStatus] = useState<SupportStatus>(a.status);
  const [memo, setMemo] = useState(a.admin_memo ?? "");
  const [payMonth, setPayMonth] = useState(a.pay_month ?? "");
  return (
    <div className="border-b border-slate-100 last:border-0">
      <div
        role="button" tabIndex={0} onClick={onToggle}
        onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onToggle(); } }}
        className="flex cursor-pointer flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 text-left hover:bg-slate-50"
      >
        <span className="w-8 flex-shrink-0 text-sm font-bold text-slate-400">{no}</span>
        {/* 지점명을 누르면 그 지점의 출고패스 화면이 새 창으로 열린다(행 펼치기와 분리) */}
        {a.stores?.pass_link_token ? (
          <a href={sample ? `/b/${a.stores.pass_link_token}?preview=1&sample=${encodeURIComponent(a.status)}` : `/b/${a.stores.pass_link_token}`} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}
            title={sample ? `이 지점의 출고패스를 '${a.status}' 상태로 시뮬레이션합니다(새 창)` : "이 지점의 출고패스 페이지를 새 창으로 엽니다"}
            className="w-40 truncate text-sm font-bold text-blue-700 underline decoration-blue-300 underline-offset-2 hover:text-blue-900">
            {a.stores?.name ?? `지점 ${a.store_id}`}
          </a>
        ) : (
          <span className="w-40 truncate text-sm font-bold text-slate-900">{a.stores?.name ?? `지점 ${a.store_id}`}</span>
        )}
        <span className="text-sm text-slate-600">@{a.influencer_handle} · {a.followers.toLocaleString()}명</span>
        <span className="text-sm text-slate-600">{fmtWon(a.cost)}</span>
        <span className="text-xs text-slate-400">{kstDate(a.created_at)}</span>
        <span className={`ml-auto rounded-full px-2.5 py-0.5 text-xs font-bold ${STATUS_COLOR[a.status]}`}>{a.status}</span>
      </div>
      {open && (
        <div className="grid gap-4 bg-slate-50 px-4 py-4 md:grid-cols-2">
          <div className="self-start overflow-hidden rounded-md border border-slate-200 bg-white text-sm text-slate-700">
            <table className="w-full table-fixed border-collapse">
              <tbody>
                <tr className="border-b border-slate-100">
                  <th scope="row" className="w-24 border-r border-slate-200 bg-slate-50 px-3 py-2 text-left text-xs font-bold text-slate-500">담당자</th>
                  <td className="px-3 py-2 text-left">{a.contact_name || "-"} / {a.contact_phone || "-"}</td>
                </tr>
                <tr className="border-b border-slate-100">
                  <th scope="row" className="border-r border-slate-200 bg-slate-50 px-3 py-2 text-left text-xs font-bold text-slate-500">릴스</th>
                  <td className="break-all px-3 py-2 text-left">{a.reels_url ? <a className="text-blue-600 underline" href={a.reels_url} target="_blank" rel="noreferrer">{a.reels_url}</a> : "-"}</td>
                </tr>
                <tr className="border-b border-slate-100">
                  <th scope="row" className="border-r border-slate-200 bg-slate-50 px-3 py-2 text-left text-xs font-bold text-slate-500">인스타</th>
                  <td className="px-3 py-2 text-left"><a className="text-blue-600 underline" href={`https://www.instagram.com/${a.influencer_handle}`} target="_blank" rel="noreferrer">@{a.influencer_handle}</a></td>
                </tr>
                {SUPPORT_FILE_KINDS.map((k) => (
                  <tr key={k.key} className="border-b border-slate-100 last:border-0">
                    <th scope="row" className="border-r border-slate-200 bg-slate-50 px-3 py-2 text-left align-top text-xs font-bold text-slate-500">{k.short}</th>
                    <td className="px-3 py-2 text-left">
                      {(a.files ?? []).filter((f) => f.kind === k.key).map((f) => (
                        sample
                          ? (
                            <div key={f.path} className="flex items-center gap-3">
                              <span className="min-w-0 flex-1 truncate text-slate-500">{f.name} ({fmtSize(f.size)}) · 샘플</span>
                              <span title="샘플 파일은 저장되지 않습니다" className="flex-shrink-0 cursor-not-allowed rounded border border-slate-200 px-2 py-0.5 text-xs font-semibold text-slate-300">저장</span>
                            </div>
                          )
                          : (
                            <div key={f.path} className="flex items-center gap-3">
                              <a className="min-w-0 flex-1 truncate text-blue-600 underline" target="_blank" rel="noreferrer"
                                href={`/api/admin/marketing-support/file?path=${encodeURIComponent(f.path)}`}>{f.name} ({fmtSize(f.size)})</a>
                              <a className="flex-shrink-0 rounded border border-slate-300 px-2 py-0.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                                href={`/api/admin/marketing-support/file?path=${encodeURIComponent(f.path)}&download=1&name=${encodeURIComponent(`${a.stores?.name ?? "지점"}_${k.short}_${f.name}`)}`}>저장</a>
                            </div>
                          )
                      ))}
                      {!(a.files ?? []).some((f) => f.kind === k.key) && <span className="text-slate-400">-</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {(a.files ?? []).length > 0 && (
              <div className="border-t border-slate-100 bg-slate-50 px-3 py-2 text-right">
                {sample ? (
                  <span title="샘플 파일은 저장되지 않습니다" className="inline-block cursor-not-allowed rounded border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-300">이 지점 증빙 전체 저장(ZIP)</span>
                ) : (
                  <a className="inline-block rounded border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    href={`/api/admin/marketing-support/zip?id=${a.id}`}>이 지점 증빙 전체 저장(ZIP)</a>
                )}
              </div>
            )}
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

// 화면 확인용 가상 신청 데이터 — DB에는 저장하지 않는다.
function makeSamples(campaignId: number, stores: { id: number; name: string; pass_link_token?: string | null }[]): AppRow[] {
  const rows: [string, string, number, number, SupportStatus, string, string][] = [
    ["", "style_minji", 52000, 400000, "접수", "", ""],
    ["", "busan_daily", 18500, 300000, "보완요청", "입금내역에 입금자명이 보이지 않습니다. 다시 첨부해 주세요.", ""],
    ["", "daegu_look", 31000, 350000, "승인", "", "2027-02"],
    ["", "suwon.fit", 12400, 300000, "지급완료", "", "2027-02"],
    ["", "songdo_ootd", 9800, 300000, "반려", "팔로워 1만명 미만입니다.", ""],
  ];
  return rows.map(([store, handle, followers, cost, status, memo, pay], i) => ({
    id: -(i + 1), campaign_id: campaignId, store_id: stores[i]?.id ?? -(i + 1),
    influencer_handle: handle, followers, cost, reels_url: `https://www.instagram.com/reel/sample${i + 1}/`,
    contact_name: "홍길동", contact_phone: "010-1234-567" + i,
    files: SUPPORT_FILE_KINDS.map((k, n) => ({ kind: k.key, path: `sample/${i}/${n}`, name: `${k.label}_${i + 1}.jpg`, size: 350000 + n * 120000 })),
    status, admin_memo: memo || null, pay_month: pay || null,
    created_at: `2026-12-${String(22 + i).padStart(2, "0")}T09:00:00Z`, updated_at: "",
    stores: { name: stores[i]?.name || store || `샘플 지점 ${i + 1}`, pass_link_token: stores[i]?.pass_link_token ?? null },
  })) as AppRow[];
}
