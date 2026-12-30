"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { downloadXlsx } from "@/lib/ih/exportXlsx";
import {
  SUPPORT_CHANGED_EVENT, SUPPORT_FILE_KINDS, SUPPORT_STATUSES, fmtSize, fmtWon, isWithinPeriod,
  type SupportApplication, type SupportCampaign, type SupportStatus,
} from "@/lib/branch-support";
import { kstDate } from "@/lib/kst";

type AppRow = SupportApplication & { stores?: { name: string; store_code?: string | null; pass_link_token?: string | null } | null };

const BTN = "inline-flex min-h-11 items-center justify-center whitespace-nowrap rounded-lg border border-gray-300 bg-white px-3 text-[13px] font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50 md:min-h-[34px]";
const BTN_PRIMARY = "inline-flex min-h-11 items-center justify-center whitespace-nowrap rounded-lg border border-blue-600 bg-blue-600 px-3 text-[13px] font-semibold text-white hover:bg-blue-700 disabled:opacity-50 md:min-h-[34px]";
const INPUT = "w-full rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-[13px]";
const TAB = "min-h-11 whitespace-nowrap rounded-lg px-3 text-[13px] font-semibold md:min-h-7";
const num = (n: number) => n.toLocaleString("ko-KR");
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
  const selected = shown.find((a) => a.id === openId) ?? shown[0] ?? null;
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
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="mr-auto text-xl font-bold text-slate-900">지점 마케팅 지원</h1>
        {previewToken && <a className={BTN} href={`/b/${previewToken}?preview=1`} target="_blank" rel="noreferrer">지점 신청 화면 보기</a>}
        {campaign && (
          <button className={BTN} onClick={() => setEditing({ ...EMPTY_CAMPAIGN, ...campaign, intro_text: campaign.intro_text ?? "", contact_text: campaign.contact_text ?? "" })}>설정 수정</button>
        )}
        <button className={BTN_PRIMARY} onClick={() => setEditing({ ...EMPTY_CAMPAIGN })}>새 회차 만들기</button>
      </div>

      {msg && <div role="status" className={`rounded-lg px-3 py-2 text-sm font-semibold ${msg.err ? "bg-red-50 text-red-600" : "bg-emerald-50 text-emerald-700"}`}>{msg.text}</div>}

      {/* 회차 선택·설정 */}
      <section className="rounded-xl border border-gray-200 bg-white px-3 py-2">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <select aria-label="회차 선택" className="min-h-11 w-full max-w-full rounded-lg border border-gray-200 bg-white px-2.5 text-[13px] font-semibold md:min-h-[34px] md:w-auto md:min-w-[18rem]" value={campaignId ?? ""} onChange={(e) => load(Number(e.target.value))}>
            {campaigns.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
          </select>
          {campaign && (
            <>
              <span className="text-[13px] text-slate-500">{campaign.start_date} ~ {campaign.end_date}</span>
              <span className="text-[13px] text-slate-500">지점당 <b className="text-slate-800">{num(campaign.support_amount)}</b></span>
              <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${campaign.is_active && isWithinPeriod(campaign) ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>
                {!campaign.is_active ? "비노출" : isWithinPeriod(campaign) ? "지점 화면 노출 중" : "기간 외(비노출)"}
              </span>
              <span className="text-[13px] text-slate-500 md:ml-auto">승인·지급 예정액 <b className="text-[15px] text-slate-900">{num(((counts["승인"] ?? 0) + (counts["지급완료"] ?? 0)) * campaign.support_amount)}</b></span>
            </>
          )}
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

      {/* 상태 필터 + 내려받기 */}
      {campaign && (
        <section className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap gap-1 rounded-xl border border-gray-200 bg-white p-1">
            {(["전체", ...SUPPORT_STATUSES] as const).map((s) => (
              <button key={s} type="button" aria-pressed={filter === s} onClick={() => setFilter(s)}
                className={`${TAB} ${filter === s ? "bg-blue-50 text-blue-600" : "text-slate-600 hover:bg-gray-50"}`}>
                {s} {s === "전체" ? list.length : counts[s] ?? 0}
              </button>
            ))}
          </div>
          <div className="ml-auto flex flex-wrap gap-2">
            <button className={`${BTN} ${sample ? "!border-amber-400 !bg-amber-50 !text-amber-800" : ""}`}
              onClick={() => { setSample((v) => !v); setSampleApps(makeSamples(campaign.id, sampleStores)); setFilter("전체"); setOpenId(null); }}>
              {sample ? "샘플 보기 끄기" : "샘플 데이터로 보기"}
            </button>
            <a className={`${BTN} ${sample || !apps.length ? "pointer-events-none opacity-50" : ""}`} href={`/api/admin/marketing-support/zip?campaignId=${campaignId}`}>증빙 전체 ZIP</a>
            <button className={BTN} onClick={downloadExcel} disabled={!list.length}>엑셀 다운로드</button>
          </div>
        </section>
      )}

      {/* 신청 목록 + 선택한 신청 상세 */}
      <div className="flex flex-col gap-3 xl:flex-row xl:items-start">
        <section className="min-w-0 flex-1 overflow-x-auto rounded-xl border border-gray-200 bg-white">
          <table className="w-full whitespace-nowrap">
            <thead className="border-b border-gray-200 bg-slate-50">
              <tr className="text-[12px] font-bold text-slate-500 [&>th]:px-3 [&>th]:py-2.5 [&>th]:!text-center">
                {["번호", "지점", "인스타 계정", "팔로워", "촬영비", "신청일", "지급월", "상태"].map((h) => <th key={h} scope="col">{h}</th>)}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loading || shown.length === 0 ? (
                <tr><td colSpan={8} className="py-10 !text-center text-[13px] text-slate-500">{loading ? "불러오는 중..." : "신청 내역이 없습니다."}</td></tr>
              ) : shown.map((a) => (
                <tr key={a.id} tabIndex={0} aria-selected={selected?.id === a.id} onClick={() => setOpenId(a.id)}
                  onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); setOpenId(a.id); } }}
                  className={`cursor-pointer text-[13px] text-slate-700 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-blue-600 [&>td]:px-3 [&>td]:py-2.5 [&>td]:!text-center ${selected?.id === a.id ? "bg-blue-50" : "hover:bg-slate-50"}`}>
                  <td className="text-slate-400">{orderNo.get(a.id) ?? 0}</td>
                  <td><StoreLink a={a} sample={sample} /></td>
                  <td>@{a.influencer_handle}</td>
                  <td className="tabular-nums">{num(a.followers)}</td>
                  <td className="tabular-nums">{num(a.cost)}</td>
                  <td className="text-slate-500">{kstDate(a.created_at)}</td>
                  <td className="text-slate-500">{a.pay_month || "-"}</td>
                  <td><span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${STATUS_COLOR[a.status]}`}>{a.status}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
        {selected && !loading && <AppDetail key={selected.id} a={selected} sample={sample} onSave={saveApp} />}
      </div>

      {sample && <p className="text-xs font-semibold text-amber-700">샘플 데이터를 보는 중입니다. 실제 신청 내역이 아니며 변경해도 저장되지 않습니다.</p>}
    </div>
  );
}

// 지점명을 누르면 그 지점의 출고패스 화면이 새 창으로 열린다(행 선택과 분리)
function StoreLink({ a, sample }: { a: AppRow; sample: boolean }) {
  const name = a.stores?.name ?? `지점 ${a.store_id}`;
  const token = a.stores?.pass_link_token;
  if (!token) return <span className="font-semibold text-slate-900">{name}</span>;
  return (
    <a href={sample ? `/b/${token}?preview=1&sample=${encodeURIComponent(a.status)}` : `/b/${token}`} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}
      title={sample ? `이 지점의 출고패스를 '${a.status}' 상태로 시뮬레이션합니다(새 창)` : "이 지점의 출고패스 페이지를 새 창으로 엽니다"}
      className="font-semibold text-blue-600 hover:underline">
      {name}
    </a>
  );
}

function AppDetail({ a, sample, onSave }: {
  a: AppRow; sample: boolean;
  onSave: (a: AppRow, patch: { status?: SupportStatus; admin_memo?: string; pay_month?: string }) => void;
}) {
  const [status, setStatus] = useState<SupportStatus>(a.status);
  const [memo, setMemo] = useState(a.admin_memo ?? "");
  const [payMonth, setPayMonth] = useState(a.pay_month ?? "");
  const files = a.files ?? [];
  const smallBtn = "flex-shrink-0 rounded-lg border border-gray-200 bg-white px-2.5 py-1 text-xs font-semibold";
  return (
    <aside aria-label="신청 상세" className="w-full space-y-4 rounded-xl border border-gray-200 bg-white p-4 xl:w-[340px] xl:flex-shrink-0">
      <div className="flex items-center justify-between gap-2 border-b border-gray-100 pb-3">
        <h2 className="min-w-0 truncate text-[15px] font-bold text-slate-900">{a.stores?.name ?? `지점 ${a.store_id}`}</h2>
        <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${STATUS_COLOR[a.status]}`}>{a.status}</span>
      </div>

      <dl className="grid grid-cols-[4rem_1fr] gap-y-1.5 text-[13px]">
        <dt className="text-slate-500">담당자</dt><dd className="text-right text-slate-800">{a.contact_name || "-"}</dd>
        <dt className="text-slate-500">연락처</dt><dd className="text-right text-slate-800">{a.contact_phone || "-"}</dd>
        <dt className="text-slate-500">릴스</dt>
        <dd className="min-w-0 break-all text-right">{a.reels_url ? <a className="text-blue-600 hover:underline" href={a.reels_url} target="_blank" rel="noreferrer">{a.reels_url}</a> : "-"}</dd>
        <dt className="text-slate-500">인스타</dt>
        <dd className="text-right"><a className="text-blue-600 hover:underline" href={`https://www.instagram.com/${a.influencer_handle}`} target="_blank" rel="noreferrer">@{a.influencer_handle}</a></dd>
      </dl>

      <div className="border-t border-gray-100 pt-3">
        <div className="mb-2 flex items-center justify-between gap-2">
          <h3 className="text-[13px] font-bold text-slate-800">첨부 증빙 ({files.length})</h3>
          {files.length > 0 && (sample
            ? <span title="샘플 파일은 저장되지 않습니다" className="cursor-not-allowed text-xs font-semibold text-slate-300">증빙 ZIP 저장</span>
            : <a className="text-xs font-semibold text-blue-600 hover:underline" href={`/api/admin/marketing-support/zip?id=${a.id}`}>증빙 ZIP 저장</a>)}
        </div>
        <ul className="space-y-1.5">
          {SUPPORT_FILE_KINDS.map((k) => {
            const kindFiles = files.filter((f) => f.kind === k.key);
            return (
              <li key={k.key} className="rounded-lg border border-gray-100 bg-slate-50 px-2.5 py-1.5">
                <p className="text-[11px] font-bold text-slate-500">{k.short}</p>
                {kindFiles.length === 0 && <p className="text-[12px] text-slate-400">-</p>}
                {kindFiles.map((f) => sample ? (
                  <div key={f.path} className="flex items-center gap-2 text-[12px]">
                    <span className="min-w-0 flex-1 truncate text-slate-500">{f.name} ({fmtSize(f.size)}) · 샘플</span>
                    <span title="샘플 파일은 저장되지 않습니다" className={`${smallBtn} cursor-not-allowed text-slate-300`}>저장</span>
                  </div>
                ) : (
                  <div key={f.path} className="flex items-center gap-2 text-[12px]">
                    <a className="min-w-0 flex-1 truncate text-slate-700 hover:underline" target="_blank" rel="noreferrer"
                      href={`/api/admin/marketing-support/file?path=${encodeURIComponent(f.path)}`}>{f.name} ({fmtSize(f.size)})</a>
                    <a className={`${smallBtn} text-slate-700 hover:bg-gray-50`}
                      href={`/api/admin/marketing-support/file?path=${encodeURIComponent(f.path)}&download=1&name=${encodeURIComponent(`${a.stores?.name ?? "지점"}_${k.short}_${f.name}`)}`}>저장</a>
                  </div>
                ))}
              </li>
            );
          })}
        </ul>
      </div>

      <div className="space-y-2 border-t border-gray-100 pt-3">
        <label className="block text-[13px] font-semibold">상태
          <select className={INPUT} value={status} onChange={(e) => setStatus(e.target.value as SupportStatus)}>
            {SUPPORT_STATUSES.map((s) => <option key={s}>{s}</option>)}
          </select></label>
        <label className="block text-[13px] font-semibold">지급 반영 월 (예: 2027-02)
          <input className={INPUT} value={payMonth} onChange={(e) => setPayMonth(e.target.value)} placeholder="YYYY-MM" /></label>
        <label className="block text-[13px] font-semibold">지점에 보이는 안내(보완·반려 사유)
          <textarea rows={3} className={INPUT} value={memo} onChange={(e) => setMemo(e.target.value)} /></label>
        <button className={`${BTN_PRIMARY} w-full`} onClick={() => onSave(a, { status, admin_memo: memo, pay_month: payMonth })}>저장</button>
      </div>
    </aside>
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
