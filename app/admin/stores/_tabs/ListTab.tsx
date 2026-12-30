"use client";
import { useEffect, useState, useMemo } from "react";
import Link from "next/link";
import * as XLSX from "xlsx";
import { partsFromHours } from "@/lib/storeHours";
import { isNewStore, newStoreBaseDate } from "@/data/stores";
import { kstDate } from "@/lib/kst";

type StoreRow = {
  id: number;
  name: string;
  store_code: string | null;
  ship_name: string | null;
  region: string;
  address: string;
  lat: number | null;
  lng: number | null;
  phone: string;
  hours: string;
  description: string;
  image_urls: string[];
  brands: string[];
  parking: boolean;
  store_type: string;
  kakao_channel_url: string;
  store_url: string;
  is_active: boolean;
  page_active: boolean;
  show_new?: boolean; // 컬럼 마이그레이션 전에는 undefined
  activated_at?: string | null;
  sort_order: number;
  product_ids: string[] | null;
  created_at: string;
  updated_at: string | null;
  open_date: string | null;
  close_date: string | null;
  close_reason: string | null;
  closed_at: string | null;
  change_history: { at: string; by: string; changes: { field: string; label: string; from: string; to: string }[] }[] | null;
};

// 'YY/M/D HH:mm' (한국시간) 표기. 예: 26/8/5 09:51
const fmtDateTime = (iso?: string | null) => {
  if (!iso) return "-";
  const [date, time] = new Date(iso).toLocaleString("sv-SE", { timeZone: "Asia/Seoul" }).split(" ");
  const [y, m, d] = date.split("-");
  return `${y.slice(2)}/${Number(m)}/${Number(d)} ${time.slice(0, 5)}`;
};
// 'YY/M/D' (시간 제외) — 목록의 등록일·수정일 열용
const fmtDate = (iso?: string | null) => fmtDateTime(iso).split(" ")[0];

type SortKey = "id" | "store_code" | "name" | "region" | "store_type" | "phone" | "is_active" | "page_active" | "created_at" | "updated_at";

// 정렬 기준값 (문자열/숫자/날짜 공용)
const sortValue = (s: StoreRow, key: SortKey): string | number => {
  switch (key) {
    case "id": return s.id;
    case "is_active": return s.is_active ? 1 : 0;
    case "page_active": return s.page_active ? 1 : 0;
    case "created_at": return s.created_at ?? "";
    case "updated_at": return s.updated_at ?? "";
    default: return (s[key] as string | null) ?? "";
  }
};

// 운영중 = 공개 중, 예정 = 오픈 대기(비활성) 또는 폐업 예약, 폐업 = 폐업 처리됨
type StoreStatus = "운영중" | "예정" | "폐업";
const STATUS_OPTIONS: StoreStatus[] = ["운영중", "예정", "폐업"];
const STATUS_COLOR: Record<StoreStatus, string> = {
  운영중: "bg-[var(--admin-success-bg)] text-[var(--admin-success)]",
  예정: "bg-[var(--admin-pending-bg)] text-[var(--admin-pending)]",
  폐업: "bg-[var(--admin-danger-bg)] text-[var(--admin-danger)]",
};
const storeStatus = (s: Pick<StoreRow, "is_active" | "closed_at">): StoreStatus =>
  s.closed_at ? "폐업" : s.is_active ? "운영중" : "예정";
// 예정 필터: 오픈 대기(비활성) + 폐업 예약(폐업 예정일이 있고 아직 운영중)
const isScheduled = (s: Pick<StoreRow, "is_active" | "closed_at" | "close_date">) =>
  !s.closed_at && (!s.is_active || !!s.close_date);

const CLOSE_REASONS = ["폐업", "점주변경", "이전", "계약종료"];

const TYPE_COLOR: Record<string, string> = {
  직영점: "bg-[var(--admin-info-bg)] text-[var(--admin-info)]",
  대리점: "bg-teal-50 text-teal-800",
  아울렛: "bg-violet-50 text-violet-800",
};

const toolbarButton = "inline-flex min-h-11 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-[13px] font-semibold transition-colors sm:min-h-[34px]";
const secondaryButton = `${toolbarButton} border border-[var(--admin-line)] bg-white text-slate-700 hover:bg-slate-50`;
const filterField = "min-h-11 rounded-lg border border-gray-200 bg-white px-2.5 text-[13px] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--admin-accent)] sm:min-h-[34px]";

// 표 열 — hidden 은 처음에 숨겨 두고 '열 표시'에서 켠다
type ColKey = "id" | "store_code" | "name" | "ship_name" | "region" | "store_type" | "phone" | "is_active" | "page_active" | "show_new" | "created_at" | "updated_at";
const COLUMNS: { key: ColKey; label: string; sort?: SortKey; hidden?: boolean }[] = [
  { key: "id", label: "ID", sort: "id", hidden: true },
  { key: "store_code", label: "지점코드", sort: "store_code" },
  { key: "name", label: "매장명", sort: "name" },
  { key: "ship_name", label: "W주문 지점명", hidden: true },
  { key: "region", label: "지역", sort: "region" },
  { key: "store_type", label: "유형", sort: "store_type" },
  { key: "phone", label: "전화", sort: "phone" },
  { key: "is_active", label: "상태", sort: "is_active" },
  { key: "page_active", label: "스토어 페이지", sort: "page_active" },
  { key: "show_new", label: "신규매장", hidden: true },
  { key: "created_at", label: "등록일", sort: "created_at" },
  { key: "updated_at", label: "수정일", sort: "updated_at", hidden: true },
];
const COLUMN_STORAGE = "admin.stores.columns";

function Switch({ on, onClick, label }: { on: boolean; onClick: () => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={onClick} className="inline-flex min-h-11 items-center sm:min-h-[30px]">
      <span className={`relative h-5 w-9 rounded-full transition-colors ${on ? "bg-blue-600" : "bg-slate-200"}`}>
        <span className={`absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform ${on ? "translate-x-4" : ""}`} />
      </span>
    </button>
  );
}

export default function ListTab() {
  const [stores, setStores] = useState<StoreRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [regionFilter, setRegionFilter] = useState("전체");
  const [typeFilter, setTypeFilter] = useState("전체");
  const [closeTarget, setCloseTarget] = useState<StoreRow | null>(null);
  const [closeDate, setCloseDate] = useState("");
  const [closeReason, setCloseReason] = useState("");
  const [activeFilter, setActiveFilter] = useState<"전체" | "운영중" | "예정" | "폐업">("전체");
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [bulkSaving, setBulkSaving] = useState(false);
  const [sortKey, setSortKey] = useState<SortKey>("created_at"); // 기본: 최근 등록일 순
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [historyOpen, setHistoryOpen] = useState<number | null>(null);
  const [focusId, setFocusId] = useState<number | null>(null);
  const [visibleKeys, setVisibleKeys] = useState<ColKey[]>(() => COLUMNS.filter((c) => !c.hidden).map((c) => c.key));
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(COLUMN_STORAGE) ?? "null");
      if (Array.isArray(saved)) setVisibleKeys(saved as ColKey[]);
    } catch { /* 저장값이 깨졌으면 기본 열 */ }
  }, []);
  const toggleColumn = (key: ColKey) => {
    const next = visibleKeys.includes(key) ? visibleKeys.filter((k) => k !== key) : [...visibleKeys, key];
    setVisibleKeys(next);
    localStorage.setItem(COLUMN_STORAGE, JSON.stringify(next));
  };
  const columns = COLUMNS.filter((c) => c.key === "name" || visibleKeys.includes(c.key));
  const historyStore = stores.find((s) => s.id === historyOpen && (s.change_history?.length ?? 0) > 0);

  // ESC 로 수정내역 팝업 닫기
  useEffect(() => {
    if (historyOpen === null) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setHistoryOpen(null); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [historyOpen]);

  const load = async () => {
    setLoading(true);
    const res = await fetch("/api/admin/stores");
    if (res.ok) setStores(await res.json());
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const regions = useMemo(() => {
    const set = new Set(stores.map((s) => s.region).filter(Boolean));
    return ["전체", ...Array.from(set).sort()];
  }, [stores]);

  const types = useMemo(() => {
    const set = new Set(stores.map((s) => s.store_type).filter(Boolean));
    return ["전체", ...Array.from(set).sort()];
  }, [stores]);

  const filtered = useMemo(() => {
    return stores.filter((s) => {
      if (
        search &&
        !s.name.includes(search) &&
        !s.address.includes(search) &&
        !(s.ship_name ?? "").includes(search) &&
        !(s.store_code ?? "").toLowerCase().includes(search.toLowerCase())
      )
        return false;
      if (regionFilter !== "전체" && s.region !== regionFilter) return false;
      if (typeFilter !== "전체" && s.store_type !== typeFilter) return false;
      // 폐업 지점은 '폐업' 필터에서만 보이고, 전체/활성/비활성 목록에서는 숨긴다.
      if (activeFilter === "폐업") return !!s.closed_at;
      if (s.closed_at) return false;
      if (activeFilter === "운영중" && !s.is_active) return false;
      if (activeFilter === "예정" && !isScheduled(s)) return false;
      return true;
    });
  }, [stores, search, regionFilter, typeFilter, activeFilter]);

  // 상태 필터별 건수 (전체 = 폐업 제외)
  const statusCounts = useMemo(() => {
    const c = { 전체: 0, 운영중: 0, 예정: 0, 폐업: 0 };
    stores.forEach((s) => {
      const st = storeStatus(s);
      if (st === "폐업") { c.폐업 += 1; return; }
      c.전체 += 1;
      if (st === "운영중") c.운영중 += 1;
      if (isScheduled(s)) c.예정 += 1;
    });
    return c;
  }, [stores]);

  // 헤더 클릭으로 정렬 기준·방향 변경 (같은 헤더를 다시 누르면 방향 반전)
  const sorted = useMemo(() => {
    const dir = sortDir === "asc" ? 1 : -1;
    return [...filtered].sort((a, b) => {
      const av = sortValue(a, sortKey);
      const bv = sortValue(b, sortKey);
      const cmp = typeof av === "number" && typeof bv === "number" ? av - bv : String(av).localeCompare(String(bv), "ko");
      return cmp !== 0 ? cmp * dir : b.id - a.id;
    });
  }, [filtered, sortKey, sortDir]);

  const toggleSort = (key: SortKey) => {
    if (key === sortKey) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else { setSortKey(key); setSortDir(key === "created_at" || key === "updated_at" || key === "id" ? "desc" : "asc"); }
  };

  // 현재 매장 목록을 Excel로 다운로드 (업로드 템플릿과 동일 컬럼 + ID/정렬순서)
  // 필터가 적용돼 있으면 보이는 목록만, 아니면 전체를 내보낸다.
  const downloadExcel = () => {
    const target = filtered;
    if (target.length === 0) return;
    const header = [
      "ID", "지점코드", "매장명", "지역", "주소", "전화번호",
      "평일시작", "평일종료", "주말시작", "주말종료",
      "매장유형", "취급브랜드(;구분)", "주차여부", "매장소개",
      "카카오채널URL", "스토어URL", "활성여부", "정렬순서",
    ];
    const data = target.map((s) => {
      const t = partsFromHours(s.hours ?? "");
      return [
        s.id,
        s.store_code ?? "",
        s.name,
        s.region ?? "",
        s.address,
        s.phone ?? "",
        t.wdStart,
        t.wdEnd,
        t.weStart,
        t.weEnd,
        s.store_type ?? "",
        (s.brands ?? []).join(";"),
        s.parking ? "true" : "false",
        s.description ?? "",
        s.kakao_channel_url ?? "",
        s.store_url ?? "",
        s.is_active ? "true" : "false",
        s.sort_order ?? 0,
      ];
    });
    const ws = XLSX.utils.aoa_to_sheet([header, ...data]);
    ws["!cols"] = header.map((_, i) => ({ wch: i === 2 ? 24 : i === 4 ? 40 : i === 13 ? 30 : 14 }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "매장목록");
    const today = kstDate();
    XLSX.writeFile(wb, `workup_stores_${today}.xlsx`);
  };

  const updateStore = async (store: StoreRow, patch: Partial<StoreRow>) => {
    const res = await fetch(`/api/admin/stores/${store.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...store, ...patch }),
    });
    if (res.ok) {
      const updated = await res.json();
      setStores((prev) => prev.map((s) => (s.id === store.id ? updated : s)));
    }
    return res.ok;
  };


  // 상태 변경(활성/비활성/폐업). 폐업은 비활성 + 폐업일 기록, 다른 상태로 바꾸면 폐업일 해제
  const changeStatus = async (store: StoreRow, next: StoreStatus) => {
    if (next === storeStatus(store)) return;
    if (next === "폐업") {
      // 폐업일은 캘린더 팝업에서 선택 (즉시 폐업 / 날짜 예약)
      setCloseTarget(store);
      setCloseDate(store.close_date ?? "");
      setCloseReason(store.close_reason ?? "");
      return;
    }
    await updateStore(store, { is_active: next === "운영중", closed_at: null, close_date: null, close_reason: null });
  };

  // 폐업 확정: date 가 없거나 오늘 이하면 즉시 폐업, 오늘 이후면 해당일에 자동 폐업(예약)
  const confirmClose = async (date: string) => {
    const store = closeTarget;
    if (!store) return;
    const today = new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10); // KST
    setCloseTarget(null);
    if (date && date > today) {
      await updateStore(store, { close_date: date, close_reason: closeReason.trim() || null });
    } else {
      await updateStore(store, { is_active: false, closed_at: new Date().toISOString(), close_date: null, close_reason: closeReason.trim() || null });
    }
  };
  const togglePageActive = (store: StoreRow) => updateStore(store, { page_active: !store.page_active });

  const toggleShowNew = async (store: StoreRow) => {
    const ok = await updateStore(store, { show_new: store.show_new === false });
    if (!ok) alert("신규매장 표시 저장에 실패했습니다. DB에 show_new 컬럼이 추가됐는지 확인하세요.");
  };

  const toggleOne = (id: number) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const allFilteredSelected = filtered.length > 0 && filtered.every((s) => selected.has(s.id));
  const toggleAll = () => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (allFilteredSelected) filtered.forEach((s) => next.delete(s.id));
      else filtered.forEach((s) => next.add(s.id));
      return next;
    });
  };

  const bulkSetActive = async (active: boolean) => {
    if (!selected.size) return;
    setBulkSaving(true);
    const targets = stores.filter((s) => selected.has(s.id));
    await Promise.all(targets.map((s) => updateStore(s, { is_active: active })));
    setBulkSaving(false);
    setSelected(new Set());
  };

  const bulkSetPageActive = async (pageActive: boolean) => {
    if (!selected.size) return;
    setBulkSaving(true);
    const targets = stores.filter((s) => selected.has(s.id));
    await Promise.all(targets.map((s) => updateStore(s, { page_active: pageActive })));
    setBulkSaving(false);
    setSelected(new Set());
  };

  const focused = sorted.find((s) => s.id === focusId) ?? sorted[0];
  const isShownAsNew = (s: StoreRow) => s.is_active && isNewStore({ createdAt: newStoreBaseDate(s.created_at, s.activated_at), showNew: s.show_new });

  const statusSelect = (store: StoreRow) => (
    <select
      value={storeStatus(store)}
      onChange={(e) => changeStatus(store, e.target.value as StoreStatus)}
      aria-label={`${store.name} 상태`}
      className={`cursor-pointer appearance-none rounded-full border-0 px-2.5 py-0.5 text-center text-[11px] font-bold focus-visible:outline-2 focus-visible:outline-[var(--admin-accent)] ${STATUS_COLOR[storeStatus(store)]}`}
    >
      {STATUS_OPTIONS.map((o) => <option key={o} value={o}>{o}</option>)}
    </select>
  );

  const historyButton = (store: StoreRow) => (store.change_history?.length ?? 0) > 0 && (
    <button
      type="button"
      onClick={() => setHistoryOpen(store.id)}
      aria-label={`${store.name} 수정내역 ${store.change_history!.length}건 보기`}
      className="ml-1 text-[var(--admin-accent)] hover:underline"
    >
      ({store.change_history!.length})
    </button>
  );

  const cell = (store: StoreRow, key: ColKey) => {
    switch (key) {
      case "id": return <span className="text-[11px] text-gray-400 tabular-nums">{store.id}</span>;
      case "store_code": return <span className="text-[12px] text-gray-600 tabular-nums">{store.store_code || "-"}</span>;
      case "name": return (
        <Link href={`/admin/stores/${store.id}/edit`} className="font-semibold text-gray-900 hover:text-blue-600 hover:underline">
          {store.open_date && (
            <span className="mr-1.5 inline-block whitespace-nowrap rounded-full bg-[var(--admin-pending-bg)] px-2 py-0.5 text-[11px] font-semibold text-[var(--admin-pending)]">
              {store.open_date.slice(5).replace("-", "/")} 오픈예정
            </span>
          )}
          {store.close_date && !store.closed_at && (
            <span className="mr-1.5 inline-block whitespace-nowrap rounded-full bg-[var(--admin-danger-bg)] px-2 py-0.5 text-[11px] font-semibold text-[var(--admin-danger)]">
              {store.close_date.slice(5).replace("-", "/")} 폐업예정
            </span>
          )}
          {store.name}
        </Link>
      );
      case "ship_name": return <span className="whitespace-nowrap text-gray-600">{store.ship_name || "-"}</span>;
      case "region": return <span className="whitespace-nowrap text-gray-600">{store.region || "-"}</span>;
      case "store_type": return (
        <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ${TYPE_COLOR[store.store_type || "직영점"] ?? "bg-slate-100 text-slate-700"}`}>
          {store.store_type || "직영점"}
        </span>
      );
      case "phone": return <span className="whitespace-nowrap text-[12px] text-gray-600 tabular-nums">{store.phone || "-"}</span>;
      case "is_active": return (
        <>
          {statusSelect(store)}
          {store.closed_at && <p className="mt-0.5 whitespace-nowrap text-[11px] text-red-600 tabular-nums">{fmtDate(store.closed_at)}</p>}
        </>
      );
      case "page_active": return <Switch on={store.page_active} onClick={() => togglePageActive(store)} label={`${store.name} 스토어 페이지 노출`} />;
      case "show_new": return (
        <>
          <Switch on={store.show_new !== false} onClick={() => toggleShowNew(store)} label={`${store.name} 신규매장 표시`} />
          {isShownAsNew(store) && <span className="ml-1.5 whitespace-nowrap text-[11px] text-gray-500">노출중</span>}
        </>
      );
      case "created_at": return <span className="whitespace-nowrap text-[12px] text-gray-500 tabular-nums">{fmtDate(store.created_at)}</span>;
      case "updated_at": return (
        <span className="whitespace-nowrap text-[12px] text-gray-500 tabular-nums">{fmtDate(store.updated_at)}{historyButton(store)}</span>
      );
    }
  };

  return (
    <div>
      {/* 헤더 */}
      <div className="mb-2 flex flex-wrap items-center justify-end gap-2">
        <h2 className="sr-only">매장 관리</h2>
        <div className="flex flex-wrap items-center gap-1.5">
          <Link
            href="/admin/stores/import"
            className={secondaryButton}
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
            </svg>
            엑셀 업로드
          </Link>
          <button
            onClick={downloadExcel}
            disabled={stores.length === 0}
            className={`${secondaryButton} disabled:opacity-40 disabled:cursor-not-allowed`}
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
            </svg>
            엑셀 다운로드
          </button>
          <Link
            href="/admin/stores/new"
            className={`${toolbarButton} bg-[var(--admin-accent)] text-white hover:bg-[var(--admin-accent-hover)]`}
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
            </svg>
            매장 추가
          </Link>
        </div>
      </div>


      {/* 상태 탭과 필터 — 한 줄 */}
      <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-gray-200 bg-white p-1.5">
        <div className="flex max-w-full flex-wrap gap-1">
          {(["전체", "운영중", "예정", "폐업"] as const).map((opt) => (
            <button
              key={opt}
              type="button"
              onClick={() => setActiveFilter(opt)}
              aria-pressed={activeFilter === opt}
              className={`min-h-11 whitespace-nowrap rounded-lg px-3 text-[13px] font-semibold transition-colors sm:min-h-[34px] ${activeFilter === opt ? "bg-blue-50 text-blue-600" : "text-slate-600 hover:bg-gray-50"}`}
            >
              {opt} {statusCounts[opt]}
            </button>
          ))}
        </div>
        <div className="ml-auto flex basis-full flex-wrap items-center justify-end gap-2 sm:basis-auto">
          <input
            type="search"
            aria-label="매장명, 주소 또는 지점코드 검색"
            placeholder="매장명 / 주소 / 지점코드"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className={`${filterField} min-w-0 basis-full sm:w-52 sm:basis-auto`}
          />
          <select aria-label="지역" value={regionFilter} onChange={(e) => setRegionFilter(e.target.value)} className={filterField}>
            {regions.map((r) => <option key={r} value={r}>{r === "전체" ? "전체 지역" : r}</option>)}
          </select>
          <select aria-label="유형" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} className={filterField}>
            {types.map((t) => <option key={t} value={t}>{t === "전체" ? "전체 유형" : t}</option>)}
          </select>
          <span className="whitespace-nowrap px-1 text-[12px] text-slate-500 tabular-nums">{filtered.length}건</span>
          <details className="relative">
            <summary className={`${secondaryButton} cursor-pointer list-none select-none`}>열 표시</summary>
            <div className="absolute right-0 z-20 mt-1 w-40 rounded-xl border border-gray-200 bg-white p-2 shadow-lg">
              {COLUMNS.filter((c) => c.key !== "name").map((c) => (
                <label key={c.key} className="flex min-h-9 cursor-pointer items-center gap-2 px-1 text-[13px] text-gray-700">
                  <input type="checkbox" checked={visibleKeys.includes(c.key)} onChange={() => toggleColumn(c.key)} className="h-4 w-4 accent-blue-600" />
                  {c.label}
                </label>
              ))}
            </div>
          </details>
        </div>
      </div>

      {/* 다중 선택 일괄 처리 */}
      {selected.size > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-3 py-1.5">
          <span className="text-[13px] font-bold text-blue-700">{selected.size}개 선택됨</span>
          <div className="ml-auto flex flex-wrap items-center gap-1.5">
            <button onClick={() => bulkSetActive(true)} disabled={bulkSaving} className={`${secondaryButton} disabled:opacity-50`}>선택 활성화</button>
            <button onClick={() => bulkSetActive(false)} disabled={bulkSaving} className={`${secondaryButton} disabled:opacity-50`}>선택 비활성화</button>
            <button onClick={() => bulkSetPageActive(true)} disabled={bulkSaving} className={`${secondaryButton} disabled:opacity-50`}>선택 페이지 노출</button>
            <button onClick={() => bulkSetPageActive(false)} disabled={bulkSaving} className={`${secondaryButton} disabled:opacity-50`}>선택 페이지 비노출</button>
            <button onClick={() => setSelected(new Set())} className="min-h-11 px-3 text-[13px] font-semibold text-slate-500 hover:text-slate-900 sm:min-h-[34px]">선택 해제</button>
          </div>
        </div>
      )}

      <div className="grid items-start gap-3 xl:grid-cols-[minmax(0,1fr)_300px]">
        {/* 테이블 */}
        <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
          <div className="overflow-x-auto focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[var(--admin-accent)]" tabIndex={0} role="region" aria-label="매장 목록 표">
            <table className="w-full text-[13px] [&_th]:!px-1.5 [&_td]:!px-1.5">
              <thead className="border-b border-gray-200 bg-slate-50">
                <tr>
                  <th className="w-10 py-2.5">
                    <input type="checkbox" aria-label="검색 결과 전체 선택" checked={allFilteredSelected} onChange={toggleAll} className="h-4 w-4 accent-blue-600" />
                  </th>
                  {columns.map((c) => (
                    <th key={c.key} className="whitespace-nowrap py-2.5 !text-center text-[12px] font-bold text-slate-500"
                      aria-sort={c.sort && sortKey === c.sort ? (sortDir === "asc" ? "ascending" : "descending") : undefined}>
                      {c.sort ? (
                        <button type="button" onClick={() => toggleSort(c.sort!)} className="inline-flex min-h-6 items-center gap-1 font-bold hover:text-blue-600">
                          {c.label}
                          {sortKey === c.sort && (
                            <svg width="8" height="5" viewBox="0 0 8 5" fill="currentColor" aria-hidden="true" className="shrink-0 text-blue-600">
                              <path d={sortDir === "asc" ? "M4 0 8 5H0z" : "M4 5 0 0h8z"} />
                            </svg>
                          )}
                        </button>
                      ) : c.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {loading ? (
                  <tr>
                    <td colSpan={columns.length + 1} className="px-5 py-16 text-center text-gray-400">
                      <div className="flex items-center justify-center gap-2">
                        <div className="h-5 w-5 animate-spin rounded-full border-2 border-gray-300 border-t-blue-600" />
                        불러오는 중...
                      </div>
                    </td>
                  </tr>
                ) : filtered.length === 0 ? (
                  <tr>
                    <td colSpan={columns.length + 1} className="px-5 py-16 text-center text-gray-400">
                      {stores.length === 0
                        ? <div>
                            <p className="mb-2 text-base font-medium">등록된 매장이 없습니다.</p>
                            <p className="text-sm">&quot;매장 추가&quot; 또는 &quot;엑셀 업로드&quot;로 매장을 등록하세요.</p>
                          </div>
                        : "검색 결과가 없습니다."}
                    </td>
                  </tr>
                ) : (
                  sorted.map((store) => (
                    <tr
                      key={store.id}
                      onClick={() => setFocusId(store.id)}
                      onKeyDown={(e) => { if (e.key === "Enter" && e.target === e.currentTarget) setFocusId(store.id); }}
                      tabIndex={0}
                      className={`cursor-pointer transition-colors ${focused?.id === store.id ? "xl:bg-blue-50" : "hover:bg-gray-50"}`}
                    >
                      <td className="py-1.5">
                        <input type="checkbox" aria-label={`${store.name} 선택`} checked={selected.has(store.id)} onChange={() => toggleOne(store.id)} className="h-4 w-4 accent-blue-600" />
                      </td>
                      {columns.map((c) => (
                        <td key={c.key} data-align-start={c.key === "name" || undefined} className={`py-1.5 ${c.key === "name" ? "!text-left" : "!text-center"}`}>
                          {cell(store, c.key)}
                        </td>
                      ))}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* 선택한 매장 정보 — 넓은 화면에서만. 좁은 화면은 매장명을 눌러 수정 화면으로 간다 */}
        {focused && (
          <aside aria-label="매장 정보" className="hidden rounded-xl border border-gray-200 bg-white p-4 xl:sticky xl:top-16 xl:block">
            <h2 className="mb-3 text-[14px] font-bold text-gray-900">매장 정보</h2>
            {focused.image_urls?.[0] ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={focused.image_urls[0]} alt={`${focused.name} 매장 사진`} loading="lazy" className="aspect-[5/3] w-full rounded-lg bg-slate-100 object-cover" />
            ) : (
              <div className="flex aspect-[5/3] w-full items-center justify-center rounded-lg bg-slate-100 text-[12px] text-slate-400">등록된 사진이 없습니다</div>
            )}
            <div className="mt-3 flex items-center justify-between gap-2">
              <p className="min-w-0 text-[15px] font-bold text-gray-900">{focused.name}</p>
              {statusSelect(focused)}
            </div>
            <dl className="mt-3 grid grid-cols-[64px_minmax(0,1fr)] gap-y-1.5 border-t border-gray-100 pt-3 text-[12px]">
              <dt className="text-slate-400">주소</dt><dd className="break-keep text-gray-700">{focused.address || "-"}</dd>
              <dt className="text-slate-400">전화</dt><dd className="text-gray-700 tabular-nums">{focused.phone || "-"}</dd>
              <dt className="text-slate-400">영업시간</dt><dd className="whitespace-pre-line text-gray-700">{focused.hours || "-"}</dd>
              <dt className="text-slate-400">주차</dt><dd className="text-gray-700">{focused.parking ? "가능" : "-"}</dd>
              <dt className="text-slate-400">W주문명</dt><dd className="text-gray-700">{focused.ship_name || "-"}</dd>
              <dt className="text-slate-400">수정일</dt><dd className="text-gray-700 tabular-nums">{fmtDate(focused.updated_at)}{historyButton(focused)}</dd>
            </dl>
            <div className="mt-3 border-t border-gray-100 pt-2 text-[12px] font-semibold text-gray-700">
              <div className="flex items-center justify-between">
                <span>신규매장{isShownAsNew(focused) && <span className="ml-1.5 font-normal text-gray-400">노출중</span>}</span>
                <Switch on={focused.show_new !== false} onClick={() => toggleShowNew(focused)} label={`${focused.name} 신규매장 표시`} />
              </div>
              <div className="flex items-center justify-between">
                <span>스토어 페이지 노출</span>
                <Switch on={focused.page_active} onClick={() => togglePageActive(focused)} label={`${focused.name} 스토어 페이지 노출`} />
              </div>
            </div>
            <div className="mt-3 flex gap-2">
              <Link href={`/admin/stores/${focused.id}/edit`} className={`${toolbarButton} flex-1 bg-[var(--admin-accent)] text-white hover:bg-[var(--admin-accent-hover)]`}>수정</Link>
              {focused.page_active && (
                <Link href={`/store/${focused.id}`} target="_blank" className={`${secondaryButton} flex-1`}>스토어 페이지 보기</Link>
              )}
            </div>
          </aside>
        )}
      </div>

      {/* 폐업일 선택 팝업 */}
      {closeTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => setCloseTarget(null)}
          role="dialog"
          aria-modal="true"
          aria-label="폐업 처리"
        >
          <div className="bg-white rounded-xl shadow-xl w-full max-w-sm p-5" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-base font-bold text-gray-900">{closeTarget.name} 폐업 처리</h3>
            <p className="mt-1 text-[13px] text-gray-500">폐업일을 선택하면 그날 자동으로 폐업되고, 그 전까지는 정상 노출됩니다.</p>
            <input
              list="close-reason-options"
              value={closeReason}
              onChange={(e) => setCloseReason(e.target.value)}
              placeholder="폐업 사유 (예: 폐업, 점주변경)"
              className="mt-4 w-full px-4 py-2.5 border border-gray-200 rounded-lg text-sm focus:outline-none focus:border-blue-600"
            />
            <datalist id="close-reason-options">
              {CLOSE_REASONS.map((r) => <option key={r} value={r} />)}
            </datalist>
            <input
              type="date"
              value={closeDate}
              onChange={(e) => setCloseDate(e.target.value)}
              className="mt-2 w-full px-4 py-2.5 border border-gray-200 rounded-lg text-sm focus:outline-none focus:border-blue-600"
            />
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <button onClick={() => setCloseTarget(null)} className="min-h-[44px] px-4 text-sm text-gray-500 hover:text-gray-900">취소</button>
              <button onClick={() => confirmClose("")} className="min-h-[44px] px-4 text-sm border border-red-200 text-red-600 rounded-lg hover:bg-red-50">지금 즉시 폐업</button>
              <button
                onClick={() => confirmClose(closeDate)}
                disabled={!closeDate}
                className="min-h-[44px] px-4 text-sm bg-blue-600 text-white rounded-lg disabled:opacity-40"
              >
                폐업일 예약
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 수정내역 팝업 */}
      {historyStore && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => setHistoryOpen(null)}
          role="dialog"
          aria-modal="true"
          aria-label="수정내역"
        >
          <div
            className="bg-white rounded-xl shadow-xl w-full max-w-lg max-h-[80vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
              <h3 className="text-base font-bold text-gray-900">
                {historyStore.name} <span className="text-sm font-normal text-gray-400">수정내역 {historyStore.change_history!.length}건</span>
              </h3>
              <button
                onClick={() => setHistoryOpen(null)}
                className="w-9 h-9 flex items-center justify-center text-gray-400 hover:text-gray-900 text-lg"
                aria-label="닫기"
              >
                ✕
              </button>
            </div>
            <ul className="overflow-y-auto px-5 py-4 space-y-4 text-[13px]">
              {historyStore.change_history!.map((h, i) => (
                <li key={i} className="border-l-2 border-gray-200 pl-3">
                  <p className="text-gray-400 font-mono text-[12px]">{fmtDateTime(h.at)} · {h.by}</p>
                  {h.changes.map((c, j) => (
                    <p key={j} className="text-gray-700 break-all mt-0.5">
                      <span className="font-semibold">{c.label}</span>
                      {c.from ? `: ${c.from} → ${c.to}` : ` ${c.to}`}
                    </p>
                  ))}
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
