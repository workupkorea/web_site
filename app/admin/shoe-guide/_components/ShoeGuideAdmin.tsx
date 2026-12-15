"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { DEFAULT_LOGO_SRC, GUIDE_CSS, GuidePages, pageCount } from "@/components/shoe-guide/GuidePages";
import {
  BLEED, PAGE, blankItem, chipLine1, countGuide, formatPrice, groupOf, insertByPrice, layoutProducts, sortedTiers, tierOf,
  type GlossarySection, type GuideConfig, type HeightGroup, type ShoeItem, type SpecBox, type Tier,
} from "@/lib/shoe-guide";

const FONT_CSS = "https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css";
const MM = 3.7795; // 1mm = 3.7795px
const TABS = [
  { id: "items", label: "제품" },
  { id: "layout", label: "구성·문구" },
  { id: "glossary", label: "용어·스펙" },
  { id: "history", label: "수정 내역" },
] as const;
type TabId = (typeof TABS)[number]["id"];

const field = "w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-sm focus:border-slate-900 focus:outline-none";
const btn = "shrink-0 whitespace-nowrap rounded border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40";
const btnDark = "rounded bg-slate-900 px-4 py-1.5 text-sm font-semibold text-white hover:bg-slate-700 disabled:opacity-40";

const readJson = async (res: Response) => {
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.error ?? `요청에 실패했습니다. (${res.status})`);
  return data;
};

// 인쇄 창: 같은 렌더러로 A3 페이지를 그려 새 창에서 인쇄(= PDF로 저장)한다.
function openPrint(config: GuideConfig, logoSrc: string): string | null {
  const w = window.open("", "_blank");
  if (!w) return "팝업이 차단되었습니다. 팝업을 허용한 뒤 다시 눌러 주세요.";
  const body = renderToStaticMarkup(<GuidePages config={config} logoSrc={new URL(logoSrc, location.origin).href} />);
  w.document.write(`<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>WORKUP 안전화 가이드</title>
<link rel="stylesheet" href="${FONT_CSS}"><style>@page{size:${PAGE.w + 2 * BLEED}mm ${PAGE.h + 2 * BLEED}mm;margin:0}html,body{margin:0;background:#888}${GUIDE_CSS}
@media screen{.sg-root{display:flex;flex-direction:column;gap:8mm;align-items:center;padding:8mm 0}}@media print{html,body{background:none}.sg-root{display:block}}</style></head><body>${body}</body></html>`);
  w.document.close();
  const go = async () => {
    try { await w.document.fonts.ready; } catch { /* 폰트 로딩 실패해도 인쇄는 진행 */ }
    const imgs = Array.from(w.document.images);
    await Promise.all(imgs.map((i) => (i.complete ? null : new Promise((r) => { i.onload = i.onerror = () => r(null); }))));
    w.focus();
    w.print();
  };
  w.addEventListener("load", go);
  if (w.document.readyState === "complete") go();
  return null;
}

export default function ShoeGuideAdmin({ embedded = false, logoSrc = DEFAULT_LOGO_SRC }: { embedded?: boolean; logoSrc?: string }) {
  const [config, setConfig] = useState<GuideConfig | null>(null);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [tab, setTab] = useState<TabId>("items");

  const load = useCallback(async () => {
    try {
      const data = await readJson(await fetch("/api/admin/shoe-guide", { cache: "no-store" }));
      setConfig(data.config);
      setUpdatedAt(data.updatedAt);
      setDirty(!data.saved); // 한 번도 저장하지 않았으면 초기 데이터를 저장해야 한다
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "불러오지 못했습니다.");
    }
  }, []);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    if (document.getElementById("sg-font")) return;
    const l = document.createElement("link");
    l.id = "sg-font"; l.rel = "stylesheet"; l.href = FONT_CSS;
    document.head.appendChild(l);
  }, []);
  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);

  const update = useCallback((fn: (c: GuideConfig) => GuideConfig) => {
    setConfig((c) => (c ? fn(c) : c));
    setDirty(true);
    setMessage("");
  }, []);

  async function save(fn?: (c: GuideConfig) => GuideConfig): Promise<boolean> {
    if (!config) return false;
    const next = fn ? fn(config) : config;
    setSaving(true); setError(""); setMessage("");
    try {
      const data = await readJson(await fetch("/api/admin/shoe-guide", {
        method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ config: next, updatedAt, trackChanges: reqId !== "" }),
      }));
      setConfig(data.config); setUpdatedAt(data.updatedAt); setDirty(false); setMessage("저장했습니다.");
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : "저장하지 못했습니다.");
      return false;
    } finally { setSaving(false); }
  }

  // ───── 이름 붙여 저장하는 버전(공용 저장본과 별개) ─────
  type VersionMeta = { id: string; name: string; savedAt: string; savedBy: string; itemCount: number };
  const [tableOpen, setTableOpen] = useState(false);
  const [vOpen, setVOpen] = useState(false);
  const [versions, setVersions] = useState<VersionMeta[]>([]);
  const [vBusy, setVBusy] = useState(false);
  const refreshVersions = useCallback(async () => {
    setVBusy(true);
    try { setVersions((await readJson(await fetch("/api/admin/shoe-guide/versions"))).versions ?? []); }
    catch (e) { setError(e instanceof Error ? e.message : "버전 목록을 불러오지 못했습니다."); }
    finally { setVBusy(false); }
  }, []);
  async function saveAs() {
    if (!config) return;
    const name = (prompt("저장할 버전 이름을 입력해 주세요. 같은 이름이면 그 버전을 덮어씁니다.", "") ?? "").trim();
    if (!name) return;
    if (versions.some((v) => v.name === name) && !confirm(`"${name}" 버전이 이미 있습니다. 덮어쓸까요?`)) return;
    setVBusy(true); setError(""); setMessage("");
    try {
      await readJson(await fetch("/api/admin/shoe-guide/versions", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name, config }) }));
      setMessage(`"${name}" 버전으로 저장했습니다.`);
      await refreshVersions();
    } catch (e) { setError(e instanceof Error ? e.message : "저장하지 못했습니다."); }
    finally { setVBusy(false); }
  }
  async function loadVersion(v: VersionMeta) {
    if (dirty && !confirm("저장하지 않은 수정이 있습니다. 버리고 이 버전을 불러올까요?")) return;
    setVBusy(true); setError("");
    try {
      const data = await readJson(await fetch(`/api/admin/shoe-guide/versions?id=${encodeURIComponent(v.id)}`));
      setConfig(data.config); setDirty(true); setVOpen(false);
      setMessage(`"${v.name}" 버전을 불러왔습니다. 공용 가이드로 쓰려면 가이드 저장을 눌러 주세요.`);
    } catch (e) { setError(e instanceof Error ? e.message : "불러오지 못했습니다."); }
    finally { setVBusy(false); }
  }
  async function deleteVersion(v: VersionMeta) {
    if (!confirm(`"${v.name}" 버전을 삭제할까요? 되돌릴 수 없습니다.`)) return;
    setVBusy(true);
    try { await readJson(await fetch(`/api/admin/shoe-guide/versions?id=${encodeURIComponent(v.id)}`, { method: "DELETE" })); await refreshVersions(); }
    catch (e) { setError(e instanceof Error ? e.message : "삭제하지 못했습니다."); }
    finally { setVBusy(false); }
  }

  // ───── 수정 요청 링크 · 수정 내역 ─────
  type HistoryEntry = { id: string; savedAt: string; savedBy: string; lines: string[] };
  type EditRequest = { id: string; createdAt: string; createdBy: string; memo: string };
  const [log, setLog] = useState<{ history: HistoryEntry[]; requests: EditRequest[]; me?: string } | null>(null);
  const [reqLink, setReqLink] = useState("");
  const [reqId] = useState(() => (typeof window === "undefined" ? "" : new URLSearchParams(window.location.search).get("req") ?? ""));
  useEffect(() => {
    let alive = true;
    fetch("/api/admin/shoe-guide/log").then(readJson)
      .then((d) => { if (alive) setLog(d); })
      .catch((e) => { if (alive) setError(e instanceof Error ? e.message : "수정 내역을 불러오지 못했습니다."); });
    return () => { alive = false; };
  }, [tab]);
  async function makeRequestLink() {
    const memo = prompt("수정을 요청할 내용을 적어 주세요. 링크를 여는 사람에게 안내로 보입니다. (비워도 됩니다)", "");
    if (memo === null) return;
    try {
      const data = await readJson(await fetch("/api/admin/shoe-guide/log", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ memo }) }));
      const url = `${window.location.origin}/flyer-studio?guideReq=${encodeURIComponent(data.request.id)}`;
      setReqLink(url);
      try { await navigator.clipboard.writeText(url); setMessage("수정 요청 링크를 복사했습니다."); } catch { setMessage("수정 요청 링크를 만들었습니다. 아래 링크를 복사해 보내 주세요."); }
    } catch (e) { setError(e instanceof Error ? e.message : "링크를 만들지 못했습니다."); }
  }
  // 쪽지 확인(승인)은 수정 요청 링크를 보낸 사람만. 링크로 들어온 화면이거나 보낸 사람이 아니면 잠근다(요청이 아직 없으면 누구나).
  const memoLock = !!reqId || !!(log && log.requests.length > 0 && !log.requests.some((r) => r.createdBy === log.me));
  const fmt = (iso: string) => new Date(iso).toLocaleString("ko-KR");
  const historyList = (list: HistoryEntry[]) => list.length ? list.map((h) => (
    <div key={h.id} className="rounded border p-3">
      <p className="text-xs text-slate-500">{fmt(h.savedAt)} · {h.savedBy}</p>
      <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm text-slate-800">{h.lines.map((l, i) => <li key={i}>{l}</li>)}</ul>
    </div>
  )) : <p className="text-sm text-slate-500">아직 수정 내역이 없습니다.</p>;

  // 스튜디오 상단의 "인쇄 / PDF"·"작업 저장"·"서버 저장" 버튼이 이 화면의 인쇄·저장으로 연결된다(편집기 오버레이가 메시지를 보낸다).
  const latest = useRef({ config, logoSrc, save });
  useEffect(() => { latest.current = { config, logoSrc, save }; });
  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      if (e.origin !== location.origin) return;
      const cur = latest.current;
      if (e.data?.type === "sg-print" && cur.config) { const m = openPrint(cur.config, cur.logoSrc); if (m) setError(m); }
      if (e.data?.type === "sg-save") void cur.save();
    };
    window.addEventListener("message", onMsg);
    return () => window.removeEventListener("message", onMsg);
  }, []);

  if (!config) return <div className="p-8 text-sm text-slate-500">{error || "불러오는 중…"}</div>;
  const counts = countGuide(config);
  const pages = pageCount(config);

  return (
    <div className={`flex flex-col ${embedded ? "h-dvh" : "h-[calc(100dvh-3rem)]"}`}>
      <div className="flex flex-wrap items-center gap-3 border-b border-slate-200 bg-white px-4 py-2.5">
        <h1 className="text-base font-bold text-slate-900">안전화 가이드</h1>
        <span className="text-sm text-slate-500">제품 {counts.total}개 · A3 {pages}페이지{dirty ? " · 저장 안 됨" : ""}</span>
        <div className="ml-auto flex items-center gap-2">
          {message && <span className="text-sm text-emerald-600">{message}</span>}
          {error && <span className="max-w-xs truncate text-sm text-red-600" title={error}>{error}</span>}
          <button className={btn} onClick={() => { if (!dirty || confirm("저장하지 않은 수정을 버리고 저장본을 다시 불러올까요?")) void load(); }}>되돌리기</button>
          <button className={btn} onClick={() => void saveAs()} disabled={vBusy}>다른 이름으로 저장</button>
          <button className={btn} onClick={() => { setVOpen(true); void refreshVersions(); }}>버전 목록</button>
          <button className={btn} onClick={() => setTableOpen(true)}>표로 편집</button>
          <button className={btn} onClick={() => void makeRequestLink()}>수정 요청 링크</button>
          {!embedded && <button className={btn} onClick={() => { const m = openPrint(config, logoSrc); if (m) setError(m); }}>PDF 저장 · 인쇄</button>}
          {!embedded && <button className={btnDark} onClick={() => void save()} disabled={saving || !dirty}>{saving ? "저장 중…" : "저장"}</button>}
          {embedded && saving && <span className="text-sm text-slate-500">저장 중…</span>}
        </div>
      </div>
      {reqLink && (
        <div className="flex items-center gap-2 border-b border-emerald-200 bg-emerald-50 px-4 py-2 text-sm">
          <input readOnly value={reqLink} className={`${field} flex-1`} onFocus={(e) => e.currentTarget.select()} />
          <button className={btn} onClick={async () => { try { await navigator.clipboard.writeText(reqLink); setMessage("링크를 복사했습니다."); } catch { setError("복사하지 못했습니다. 주소창을 눌러 직접 복사해 주세요."); } }}>복사</button>
          <button className={btn} onClick={() => setReqLink("")}>닫기</button>
        </div>
      )}
      {tableOpen && <TableEditor config={config} saving={saving} onClose={() => setTableOpen(false)} onSave={async (items) => { const ok = await save((c) => ({ ...c, items })); if (ok) setTableOpen(false); return ok; }} />}
      {vOpen && (
        <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 p-6" onClick={() => setVOpen(false)}>
          <div className="mt-10 w-full max-w-xl rounded-lg bg-white shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center border-b px-4 py-3">
              <h2 className="text-base font-bold text-slate-900">저장된 버전</h2>
              <span className="ml-2 text-xs text-slate-500">최대 30개 · 이름으로 구분</span>
              <button className={`${btn} ml-auto`} onClick={() => setVOpen(false)}>닫기</button>
            </div>
            <div className="max-h-[60vh] space-y-2 overflow-y-auto p-4">
              {vBusy && !versions.length && <p className="text-sm text-slate-500">불러오는 중…</p>}
              {!vBusy && !versions.length && <p className="text-sm text-slate-500">저장된 버전이 없습니다. "다른 이름으로 저장"으로 만들 수 있습니다.</p>}
              {versions.map((v) => (
                <div key={v.id} className="flex items-center gap-2 rounded border p-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold">{v.name}</p>
                    <p className="text-xs text-slate-500">{new Date(v.savedAt).toLocaleString("ko-KR")} · {v.savedBy} · 제품 {v.itemCount}개</p>
                  </div>
                  <button className={btnDark} onClick={() => void loadVersion(v)} disabled={vBusy}>불러오기</button>
                  <button className={`${btn} text-red-600`} onClick={() => void deleteVersion(v)} disabled={vBusy}>삭제</button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
      <div className="flex min-h-0 flex-1">
        <div className="flex w-[520px] shrink-0 flex-col border-r border-slate-200 bg-slate-50">
          <div className="flex border-b border-slate-200 bg-white">
            {TABS.filter((t) => !(reqId && t.id === "layout")).map((t) => ( // 수정 요청 링크로 들어온 경우 구성·문구는 수정 불가
              <button key={t.id} onClick={() => setTab(t.id)}
                className={`flex-1 px-3 py-2.5 text-sm font-semibold ${tab === t.id ? "border-b-2 border-slate-900 text-slate-900" : "text-slate-500"}`}>{t.label}</button>
            ))}
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-3">
            {tab === "items" && <ItemsTab config={config} update={update} saveWith={save} />}
            {tab === "layout" && !reqId && <LayoutTab config={config} update={update} />}
            {tab === "history" && (
              <div className="space-y-2">
                <p className="text-xs text-slate-500">가이드 저장 때마다 기록됩니다 · 최근 200건</p>
                {log && log.requests.length > 0 && (
                  <details className="rounded border bg-amber-50 p-3 text-sm">
                    <summary className="cursor-pointer font-semibold">보낸 수정 요청 {log.requests.length}건</summary>
                    <ul className="mt-2 space-y-1">{log.requests.map((r) => <li key={r.id}>{fmt(r.createdAt)} · {r.createdBy}{r.memo ? ` — ${r.memo}` : ""}</li>)}</ul>
                  </details>
                )}
                {log ? historyList(log.history) : <p className="text-sm text-slate-500">불러오는 중…</p>}
              </div>
            )}
            {tab === "glossary" && <GlossaryTab config={config} update={update} />}
          </div>
        </div>
        <Preview config={config} logoSrc={logoSrc} memoLock={memoLock} onMemo={(id) => void save((c) => ({ ...c, items: c.items.map((i) => (i.id === id ? { ...i, memo: "" } : i)) }))} />
      </div>
    </div>
  );
}

type TabProps = { config: GuideConfig; update: (fn: (c: GuideConfig) => GuideConfig) => void };

// ───────── 미리보기 ─────────
function Preview({ config, logoSrc, onMemo, memoLock }: { config: GuideConfig; logoSrc: string; onMemo: (id: string) => void; memoLock: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const [fitScale, setFitScale] = useState(0.5);
  const [zoom, setZoom] = useState<number | null>(null); // null = 폭에 맞춤
  const scale = zoom ?? fitScale;
  const [showMemos, setShowMemos] = useState(false); // 수정 내역·메모 쪽지 전체 보기(기본 끔)
  const memoCount = config.items.filter((i) => i.memo).length;
  const zoomBy = (d: number) => setZoom(Math.min(2, Math.max(0.2, Math.round(((zoom ?? fitScale) + d) * 100) / 100)));
  const [overflow, setOverflow] = useState(false);
  const pages = pageCount(config);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const fit = () => setFitScale(Math.max(0.2, Math.min(1, (el.clientWidth - 32) / ((PAGE.w + 2 * BLEED) * MM))));
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // 용어 정의 페이지는 고정 1장이라 내용이 길어지면 잘린다 — 넘침을 알려 준다.
  useEffect(() => {
    const body = box.current?.querySelector<HTMLElement>(".sg-gl .gbody");
    if (body) setOverflow(body.scrollHeight > body.clientHeight + 1);
  }, [config]);
  const h = pages * ((PAGE.h + 2 * BLEED) * MM + 24) * scale;
  return (
    <div ref={box} className="min-w-0 flex-1 overflow-auto bg-slate-300">
      <div className="sticky top-0 z-20 flex justify-end gap-1 p-1.5">
        <button className={`${btn} !px-2.5 !py-1 shadow`} onClick={() => zoomBy(-0.1)} aria-label="축소">축소</button>
        <button className={`${btn} !px-2.5 !py-1 min-w-14 shadow`} onClick={() => setZoom(1)} title="실제 크기(100%)">{Math.round(scale * 100)}%</button>
        <button className={`${btn} !px-2.5 !py-1 shadow`} onClick={() => zoomBy(0.1)} aria-label="확대">확대</button>
        <button className={`${btn} !px-2.5 !py-1 shadow`} onClick={() => setZoom(null)}>맞춤</button>
        <button className={`${btn} !px-2.5 !py-1 shadow ${showMemos ? "!border-amber-400 !bg-amber-100" : ""}`} aria-pressed={showMemos} onClick={() => setShowMemos((v) => !v)}>{showMemos ? "수정 메모 끄기" : "수정 메모 켜기"}{memoCount ? ` (${memoCount})` : ""}</button>
      </div>
      {overflow && <div className="sticky top-0 z-10 bg-amber-100 px-3 py-1.5 text-sm text-amber-900">용어 정의 페이지 내용이 A3 한 장을 넘어 아래가 잘립니다. 문구를 줄여 주세요.</div>}
      <div style={{ height: h, paddingTop: 16, width: (PAGE.w + 2 * BLEED) * MM * scale + 32 }}>
        <div style={{ width: (PAGE.w + 2 * BLEED) * MM, transform: `scale(${scale})`, transformOrigin: "top left", marginLeft: 16 }}>
          <style>{GUIDE_CSS}{`.sg-preview .sg-root{display:flex;flex-direction:column;gap:24px}.sg-preview .sg-guide{display:block}.sg-preview .sg-page{box-shadow:0 2px 12px rgba(0,0,0,.25)}`}</style>
          <div className="sg-preview"><GuidePages config={config} logoSrc={logoSrc} onMemo={showMemos ? onMemo : undefined} memoLock={memoLock} /></div>
        </div>
      </div>
    </div>
  );
}

// ───────── 제품 탭 ─────────
function ItemsTab({ config, update, saveWith }: TabProps & { saveWith: (fn: (c: GuideConfig) => GuideConfig) => Promise<boolean> }) {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [tierSel, setTierSel] = useState("all");
  const [drag, setDrag] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const brands = useMemo(() => Array.from(new Set(config.items.map((i) => i.brand).filter(Boolean))), [config.items]);
  const list = config.items.filter((i) => !q || `${i.brand} ${i.model}`.toLowerCase().includes(q.toLowerCase()));

  const add = () => { const n = blankItem(); update((c) => ({ ...c, items: insertByPrice(c, c.items, n) })); setOpen(n.id); setQ(""); };
  const dup = (it: ShoeItem) => { const n = { ...it, id: blankItem().id, model: `${it.model} (복사)` }; update((c) => ({ ...c, items: insertByPrice(c, c.items, n) })); setOpen(n.id); };
  const del = (it: ShoeItem) => { if (confirm(`${it.brand} ${it.model} 칩을 삭제할까요?`)) update((c) => ({ ...c, items: c.items.filter((i) => i.id !== it.id) })); };

  // 드래그로 이동: 같은 가격대·구간 안에서만, 놓은 칩의 자리로 끼워 넣는다
  const dropOn = (from: string, to: string) => update((c) => {
    const a = c.items.find((x) => x.id === from), b = c.items.find((x) => x.id === to);
    if (!a || !b || a.id === b.id) return c;
    if (tierOf(c, a.price).key !== tierOf(c, b.price).key || groupOf(c, a.inch).key !== groupOf(c, b.inch).key) return c;
    const rest = c.items.filter((x) => x.id !== from);
    const at = rest.findIndex((x) => x.id === to);
    const fromIdx = c.items.findIndex((x) => x.id === from), toIdx = c.items.findIndex((x) => x.id === to);
    return { ...c, items: [...rest.slice(0, fromIdx < toIdx ? at + 1 : at), a, ...rest.slice(fromIdx < toIdx ? at + 1 : at)] };
  });
  // 가격대(VALUE·STANDARD·PREMIUM) > 높이 구간(단화·중단화·장화) 순으로 묶고, 각 묶음은 인쇄 순서와 동일(위로·아래로 버튼으로 변경)
  const tiers = sortedTiers(config);
  const tierCount = (key: string) => config.items.filter((i) => tierOf(config, i.price).key === key).length;
  const sections = tiers
    .filter((t) => tierSel === "all" || tierSel === t.key)
    .map((t) => ({
      key: t.key,
      head: t.name,
      sub: `${t.range} · ${list.filter((i) => tierOf(config, i.price).key === t.key).length}개`,
      groups: config.groups
        .map((g) => ({
          label: g.label,
          items: list.filter((i) => tierOf(config, i.price).key === t.key && groupOf(config, i.inch).key === g.key),
        }))
        .filter((g) => g.items.length),
    }))
    .filter((sec) => sec.groups.length);
  const renderRow = (it: ShoeItem) => {
    const t = tierOf(config, it.price), g = groupOf(config, it.inch);
    const isOpen = open === it.id;
    return (
      <div key={it.id} className={`rounded border bg-white ${it.hidden ? "opacity-50" : ""} ${over === it.id && drag !== it.id ? "ring-2 ring-slate-900" : ""}`}
        draggable={!q && !isOpen}
        onDragStart={(e) => { setDrag(it.id); e.dataTransfer.effectAllowed = "move"; }}
        onDragOver={(e) => { if (drag) { e.preventDefault(); setOver(it.id); } }}
        onDragLeave={() => setOver((o) => (o === it.id ? null : o))}
        onDrop={(e) => { e.preventDefault(); if (drag) dropOn(drag, it.id); setDrag(null); setOver(null); }}
        onDragEnd={() => { setDrag(null); setOver(null); }}>
        <button className="flex w-full items-center gap-3 p-2 text-left" onClick={() => setOpen(isOpen ? null : it.id)}>
          {!q && <span aria-hidden title="끌어서 순서 변경" className="shrink-0 cursor-grab select-none text-base leading-none tracking-tighter text-slate-400">⋮⋮</span>}
          <span className="flex h-12 w-14 shrink-0 items-center justify-center overflow-hidden bg-slate-100">
            {it.image && <img src={it.image} alt="" className="max-h-full max-w-full object-contain" />}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-xs text-slate-500">{it.brand || "브랜드 없음"}</span>
            <span className="block truncate text-sm font-bold">{it.model || "(모델명 없음)"}</span>
            <span className="block truncate text-xs text-slate-500">{formatPrice(it.price)} · {t.name} · {g.label}{it.hidden ? " · 숨김" : ""}</span>
          </span>
          <span className="text-xs text-slate-400">{isOpen ? "닫기" : "편집"}</span>
        </button>
        {isOpen && <ItemForm key={it.id} it={it} onSave={(d) => saveWith((c) => {
          const moved = tierOf(c, d.price).key !== tierOf(c, it.price).key || groupOf(c, d.inch).key !== groupOf(c, it.inch).key;
          return { ...c, items: moved ? insertByPrice(c, c.items, d) : c.items.map((i) => (i.id === it.id ? d : i)) };
        })} onDup={() => dup(it)} onDel={() => del(it)} />}
      </div>
    );
  };

  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <input className={field} placeholder="브랜드·모델 검색" value={q} onChange={(e) => setQ(e.target.value)} />
        <button className={`${btnDark} whitespace-nowrap`} onClick={add}>제품 추가</button>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {[{ key: "all", label: "전체", n: config.items.length }, ...tiers.map((t) => ({ key: t.key, label: t.name, n: tierCount(t.key) }))].map((c) => (
          <button key={c.key} onClick={() => setTierSel(c.key)}
            className={`rounded-full border px-3 py-1 text-xs font-bold ${tierSel === c.key ? "border-slate-900 bg-slate-900 text-white" : "border-slate-300 bg-white text-slate-600"}`}>{c.label} {c.n}</button>
        ))}
      </div>
      <p className="text-xs text-slate-500">가격으로 가격대가, 인치로 높이 구간이 자동 분류됩니다. 추가·삭제·가격 변경 시 개수와 배치가 즉시 바뀝니다.</p>
      <datalist id="sg-brands">{brands.map((b) => <option key={b} value={b} />)}</datalist>
      {sections.map((sec) => (
        <div key={sec.key} className="space-y-2">
          {sec.head && <h3 className="sticky top-0 z-10 -mx-3 bg-slate-50 px-3 pt-3 pb-1 text-sm font-extrabold tracking-wide text-slate-900">{sec.head}<span className="ml-2 font-medium text-slate-500">{sec.sub}</span></h3>}
          {sec.groups.map((grp) => (
            <div key={grp.label} className="space-y-2">
              <p className="text-xs font-bold text-slate-600">{grp.label} · {grp.items.length}개</p>
              {grp.items.map((it) => renderRow(it))}
            </div>
          ))}
        </div>
      ))}
      {!sections.length && <p className="py-6 text-center text-sm text-slate-400">제품이 없습니다.</p>}
    </div>
  );
}

function Labeled({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block text-xs font-medium text-slate-600">{label}<div className="mt-0.5">{children}</div></label>;
}

function ItemForm({ it: saved, onSave, onDup, onDel }: { it: ShoeItem; onSave: (d: ShoeItem) => Promise<boolean>; onDup: () => void; onDel: () => void }) {
  // 편집 중인 값은 이 폼 안에서만 갖고 있다가, '이 제품 저장'을 눌러야 미리보기·서버에 반영된다.
  const [it, setDraft] = useState<ShoeItem>(saved);
  const patch = (p: Partial<ShoeItem>) => setDraft((d) => ({ ...d, ...p }));
  const changed = JSON.stringify(it) !== JSON.stringify(saved);
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  async function upload(file: File) {
    setBusy(true); setErr("");
    try {
      const form = new FormData();
      form.append("file", file);
      const data = await readJson(await fetch("/api/admin/upload", { method: "POST", body: form }));
      patch({ image: data.url });
    } catch (e) { setErr(e instanceof Error ? e.message : "업로드 실패"); } finally { setBusy(false); }
  }
  return (
    <div className="grid grid-cols-2 gap-2 border-t p-3">
      <Labeled label="브랜드"><input className={field} list="sg-brands" value={it.brand} onChange={(e) => patch({ brand: e.target.value })} /></Labeled>
      <Labeled label="모델명"><input className={field} value={it.model} onChange={(e) => patch({ model: e.target.value })} /></Labeled>
      <Labeled label="판매가(원) — 가격대 자동 분류"><input className={field} inputMode="numeric" value={it.price.toLocaleString("ko-KR")} onChange={(e) => patch({ price: Number(e.target.value.replace(/[^0-9]/g, "")) || 0 })} /></Labeled>
      <Labeled label="사이즈 범위">
        {(() => {
          const [a = "230", b = "300"] = it.sizes.split(/[~\-–]/).map((x) => x.trim());
          const opts = Array.from({ length: 21 }, (_, n) => 220 + n * 5);
          const sel = (v: string, on: (n: string) => void) => (
            <select className={field} value={v} onChange={(e) => on(e.target.value)}>
              {!opts.includes(Number(v)) && <option value={v}>{v}</option>}
              {opts.map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          );
          return (
            <div className="flex items-center gap-1.5">
              {sel(a, (n) => patch({ sizes: `${n}~${b}` }))}
              <span className="text-slate-400">~</span>
              {sel(b, (n) => patch({ sizes: `${a}~${n}` }))}
            </div>
          );
        })()}
      </Labeled>
      <Labeled label="작업 등급">
        <select className={field} value={it.grade} onChange={(e) => patch({ grade: e.target.value })}>
          {["경작업용", "보통작업용", "중작업용", it.grade].filter((v, i, a) => v && a.indexOf(v) === i).map((v) => <option key={v}>{v}</option>)}
        </select>
      </Labeled>
      <Labeled label="높이(인치) — 7 이상은 장화·부츠">
        <select className={field} value={it.inch} onChange={(e) => patch({ inch: Number(e.target.value) })}>
          {Array.from({ length: 12 }, (_, n) => n + 3).map((n) => <option key={n} value={n}>{n}인치{n >= 7 ? " 이상" : ""}</option>)}
        </select>
      </Labeled>
      <Labeled label="결속 방식(끈·다이얼·슬립온·부츠…)"><input className={field} value={it.closure} onChange={(e) => patch({ closure: e.target.value })} /></Labeled>
      <Labeled label="토캡 · 내답판"><input className={field} value={it.material} onChange={(e) => patch({ material: e.target.value })} /></Labeled>
      <div className="col-span-2">
        <Labeled label="특징 태그 (한 줄에 하나, 예: [SRC] 미끄럼방지)">
          <textarea className={field} rows={4} value={it.tags.join("\n")} onChange={(e) => patch({ tags: e.target.value.split("\n").slice(0, 8) })}
            onBlur={(e) => patch({ tags: e.target.value.split("\n").map((s) => s.trim()).filter(Boolean) })} />
        </Labeled>
      </div>
      <div className="col-span-2">
        <Labeled label="사진 (흰색 배경 · 4MB 이하)">
          <div className="flex items-center gap-2">
            <input className={field} placeholder="이미지 주소" value={it.image} onChange={(e) => patch({ image: e.target.value })} />
            <label className={`${btn} cursor-pointer whitespace-nowrap`}>{busy ? "올리는 중…" : "파일 올리기"}
              <input type="file" accept="image/*" className="hidden" disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; if (f) void upload(f); e.target.value = ""; }} />
            </label>
          </div>
        </Labeled>
        {err && <p className="mt-1 text-xs text-red-600">{err}</p>}
        <details className="mt-1.5 rounded bg-slate-50 text-xs text-slate-600">
        <summary className="cursor-pointer select-none p-2 font-semibold">사진 가이드 보기</summary>
        <ul className="list-disc space-y-0.5 p-2 pt-0 pl-7">
          <li><b>배경은 순백(#FFFFFF)</b> — 회색·그림자·바닥 반사 없이 (인쇄 칸이 흰색이라 배경이 떠 보입니다)</li>
          <li>제품 한 켤레(또는 한 짝)만, 앞코가 <b>왼쪽</b>을 향한 측면 컷 · 로고·문구·워터마크 삽입 금지</li>
          <li>가로형 약 4:3 비율, 가로 1200px 이상 권장 (A3 인쇄 선명도) · JPG/PNG · 4MB 이하</li>
          <li>제품이 프레임의 약 80%를 채우고 사방 여백을 비슷하게 · 다른 제품과 크기감을 맞춰 주세요</li>
        </ul>
        </details>
      </div>
      <p className="col-span-2 text-xs text-slate-500">칩 표시: {chipLine1(it)}</p>
      <div className="col-span-2">
        <Labeled label="메모 (미리보기에만 노란 쪽지로 표시 · 인쇄 제외 · 체크하면 사라짐)"><textarea className={field} rows={2} maxLength={200} placeholder="예: 사진 교체 필요, 가격 확인" value={it.memo ?? ""} onChange={(e) => patch({ memo: e.target.value })} /></Labeled>
      </div>
      <div className="col-span-2 flex items-center gap-2">
        <label className="mr-auto flex items-center gap-1.5 whitespace-nowrap text-xs"><input type="checkbox" checked={!!it.hidden} onChange={(e) => patch({ hidden: e.target.checked })} />인쇄에서 숨김(삭제 없이 제외)</label>
        <button className={btnDark} disabled={!changed || saving} onClick={async () => { setSaving(true); await onSave(it); setSaving(false); }}>{saving ? "저장 중…" : changed ? "저장" : "저장됨"}</button>
        <button className={btn} onClick={onDup}>복제</button>
        <button className={`${btn} text-red-600`} onClick={onDel}>삭제</button>
      </div>
    </div>
  );
}

// ───────── 구성·문구 탭 ─────────
function LayoutTab({ config, update }: TabProps) {
  const counts = countGuide(config);
  const set = <K extends keyof GuideConfig>(k: K, v: GuideConfig[K]) => update((c) => ({ ...c, [k]: v }));
  const setTier = (i: number, p: Partial<Tier>) => update((c) => ({ ...c, tiers: c.tiers.map((t, x) => (x === i ? { ...t, ...p } : t)) }));
  const setGroup = (i: number, p: Partial<HeightGroup>) => update((c) => ({ ...c, groups: c.groups.map((g, x) => (x === i ? { ...g, ...p } : g)) }));
  const pageOf = (key: string) => Math.max(0, config.pageGroups.findIndex((g) => g.includes(key)));
  const setPageOf = (key: string, n: number) => update((c) => {
    const pg = c.pageGroups.map((g) => g.filter((k) => k !== key));
    while (pg.length <= n) pg.push([]);
    pg[n].push(key);
    return { ...c, pageGroups: pg.filter((g) => g.length) };
  });
  const brands = Array.from(new Set(config.items.map((i) => i.brand).filter(Boolean)));
  const laid = layoutProducts(config);

  return (
    <div className="space-y-5 text-sm">
      <section className="space-y-2">
        <h3 className="font-bold">가격대 (제품 개수는 자동)</h3>
        {config.tiers.map((t, i) => (
          <div key={t.key} className="grid grid-cols-2 gap-2 rounded border bg-white p-2">
            <Labeled label="이름"><input className={field} value={t.name} onChange={(e) => setTier(i, { name: e.target.value })} /></Labeled>
            <Labeled label="부제"><input className={field} value={t.sub} onChange={(e) => setTier(i, { sub: e.target.value })} /></Labeled>
            <Labeled label="가격 표기"><input className={field} value={t.range} onChange={(e) => setTier(i, { range: e.target.value })} /></Labeled>
            <Labeled label="이 가격 이상부터(원)"><input className={field} inputMode="numeric" value={t.min.toLocaleString("ko-KR")} onChange={(e) => setTier(i, { min: Number(e.target.value.replace(/[^0-9]/g, "")) || 0 })} /></Labeled>
            <Labeled label="가로 칸 수"><select className={field} value={t.cols} onChange={(e) => setTier(i, { cols: Number(e.target.value) })}>{Array.from({ length: 12 }, (_, n) => n + 1).map((n) => <option key={n} value={n}>{n}칸</option>)}</select></Labeled>
            <Labeled label="인쇄 페이지 묶음 (같은 번호 = 한 페이지에 나란히)">
              <select className={field} value={pageOf(t.key)} onChange={(e) => setPageOf(t.key, Number(e.target.value))}>
                {Array.from({ length: config.tiers.length }, (_, n) => <option key={n} value={n}>묶음 {n + 1}</option>)}
              </select>
            </Labeled>
            <p className="col-span-2 text-xs text-slate-500">현재 {counts.byTier[t.key] ?? 0}개 제품</p>
          </div>
        ))}
        <p className="text-xs text-slate-500">현재 배치: {laid.length}페이지 (제품 페이지). 한 페이지에 다 안 들어가면 다음 페이지로 자동으로 넘어갑니다.</p>
      </section>

      <section className="space-y-2">
        <h3 className="font-bold">높이 구간</h3>
        {config.groups.map((g, i) => (
          <div key={g.key} className="grid grid-cols-2 gap-2 rounded border bg-white p-2">
            <Labeled label="이름"><input className={field} value={g.label} onChange={(e) => setGroup(i, { label: e.target.value })} /></Labeled>
            <Labeled label="큰 표기(예: 5–6)"><input className={field} value={g.mark} onChange={(e) => setGroup(i, { mark: e.target.value })} /></Labeled>
            <Labeled label="설명 1줄"><input className={field} value={g.line1} onChange={(e) => setGroup(i, { line1: e.target.value })} /></Labeled>
            <Labeled label="설명 2줄"><input className={field} value={g.line2} onChange={(e) => setGroup(i, { line2: e.target.value })} /></Labeled>
            <Labeled label="최소 인치"><input className={field} type="number" onWheel={(e) => e.currentTarget.blur()} value={g.minInch} onChange={(e) => setGroup(i, { minInch: Number(e.target.value) })} /></Labeled>
            <Labeled label="최대 인치"><input className={field} type="number" onWheel={(e) => e.currentTarget.blur()} value={g.maxInch} onChange={(e) => setGroup(i, { maxInch: Number(e.target.value) })} /></Labeled>
            <p className="col-span-2 text-xs text-slate-500">현재 {counts.byGroup[g.key] ?? 0}개 제품</p>
          </div>
        ))}
      </section>

      <section className="space-y-2">
        <h3 className="font-bold">표지·공통 문구 <span className="text-xs font-normal text-slate-500">{"{total} {tiers} {tierCount}"} 는 자동으로 숫자·이름이 들어갑니다</span></h3>
        <Labeled label="표지 큰 제목 (줄바꿈 = 두 줄)"><textarea className={field} rows={2} value={config.coverTitle} onChange={(e) => set("coverTitle", e.target.value)} /></Labeled>
        <Labeled label="표지 소개문"><textarea className={field} rows={6} value={config.coverIntro} onChange={(e) => set("coverIntro", e.target.value)} /></Labeled>
        <Labeled label="표지 우측 상단"><input className={field} value={config.mapLabel} onChange={(e) => set("mapLabel", e.target.value)} /></Labeled>
        <Labeled label="페이지 상단 왼쪽"><input className={field} value={config.headLabel} onChange={(e) => set("headLabel", e.target.value)} /></Labeled>
        <Labeled label={`제품 칩 글자 크기 ${config.textScale}%`}>
          <input type="range" className="w-full" min={60} max={130} step={5} value={config.textScale} onChange={(e) => set("textScale", Number(e.target.value))} />
          <span className="text-xs text-slate-500">작게 할수록 글자 옆 여백이 늘고 사진이 커집니다. 기준(100%)은 칩 크기에 맞춘 자동 크기입니다.</span>
        </Labeled>
        <Labeled label="페이지 하단 안내문"><input className={field} value={config.footnote} onChange={(e) => set("footnote", e.target.value)} /></Labeled>
        <Labeled label="KEY 범례 (한 줄에 '코드 설명')">
          <textarea className={field} rows={4} value={config.legend.map((l) => `${l.code} ${l.text}`).join("\n")}
            onChange={(e) => set("legend", e.target.value.split("\n").filter(Boolean).slice(0, 8).map((l) => { const [code, ...r] = l.split(" "); return { code, text: r.join(" ") }; }))} />
        </Labeled>
      </section>

      <section className="space-y-2">
        <h3 className="font-bold">브랜드 색 (칩의 작은 네모)</h3>
        <div className="grid grid-cols-2 gap-2">
          {brands.map((b) => (
            <label key={b} className="flex items-center gap-2 text-xs">
              <input type="color" value={/^#[0-9a-f]{6}$/i.test(config.brandColors[b.toUpperCase()] ?? "") ? config.brandColors[b.toUpperCase()] : "#8a8a85"}
                onChange={(e) => set("brandColors", { ...config.brandColors, [b.toUpperCase()]: e.target.value })} />{b}
            </label>
          ))}
        </div>
      </section>
    </div>
  );
}

// ───────── 용어·스펙 탭 ─────────
function GlossaryTab({ config, update }: TabProps) {
  const setSec = (i: number, p: Partial<GlossarySection>) => update((c) => ({ ...c, glossary: c.glossary.map((s, x) => (x === i ? { ...s, ...p } : s)) }));
  const setRow = (i: number, r: number, p: Partial<GlossarySection["rows"][number]>) =>
    setSec(i, { rows: config.glossary[i].rows.map((row, x) => (x === r ? { ...row, ...p } : row)) });
  const setBox = (i: number, p: Partial<SpecBox>) => update((c) => ({ ...c, specBoxes: c.specBoxes.map((s, x) => (x === i ? { ...s, ...p } : s)) }));
  const setBoxRow = (i: number, r: number, p: Partial<SpecBox["rows"][number]>) =>
    setBox(i, { rows: config.specBoxes[i].rows.map((row, x) => (x === r ? { ...row, ...p } : row)) });

  return (
    <div className="space-y-5 text-sm">
      <p className="text-xs text-slate-500">뒷면 용어 정의·소재 스펙은 거의 바뀌지 않으므로 문구 수정 중심입니다. 내용이 A3 한 장을 넘으면 미리보기에 경고가 뜹니다.</p>
      <h3 className="font-bold">용어 정의</h3>
      {config.glossary.map((s, i) => (
        <div key={i} className="space-y-1.5 rounded border bg-white p-2">
          <div className="flex gap-2">
            <input className={`${field} !w-14`} value={s.no} onChange={(e) => setSec(i, { no: e.target.value })} />
            <input className={field} value={s.title} onChange={(e) => setSec(i, { title: e.target.value })} />
            <input className={`${field} !w-24`} placeholder="보조(KCs)" value={s.sub} onChange={(e) => setSec(i, { sub: e.target.value })} />
          </div>
          {s.rows.map((r, x) => (
            <div key={x} className="space-y-1 border-t pt-1.5">
              <div className="flex gap-2">
                <input className={field} value={r.term} onChange={(e) => setRow(i, x, { term: e.target.value })} />
                <button className={`${btn} !px-2 text-red-600`} onClick={() => setSec(i, { rows: s.rows.filter((_, k) => k !== x) })}>삭제</button>
              </div>
              <textarea className={field} rows={2} value={r.meaning} onChange={(e) => setRow(i, x, { meaning: e.target.value })} />
              <textarea className={field} rows={2} value={r.easy} onChange={(e) => setRow(i, x, { easy: e.target.value })} />
            </div>
          ))}
          <button className={btn} onClick={() => setSec(i, { rows: [...s.rows, { term: "", meaning: "", easy: "" }] })}>용어 추가</button>
        </div>
      ))}
      <h3 className="font-bold">소재 스펙 가이드</h3>
      <Labeled label="제목 아래 설명"><input className={field} value={config.specDesc} onChange={(e) => update((c) => ({ ...c, specDesc: e.target.value }))} /></Labeled>
      {config.specBoxes.map((b, i) => (
        <div key={i} className="space-y-1.5 rounded border bg-white p-2">
          <div className="flex gap-2">
            <input className={`${field} !w-14`} value={b.no} onChange={(e) => setBox(i, { no: e.target.value })} />
            <input className={field} value={b.title} onChange={(e) => setBox(i, { title: e.target.value })} />
          </div>
          {b.rows.map((r, x) => (
            <div key={x} className="space-y-1 border-t pt-1.5">
              <div className="flex gap-2">
                <input className={field} placeholder="구분" value={r.label} onChange={(e) => setBoxRow(i, x, { label: e.target.value })} />
                <input className={field} placeholder="소재명" value={r.name} onChange={(e) => setBoxRow(i, x, { name: e.target.value })} />
                <button className={`${btn} !px-2 text-red-600`} onClick={() => setBox(i, { rows: b.rows.filter((_, k) => k !== x) })}>삭제</button>
              </div>
              <textarea className={field} rows={3} value={r.text} onChange={(e) => setBoxRow(i, x, { text: e.target.value })} />
            </div>
          ))}
          <button className={btn} onClick={() => setBox(i, { rows: [...b.rows, { label: "", name: "", text: "" }] })}>소재 추가</button>
        </div>
      ))}
    </div>
  );
}


// ───────── 표로 편집(여러 제품을 한 화면에서 한꺼번에 수정) ─────────
const GRADE_OPTIONS = ["경작업용", "보통작업용", "중작업용"];
const cell = "w-full min-w-0 border-0 bg-transparent px-1.5 py-1.5 text-sm outline-none focus:bg-yellow-50";

function TableEditor({ config, saving, onClose, onSave }: { config: GuideConfig; saving: boolean; onClose: () => void; onSave: (items: ShoeItem[]) => Promise<boolean> }) {
  const [rows, setRows] = useState<ShoeItem[]>(config.items);
  const [q, setQ] = useState("");
  const orig = useMemo(() => new Map(config.items.map((i) => [i.id, i])), [config.items]);
  const isChanged = (r: ShoeItem) => { const o = orig.get(r.id); return !o || JSON.stringify(o) !== JSON.stringify(r); };
  const changed = rows.filter(isChanged).length;
  const removed = config.items.filter((i) => !rows.some((r) => r.id === i.id)).length;
  const dirty = changed > 0 || removed > 0;
  const patch = (id: string, p: Partial<ShoeItem>) => setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...p } : r)));
  const needle = q.trim().toLowerCase();
  const shown = needle ? rows.filter((r) => `${r.brand} ${r.model}`.toLowerCase().includes(needle)) : rows;
  const th = "sticky top-0 z-10 whitespace-nowrap border-b border-slate-300 bg-slate-100 px-1.5 py-2 text-left text-xs font-bold text-slate-700";
  return (
    <div className="fixed inset-0 z-40 flex flex-col bg-white">
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 px-4 py-2.5">
        <h2 className="text-base font-bold text-slate-900">표로 편집</h2>
        <span className="text-sm text-slate-500">제품 {rows.length}개{dirty ? ` · 수정 ${changed}건${removed ? ` · 삭제 ${removed}건` : ""}` : ""}</span>
        <input className={`${field} !w-56`} placeholder="브랜드·모델 검색" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="ml-auto flex items-center gap-2">
          <button className={btn} onClick={() => setRows((rs) => [...rs, blankItem()])}>행 추가</button>
          <button className={btn} onClick={() => { if (!dirty || confirm("저장하지 않은 수정을 버리고 닫을까요?")) onClose(); }}>닫기</button>
          <button className={btnDark} disabled={!dirty || saving} onClick={() => void onSave(rows)}>{saving ? "저장 중…" : "전체 저장"}</button>
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-auto">
        <table className="w-full min-w-[1200px] border-collapse text-sm">
          <thead>
            <tr>
              <th className={th}>사진</th><th className={th}>브랜드</th><th className={th}>모델명</th><th className={th}>가격(원)</th>
              <th className={th}>사이즈</th><th className={th}>등급</th><th className={th}>인치</th><th className={th}>결속</th>
              <th className={th}>소재</th><th className={th}>특징 (| 로 구분)</th><th className={th}>구간</th><th className={th}>숨김</th><th className={th}> </th>
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <tr key={r.id} className={`border-b border-slate-200 ${isChanged(r) ? "bg-amber-50" : "hover:bg-slate-50"}`}>
                <td className="w-12 px-1.5 py-1">{r.image ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={r.image} alt="" className="h-9 w-12 object-contain" /> : <span className="text-xs text-slate-400">없음</span>}</td>
                <td className="w-36"><input className={cell} value={r.brand} onChange={(e) => patch(r.id, { brand: e.target.value })} /></td>
                <td className="w-36"><input className={`${cell} font-semibold`} value={r.model} onChange={(e) => patch(r.id, { model: e.target.value })} /></td>
                <td className="w-28"><input className={cell} inputMode="numeric" value={r.price ? r.price.toLocaleString("ko-KR") : ""} onChange={(e) => patch(r.id, { price: Number(e.target.value.replace(/[^0-9]/g, "")) || 0 })} /></td>
                <td className="w-28"><input className={cell} value={r.sizes} onChange={(e) => patch(r.id, { sizes: e.target.value })} /></td>
                <td className="w-28">
                  <select className={cell} value={r.grade} onChange={(e) => patch(r.id, { grade: e.target.value })}>
                    {[...GRADE_OPTIONS, r.grade].filter((v, i, a) => v && a.indexOf(v) === i).map((v) => <option key={v}>{v}</option>)}
                  </select>
                </td>
                <td className="w-20">
                  <select className={cell} value={r.inch} onChange={(e) => patch(r.id, { inch: Number(e.target.value) })}>
                    {Array.from({ length: 12 }, (_, n) => n + 3).map((n) => <option key={n} value={n}>{n}{n >= 7 ? "+" : ""}</option>)}
                  </select>
                </td>
                <td className="w-24"><input className={cell} value={r.closure} onChange={(e) => patch(r.id, { closure: e.target.value })} /></td>
                <td className="w-40"><input className={cell} value={r.material} onChange={(e) => patch(r.id, { material: e.target.value })} /></td>
                <td><input key={r.id + r.tags.join()} className={cell} defaultValue={r.tags.join(" | ")} onBlur={(e) => patch(r.id, { tags: e.target.value.split("|").map((t) => t.trim()).filter(Boolean).slice(0, 8) })} /></td>
                <td className="w-32 whitespace-nowrap px-1.5 text-xs text-slate-500">{tierOf(config, r.price).name} · {groupOf(config, r.inch).label}</td>
                <td className="w-12 text-center"><input type="checkbox" checked={!!r.hidden} onChange={(e) => patch(r.id, { hidden: e.target.checked })} /></td>
                <td className="w-14 px-1"><button className="whitespace-nowrap rounded px-2 py-1 text-xs text-red-600 hover:bg-red-50" onClick={() => setRows((rs) => rs.filter((x) => x.id !== r.id))}>삭제</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="border-t border-slate-200 px-4 py-2 text-xs text-slate-500">노란 배경은 수정한 행입니다. 사진은 제품 탭에서 올립니다. 같은 구간 안의 순서는 제품 탭에서 끌어 바꿉니다.</p>
    </div>
  );
}
