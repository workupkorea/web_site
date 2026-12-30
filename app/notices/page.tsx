"use client";
import { noticeCoverAspect } from "@/lib/noticeImage";
import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import NoticeStatusSelect, { type NoticeStatus } from "./_components/NoticeStatusSelect";
import NoticeStatusLine from "./_components/NoticeStatusLine";
import PassEntriesTable from "./_components/PassEntriesTable";
import TempNoticeEditModal from "./_components/TempNoticeEditModal";
import NoticeProductPicker from "./_components/NoticeProductPicker";
import CoverAndDetailImagesField from "./_components/CoverAndDetailImagesField";
import DescriptionField from "./_components/DescriptionField";
import { isPastCloseNow } from "@/lib/hooks/useIsPastClose";
import { useNoticeScheduleDefaults } from "@/lib/hooks/useNoticeScheduleDefaults";
import { getShipName } from "@/data/store-ship-names";
import { todayKST } from "@/lib/store-changes";
import NoticeDateField from "./_components/NoticeDateField";
import NoticeTimeFields from "./_components/NoticeTimeFields";
import ShareExcelModal from "./_components/ShareExcelModal";

const DEFAULT_CLOSE_TIME = "14:00";
const noticeColumns = "lg:grid-cols-[minmax(0,7fr)_minmax(0,3fr)] lg:gap-5";

// 공지는 이제 항상 마감패스 전용(products 테이블 미연결)으로만 등록된다.
type NoticeRow = {
  id: string;
  product_id: string | null;
  notice_date: string;
  status: NoticeStatus;
  opened_at: string | null;
  closed_at: string | null;
  open_time?: string | null;
  open_mode?: "auto" | "manual" | null;
  close_mode?: "auto" | "manual" | null;
  close_time?: string | null;
  description: string | null;
  extra_images: string[];
  temp_name: string | null;
  temp_image_url: string | null;
  temp_tagline: string | null;
  badge: string | null;
  temp_image_portrait?: boolean;
  pass_count?: number;
  store_total?: number;
  products: { id: string; name: string; image_url?: string | null } | null;
};

const PRESET_BADGES = ["재공지", "정보변경", "가격변동"];

const STATIC_NAV = [
  { key: "detail", label: "공지 & 현황", src: null as string | null },
  { key: "stores", label: "지점 링크 관리", src: "/notices/stores?embed=1" },
  { key: "stats", label: "통계", src: "/notices/stats?embed=1" },
];

const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];
function fmtNoticeDate(iso: string): string {
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  const yy = String(d.getFullYear()).slice(2);
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}(${WEEKDAYS[d.getDay()]})`;
}

// 정식 상품(products) 공지든 마감패스 전용(temp_name) 공지든 상관없이 표시용 이름 하나로.
function noticeImage(n: NoticeRow): string | null {
  return n.products?.image_url ?? n.temp_image_url ?? null;
}

function noticeName(n: NoticeRow): string {
  return n.products?.name ?? n.temp_name ?? "상품 정보 없음";
}

type DeadlineStatus = { 대기: number; 진행중: number; 마감: number; total: number };

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

// 자동(시스템) 오픈·마감은 검은 시계, 수동(관리자) 처리는 빨간 시계. 기록이 없으면 아이콘을 그리지 않는다.
function ModeClock({ mode }: { mode?: "auto" | "manual" | null }) {
  if (!mode) return null;
  const manual = mode === "manual";
  return (
    <svg
      className={`inline-block w-3.5 h-3.5 mr-1 -mt-0.5 ${manual ? "text-red-500" : "text-gray-900"}`}
      fill="none"
      stroke="currentColor"
      strokeWidth={2.2}
      viewBox="0 0 24 24"
      role="img"
      aria-label={manual ? "수동" : "자동"}
    >
      <title>{manual ? "수동 처리" : "자동 처리"}</title>
      <circle cx="12" cy="12" r="9" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 7v5l3 2" />
    </svg>
  );
}

// ISO 시각 → "HH:MM"(KST). 값이 없으면 빈 문자열.
function kstHm(iso?: string | null): string {
  if (!iso) return "";
  return new Date(iso).toLocaleTimeString("ko-KR", { timeZone: "Asia/Seoul", hour: "2-digit", minute: "2-digit", hour12: false });
}

export default function NoticesPreviewPage() {
  const router = useRouter();
  // ── 관리자 화면 ──
  const [adminTab, setAdminTab] = useState("detail");
  const inAdmin = usePathname() === "/admin/pass"; // 관리자 안에서는 "새 창으로 열기"를 함께 보여준다
  const [notices, setNotices] = useState<NoticeRow[]>([]);
  const [noticesLoading, setNoticesLoading] = useState(true);
  const [selectedNoticeId, setSelectedNoticeId] = useState<string | null>(null);
  // 지점 검색(상단 날짜 옆) — 선택한 공지의 지점 목록을 거른다
  const [storeQuery, setStoreQuery] = useState("");
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [closingDate, setClosingDate] = useState<string | null>(null);
  const [showRegister, setShowRegister] = useState(false);
  const [editingTempNotice, setEditingTempNotice] = useState<NoticeRow | null>(null);
  const [reregisterSource, setReregisterSource] = useState<NoticeRow | null>(null);
  const [reregBadge, setReregBadge] = useState("");
  const [reregShowCustom, setReregShowCustom] = useState(false);
  const [reregName, setReregName] = useState("");
  const [reregCover, setReregCover] = useState("");
  const [reregPortrait, setReregPortrait] = useState(false);
  const [reregTagline, setReregTagline] = useState("");
  const [reregExtraImages, setReregExtraImages] = useState<string[]>([]);
  const [reregDesc, setReregDesc] = useState("");
  const [reregError, setReregError] = useState("");
  const [reregInfo, setReregInfo] = useState("");
  const [reregSaving, setReregSaving] = useState(false);

  // ── 지점 화면 미리보기 ──
  const [previewModalToken, setPreviewModalToken] = useState<string | null>(null);
  const [previewFetching, setPreviewFetching] = useState(false);
  const previewRef = useRef<HTMLDivElement>(null);
  const openPreviewModal = () => {
    setPreviewFetching(true);
    fetch("/api/admin/stores")
      .then((r) => (r.ok ? r.json() : []))
      .then((data: { pass_link_token: string | null }[]) => {
        const first = Array.isArray(data) ? data.find((s) => s.pass_link_token) : null;
        if (first?.pass_link_token) setPreviewModalToken(first.pass_link_token);
        else alert("링크가 발급된 지점이 없습니다.");
      })
      .finally(() => setPreviewFetching(false));
  };

  // ── 마감 관리 썸머리 ──
  const [dlCounts, setDlCounts] = useState<DeadlineStatus>({ 대기: 0, 진행중: 0, 마감: 0, total: 0 });
  const [openTime, setOpenTime] = useState("11:00");
  const [dlBusy, setDlBusy] = useState<"open" | "close" | null>(null);
  const [dlNow, setDlNow] = useState(() => new Date());

  const loadDeadline = () => {
    const today = todayKST();
    fetch("/api/admin/notices")
      .then((r) => (r.ok ? r.json() : []))
      .then((data: NoticeRow[]) => {
        const todayList = Array.isArray(data) ? data.filter((n) => n.notice_date === today) : [];
        setDlCounts({
          total: todayList.length,
          대기: todayList.filter((n) => n.status === "대기").length,
          진행중: todayList.filter((n) => n.status === "진행중").length,
          마감: todayList.filter((n) => n.status === "마감").length,
        });
      });
  };

  const runBulk = async (action: "open-all" | "close-all") => {
    setDlBusy(action === "open-all" ? "open" : "close");
    try {
      await fetch(`/api/admin/notices/${action}`, { method: "POST" });
      loadDeadline();
      loadNotices();
    } finally {
      setDlBusy(null);
    }
  };

  // ── 스케줄 설정 팝업 ──
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [editOpenTime, setEditOpenTime] = useState("11:00");
  const [editCloseTime, setEditCloseTime] = useState(DEFAULT_CLOSE_TIME);
  const [savingSchedule, setSavingSchedule] = useState(false);
  const [scheduleMsg, setScheduleMsg] = useState("");

  const openScheduleModal = () => {
    setEditOpenTime(openTime);
    setEditCloseTime(closeTime);
    setScheduleMsg("");
    setShowScheduleModal(true);
  };

  const saveSchedule = async () => {
    setSavingSchedule(true);
    setScheduleMsg("");
    try {
      const res = await fetch("/api/admin/site-settings/notice_schedule", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ openTime: editOpenTime, closeTime: editCloseTime }),
      });
      if (res.ok) {
        setOpenTime(editOpenTime);
        setCloseTime(editCloseTime);
        setScheduleMsg("저장되었습니다.");
        setTimeout(() => { setScheduleMsg(""); setShowScheduleModal(false); }, 1200);
      } else {
        setScheduleMsg("저장에 실패했습니다.");
      }
    } catch {
      setScheduleMsg("네트워크 오류로 저장에 실패했습니다.");
    } finally {
      setSavingSchedule(false);
    }
  };

  const loadNotices = () => {
    setNoticesLoading(true);
    fetch("/api/admin/notices")
      .then((r) => (r.ok ? r.json() : []))
      .then((data) => {
        const list = Array.isArray(data) ? data : [];
        setNotices(list);
        setSelectedNoticeId((prev) => prev ?? (list[0] ? list[0].id : null));
      })
      .finally(() => setNoticesLoading(false));
  };

  // 마감 관리에서 설정한 마감 시각 — 자동 마감 크론(하루 1회)이 아직 안 돌았어도
  // 브라우저 시계 기준으로 마감 시각이 지났으면 화면에서 즉시 "마감"임을 알려준다.
  const [closeTime, setCloseTime] = useState(DEFAULT_CLOSE_TIME);

  useEffect(() => {
    loadNotices();
    loadDeadline();
    fetch("/api/admin/site-settings/notice_schedule")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        setCloseTime(data?.closeTime || DEFAULT_CLOSE_TIME);
        setOpenTime(data?.openTime || "11:00");
      });
    // 서버 렌더 시각과 달라 하이드레이션 경고가 나므로, 마운트 직후 현재 시각으로 한 번 갱신한다.
    setDlNow(new Date());
    const timer = setInterval(() => setDlNow(new Date()), 30_000);
    return () => clearInterval(timer);
  }, []);

  const handleNoticeCreated = (id: string) => {
    setShowRegister(false);
    loadNotices();
    setSelectedNoticeId(id);
    // 생성된 공지가 목록에 나타날 때까지 잠시 스크롤 안내
  };

  const handleCloseByDate = async (date: string) => {
    const dateNotices = notices.filter((n) => n.notice_date === date);
    const active = dateNotices.filter((n) => n.status === "진행중");
    if (active.length === 0) {
      alert("이 날짜에 진행중인 공지가 없습니다.");
      return;
    }
    if (!confirm(`${fmtNoticeDate(date)} 공지 ${active.length}건을 마감 처리할까요?`)) return;
    setClosingDate(date);
    try {
      const res = await fetch(`/api/admin/notices/close-by-date?date=${date}`, { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { alert(data.error ?? "마감 처리에 실패했습니다."); return; }
      setNotices((prev) =>
        prev.map((n) => n.notice_date === date && n.status === "진행중"
          ? { ...n, status: "마감" as const, closed_at: new Date().toISOString() }
          : n
        )
      );
    } catch {
      alert("네트워크 오류로 마감 처리에 실패했습니다.");
    } finally {
      setClosingDate(null);
    }
  };

  const handleDelete = async (id: string, name?: string) => {
    if (!confirm(`"${name ?? "이 공지"}" 공지를 삭제할까요?\n접수된 패스 현황도 함께 삭제되며 되돌릴 수 없습니다.`)) return;
    setDeletingId(id);
    try {
      const res = await fetch(`/api/admin/notices/${id}`, { method: "DELETE" });
      if (res.ok) {
        setNotices((prev) => prev.filter((n) => n.id !== id));
        setSelectedNoticeId((prev) => (prev === id ? null : prev));
      } else {
        const d = await res.json().catch(() => ({}));
        alert(d.error ?? "삭제에 실패했습니다.");
      }
    } catch {
      alert("네트워크 오류로 삭제에 실패했습니다.");
    } finally {
      setDeletingId(null);
    }
  };

  const [reregDate, setReregDate] = useState("");
  const [reregTimes, setReregTimes] = useState({ openTime: "", closeTime: "" });
  const scheduleDefaults = useNoticeScheduleDefaults();
  useEffect(() => {
    if (scheduleDefaults) setReregTimes((t) => (t.openTime || t.closeTime ? t : { ...scheduleDefaults }));
  }, [scheduleDefaults]);

  const openReregister = (n: NoticeRow) => {
    setReregisterSource(n);
    setReregBadge("재공지");
    setReregShowCustom(false);
    setReregName(n.temp_name ?? n.products?.name ?? "");
    setReregCover(n.temp_image_url ?? "");
    setReregPortrait(n.temp_image_portrait ?? false);
    setReregTagline(n.temp_tagline ?? "");
    setReregExtraImages(n.extra_images ?? []);
    setReregDesc(n.description ?? "");
    setReregError("");
    setReregInfo("");
  };

  const currentSrc = adminTab === "detail" ? null : STATIC_NAV.find((n) => n.key === adminTab)?.src ?? null;
  const selectedNotice = notices.find((n) => n.id === selectedNoticeId) ?? null;

  // ── 공지 목록 필터 ──
  type ListFilterMode = "month" | "today" | "range";
  const todayKst = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Seoul" });
  const currentMonthKst = () => todayKst().slice(0, 7);
  const [listFilterMode, setListFilterMode] = useState<ListFilterMode>("month");
  const [listFilterFrom, setListFilterFrom] = useState(() => {
    const d = new Date();
    d.setDate(1);
    return d.toLocaleDateString("en-CA", { timeZone: "Asia/Seoul" });
  });
  const [listFilterTo, setListFilterTo] = useState(todayKst);

  const displayedNotices = notices.filter((n) => {
    // 예약(미래 날짜) 공지는 "오늘"·"이번 달"에서도 보여준다.
    if (listFilterMode === "month") return n.notice_date.startsWith(currentMonthKst()) || n.notice_date > todayKst();
    if (listFilterMode === "today") return n.notice_date >= todayKst();
    return n.notice_date >= listFilterFrom && n.notice_date <= listFilterTo;
  });

  // 마감 패스 현황 — 일자 선택 후 그날 공지 전체(여러 상품 포함)의 패스 현황을 엑셀로 한 번에 다운로드
  const uniqueDates = [...new Set(displayedNotices.map((n) => n.notice_date))].sort().reverse();
  const [pickedDate, setExcelDate] = useState("");
  const [excelDownloading, setExcelDownloading] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  // 고른 날짜가 지금 조회 기간에 없으면, 조회 결과 중 가장 최근 날짜를 쓴다.
  const excelDate = uniqueDates.includes(pickedDate) ? pickedDate : uniqueDates.find((d) => d <= todayKst()) ?? uniqueDates[0] ?? "";

  const downloadDateExcel = async () => {
    if (!excelDate) return;
    const dateNotices = notices.filter((n) => n.notice_date === excelDate);
    if (dateNotices.length === 0) return;
    setExcelDownloading(true);
    try {
      const XLSX = await import("xlsx");
      const allRows: Record<string, string>[] = [];
      for (const n of dateNotices) {
        const res = await fetch(`/api/admin/notices/${n.id}/pass-entries`);
        const data = await res.json();
        if (Array.isArray(data)) {
          for (const r of data as { store_name: string; store_code: string | null; ship_name?: string | null; status: string; updated_at: string | null }[]) {
            allRows.push({
              "공지일자": excelDate,
              "상품명": noticeName(n),
              "지점코드": r.store_code ?? "",
              "지점명": getShipName(r.store_code, r.store_name, r.ship_name),
              "상태": r.status,
              "변경 시각": r.updated_at ? new Date(r.updated_at).toLocaleString("ko-KR") : "",
            });
          }
        }
      }
      const ws = XLSX.utils.json_to_sheet(allRows);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "패스현황");
      XLSX.writeFile(wb, `패스현황_${excelDate}.xlsx`);
    } finally {
      setExcelDownloading(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-4">
          <nav aria-label="출고패스 메뉴" className="flex flex-wrap items-end gap-x-1 border-b border-[var(--admin-line)]">
            {inAdmin && <h1 className="text-xl font-bold text-slate-900 mr-4 whitespace-nowrap">출고패스</h1>}
            {STATIC_NAV.map((n) => (
              <button
                key={n.key}
                onClick={() => {
                  // 모바일: iframe 안의 이중 스크롤·고정 패널 문제를 피하려고 해당 페이지로 직접 이동
                  if (n.src && window.matchMedia("(max-width: 1023px)").matches) {
                    router.push(n.src.replace("?embed=1", ""));
                    return;
                  }
                  setAdminTab(n.key);
                }}
                aria-current={adminTab === n.key ? "page" : undefined}
                className={`-mb-px min-h-11 whitespace-nowrap border-b-2 px-3 text-sm font-semibold transition-colors ${
                  adminTab === n.key ? "border-[var(--admin-accent)] text-[var(--admin-accent)]" : "border-transparent text-slate-500 hover:text-slate-900"
                }`}
              >
                {n.label}
              </button>
            ))}
            <div className="ml-auto flex items-center gap-1.5 pb-1.5" ref={previewRef}>
              <button
                onClick={openPreviewModal}
                disabled={previewFetching}
                className="inline-flex items-center min-h-11 md:min-h-[32px] px-3 text-[13px] font-semibold border border-gray-300 bg-white text-gray-700 hover:bg-gray-100 rounded-lg whitespace-nowrap disabled:opacity-50"
              >
                {previewFetching ? "불러오는 중..." : "지점 화면 보기"}
              </button>
              {inAdmin && (
                <a href="/notices" target="_blank" rel="noopener noreferrer"
                  className="inline-flex items-center min-h-11 md:min-h-[32px] px-3 text-[13px] font-semibold border border-gray-300 bg-white text-gray-700 hover:bg-gray-100 rounded-lg whitespace-nowrap disabled:opacity-50">
                  새 창으로 열기
                </a>
              )}
            </div>
          </nav>

          {/* ── 지점 화면 미리보기 모달 ── */}
          {previewModalToken && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50" onClick={() => setPreviewModalToken(null)}>
              <div className="relative bg-white rounded-2xl shadow-2xl overflow-hidden flex flex-col" style={{ width: "min(420px, calc(100vw - 1rem))", height: "85vh" }} onClick={(e) => e.stopPropagation()}>
                <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100 flex-shrink-0">
                  <span className="text-sm font-semibold text-gray-700">지점 화면 샘플</span>
                  <button onClick={() => setPreviewModalToken(null)} className="text-gray-400 hover:text-gray-700 p-1 rounded-lg hover:bg-gray-100">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
                    </svg>
                  </button>
                </div>
                <iframe src={`/b/${previewModalToken}`} className="flex-1 w-full border-0" title="지점 화면 샘플" />
              </div>
            </div>
          )}

          {adminTab === "detail" ? (
            <div className="flex-1 min-w-0 space-y-4">

              {/* ── 마감 관리 썸머리 ── */}
              {(() => {
                const nowMin = dlNow.getHours() * 60 + dlNow.getMinutes();
                const openMin = toMinutes(openTime);
                const closeMin = toMinutes(closeTime);
                const pct = Math.min(100, Math.max(0, ((nowMin - openMin) / (closeMin - openMin)) * 100));
                const countdown =
                  nowMin < openMin
                    ? `${openTime} 자동 오픈 예정`
                    : nowMin >= closeMin
                    ? "마감 시간이 지났습니다"
                    : `마감까지 ${Math.floor((closeMin - nowMin) / 60)}시간 ${(closeMin - nowMin) % 60}분 남음`;
                return (
                  <div className="bg-white border border-gray-200 rounded-xl px-4 lg:px-5 py-4 flex flex-wrap items-center gap-3">
                    <div className="flex items-baseline gap-3 text-sm flex-shrink-0 mr-auto">
                      <span className="text-2xl font-black text-slate-900">{dlCounts.total}건</span>
                      <span className="text-slate-500">대기 <b className="text-slate-800">{dlCounts.대기}</b></span>
                      <span className="text-slate-500">진행중 <b className="text-blue-600">{dlCounts.진행중}</b></span>
                      <span className="text-slate-500">마감 <b className="text-slate-800">{dlCounts.마감}</b></span>
                    </div>
                    <p className="text-[12px] text-gray-400" suppressHydrationWarning>{dlNow.toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" })} · {countdown}</p>
                    <div className="grid grid-cols-4 lg:flex gap-1.5 items-center w-full lg:w-auto">
                      <button
                        onClick={() => runBulk("open-all")}
                        disabled={dlBusy !== null || dlCounts.대기 === 0}
                        className="px-1 lg:px-3 py-1.5 max-lg:min-h-[44px] flex items-center justify-center text-center whitespace-nowrap text-[11px] lg:text-[12px] font-bold rounded-lg disabled:opacity-40 bg-gray-100 text-gray-700 border border-gray-200 hover:bg-gray-200"
                      >
                        {dlBusy === "open" ? "처리 중..." : `대기 ${dlCounts.대기}건`}
                      </button>
                      <button
                        onClick={() => runBulk("close-all")}
                        disabled={dlBusy !== null || dlCounts.진행중 === 0}
                        className="px-1 lg:px-3 py-1.5 max-lg:min-h-[44px] flex items-center justify-center text-center whitespace-nowrap text-[11px] lg:text-[12px] font-bold rounded-lg disabled:opacity-40 bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100"
                      >
                        {dlBusy === "close" ? "처리 중..." : `진행중 ${dlCounts.진행중}건`}
                      </button>
                      <span className="px-1 lg:px-3 py-1.5 max-lg:min-h-[44px] flex items-center justify-center text-center whitespace-nowrap text-[11px] lg:text-[12px] font-bold rounded-lg bg-amber-50 text-amber-700 border border-amber-200">
                        마감 {dlCounts.마감}건
                      </span>
                      <button
                        onClick={openScheduleModal}
                        className="px-1 lg:px-3 py-1.5 max-lg:min-h-[44px] flex items-center justify-center text-center whitespace-nowrap text-[11px] lg:text-[12px] font-medium rounded-lg border border-gray-200 text-gray-500 hover:border-gray-400 hover:text-gray-700 flex items-center gap-1"
                      >
                        <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 6h9.75M10.5 6a1.5 1.5 0 1 1-3 0m3 0a1.5 1.5 0 1 0-3 0M3.75 6H7.5m3 12h9.75m-9.75 0a1.5 1.5 0 0 1-3 0m3 0a1.5 1.5 0 0 0-3 0m-3.75 0H7.5" />
                        </svg>
                        설정
                      </button>
                    </div>
                    <div className="relative h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div className="absolute left-0 top-0 h-full rounded-full bg-blue-600" style={{ width: `${pct}%` }} suppressHydrationWarning />
                    </div>
                  </div>
                );
              })()}

              {/* ── 공지 목록 ── */}
              {noticesLoading ? (
                <div className="py-16 text-center text-sm text-gray-400">불러오는 중...</div>
              ) : (
                <>
                  {/* 기간 필터 + 새 공지 */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      {/* 빠른 선택 */}
                      <div className="flex gap-1 rounded-lg bg-slate-200/70 p-1 lg:h-11 lg:items-stretch">
                        {(["today", "month"] as const).map((m) => (
                          <button
                            key={m}
                            onClick={() => { setListFilterMode(m); setSelectedNoticeId(null); }}
                            aria-pressed={listFilterMode === m}
                            className={`rounded-md px-3 py-1.5 lg:py-0 max-lg:min-h-[44px] text-sm max-lg:text-[13px] font-semibold transition-colors ${listFilterMode === m ? "bg-white text-blue-600 shadow-sm" : "text-slate-500 hover:text-slate-900"}`}
                          >
                            {m === "month" ? "이번 달" : "오늘"}
                          </button>
                        ))}
                      </div>
                      {/* 날짜 범위 */}
                      <div className="flex items-center gap-1 lg:gap-1.5 max-lg:flex-1 max-lg:min-w-[170px]">
                        <input
                          type="date"
                          value={listFilterFrom}
                          max={listFilterTo}
                          onFocus={() => { setListFilterMode("range"); setSelectedNoticeId(null); }}
                          onChange={(e) => { setListFilterMode("range"); setListFilterFrom(e.target.value); setSelectedNoticeId(null); }}
                          className={`px-1 lg:px-3 py-1.5 lg:py-0 lg:h-11 max-lg:min-h-[44px] min-w-0 flex-1 lg:flex-none border rounded-lg text-sm max-lg:text-[11px] max-lg:tracking-tight focus:outline-none transition-colors ${listFilterMode === "range" ? "border-[var(--admin-accent)]" : "border-gray-200"}`}
                        />
                        <span className="text-gray-400 text-sm">~</span>
                        <input
                          type="date"
                          value={listFilterTo}
                          min={listFilterFrom}
                          max={todayKst()}
                          onFocus={() => { setListFilterMode("range"); setSelectedNoticeId(null); }}
                          onChange={(e) => { setListFilterMode("range"); setListFilterTo(e.target.value); setSelectedNoticeId(null); }}
                          className={`px-1 lg:px-3 py-1.5 lg:py-0 lg:h-11 max-lg:min-h-[44px] min-w-0 flex-1 lg:flex-none border rounded-lg text-sm max-lg:text-[11px] max-lg:tracking-tight focus:outline-none transition-colors ${listFilterMode === "range" ? "border-[var(--admin-accent)]" : "border-gray-200"}`}
                        />
                      </div>
                      {/* 지점 검색 — 항상 열어 둔다 */}
                      <input
                        value={storeQuery}
                        onChange={(e) => setStoreQuery(e.target.value)}
                        placeholder="지점명 검색"
                        aria-label="지점명 검색"
                        className="h-11 w-44 rounded-lg border border-gray-200 bg-white px-3 text-sm focus:border-[var(--admin-accent)] focus:outline-none max-lg:w-full"
                      />
                    </div>
                    <div className="flex flex-wrap items-center justify-end gap-2 max-lg:w-full">
                      <div className="grid min-w-0 grid-cols-2 items-center gap-2 max-lg:w-full lg:flex">
                        <h2 className="col-span-2 whitespace-nowrap text-[13px] font-bold text-slate-900">지점별 현황</h2>
                        <select
                          value={excelDate}
                          aria-label="엑셀 다운로드 날짜"
                          onChange={(e) => setExcelDate(e.target.value)}
                          className="col-span-2 h-11 min-w-0 rounded-lg border border-[var(--admin-line)] bg-white px-2 text-sm focus-visible:outline-2 focus-visible:outline-[var(--admin-accent)]"
                        >
                          {uniqueDates.map((d) => (
                            <option key={d} value={d}>{fmtNoticeDate(d)}</option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={downloadDateExcel}
                          disabled={excelDownloading || !excelDate || uniqueDates.length === 0}
                          className="h-11 whitespace-nowrap rounded-lg bg-[var(--admin-accent)] px-3 text-[13px] font-semibold text-white hover:bg-[var(--admin-accent-hover)] disabled:opacity-50"
                        >
                          {excelDownloading ? "다운로드 중..." : "일자 엑셀 다운"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setShareOpen(true)}
                          disabled={!excelDate || uniqueDates.length === 0}
                          className="h-11 whitespace-nowrap rounded-lg border border-[var(--admin-line)] bg-white px-3 text-[13px] font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                        >
                          공유 엑셀 다운
                        </button>
                      </div>
                      <button type="button" onClick={() => setShowRegister((v) => !v)} aria-expanded={showRegister}
                        className="h-11 max-lg:w-full whitespace-nowrap rounded-lg bg-[var(--admin-accent)] px-5 text-sm font-bold text-white hover:bg-[var(--admin-accent-hover)]">
                        {showRegister ? "등록 닫기" : "+ 새 공지 등록"}
                      </button>
                    </div>
                  </div>
                  {showRegister && (
                    <div className="rounded-xl border border-gray-200 bg-white p-3">
                      <NoticeProductPicker onCreated={handleNoticeCreated} />
                    </div>
                  )}
                  <div className={`grid items-start gap-4 ${noticeColumns}`}>
                  {shareOpen && (
                    <ShareExcelModal
                      date={excelDate}
                      notices={notices
                        .filter((n) => n.notice_date === excelDate)
                        .reverse()
                        .map((n) => ({ id: n.id, name: noticeName(n), storeCount: Math.max(0, (n.store_total ?? 0) - (n.pass_count ?? 0)) }))}
                      onClose={() => setShareOpen(false)}
                    />
                  )}
                  <div className="min-w-0 lg:col-start-1 lg:row-start-1">
                  {displayedNotices.length === 0 && (
                    <div className="py-10 text-center text-sm text-gray-400 bg-white border border-gray-200 rounded-xl">
                      {notices.length === 0 ? "아직 생성된 공지가 없습니다." : "해당 기간에 공지가 없습니다."}
                    </div>
                  )}
                  {/* 모바일/태블릿: 카드 목록 — 선택한 카드 바로 아래에 지점별 패스 현황을 펼친다 */}
                  <div className="lg:hidden w-full min-w-0 space-y-3 empty:hidden">
                    {displayedNotices.map((n, i) => {
                      const prev = displayedNotices[i - 1];
                      const newDate = !prev || prev.notice_date !== n.notice_date;
                      const selected = selectedNoticeId === n.id;
                      return (
                        <div key={n.id}>
                          {newDate && (
                            <div className="flex items-center justify-between gap-2 px-1 pt-2 pb-1.5">
                              <span className="text-sm text-gray-500 font-mono">{fmtNoticeDate(n.notice_date)}{n.notice_date > todayKst() && " 예약"}</span>
                              {displayedNotices.some((x) => x.notice_date === n.notice_date && x.status === "진행중") && (
                                <button
                                  onClick={() => handleCloseByDate(n.notice_date)}
                                  disabled={closingDate === n.notice_date}
                                  className="px-3 min-h-[44px] text-[12px] font-bold rounded-lg bg-amber-50 text-amber-700 border border-amber-200 disabled:opacity-50 whitespace-nowrap"
                                >
                                  {closingDate === n.notice_date ? "처리 중..." : "마감 처리"}
                                </button>
                              )}
                            </div>
                          )}
                          <div className={`bg-white border rounded-xl overflow-hidden ${selected ? "border-[var(--admin-accent)]" : "border-gray-200"}`}>
                            <div className="p-3 cursor-pointer" onClick={() => setSelectedNoticeId(selected ? null : n.id)}>
                              <div className="flex items-center gap-3">
                                <div
                                  className={`flex-shrink-0 rounded-md overflow-hidden border border-gray-100 bg-gray-50 ${n.temp_image_portrait ? "h-14" : "w-[72px]"}`}
                                  style={{ aspectRatio: noticeCoverAspect(n.temp_image_portrait) }}
                                >
                                  {noticeImage(n) && (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img
                                      src={noticeImage(n)!}
                                      alt={noticeName(n)}
                                      loading="lazy"
                                      className={`w-full h-full object-cover ${n.temp_image_portrait ? "object-top" : ""}`}
                                    />
                                  )}
                                </div>
                                <div className="min-w-0 flex-1">
                                  <p className="break-words text-[13px] font-semibold leading-snug text-gray-900">{noticeName(n)}</p>
                                  <div className="mt-1.5 flex items-center gap-2 flex-wrap">
                                    {n.store_total ? (
                                      <span className="text-[12px] font-semibold text-gray-500 whitespace-nowrap">
                                        패스율 {Math.round(((n.pass_count ?? 0) / n.store_total) * 100)}%
                                      </span>
                                    ) : null}
                                    <NoticeStatusSelect
                                      noticeId={n.id}
                                      status={n.status}
                                      onChanged={(status, data) =>
                                        setNotices((prev) => prev.map((x) => (x.id === n.id ? { ...x, status, ...data } : x)))
                                      }
                                    />
                                    {n.status === "진행중" && isPastCloseNow(n.close_time || closeTime) && (
                                      <span className="text-[11px] font-semibold text-amber-600 whitespace-nowrap">마감 시각 경과</span>
                                    )}
                                  </div>
                                </div>
                              </div>
                              <div className="mt-3 grid grid-cols-3 gap-1.5" onClick={(e) => e.stopPropagation()}>
                                <button
                                  onClick={() => openReregister(n)}
                                  className="min-h-[44px] text-[13px] font-semibold text-orange-600 border border-orange-200 rounded-lg active:bg-orange-50"
                                >
                                  재등록
                                </button>
                                <button
                                  onClick={() => setEditingTempNotice(n)}
                                  className="min-h-[44px] text-[13px] font-semibold text-gray-600 border border-gray-300 rounded-lg active:bg-gray-50"
                                >
                                  수정
                                </button>
                                <button
                                  onClick={() => handleDelete(n.id, noticeName(n))}
                                  disabled={deletingId === n.id || n.status === "진행중"}
                                  className="min-h-[44px] text-[13px] font-semibold text-red-500 border border-red-200 rounded-lg active:bg-red-50 disabled:opacity-40"
                                >
                                  {deletingId === n.id ? "삭제 중..." : "삭제"}
                                </button>
                              </div>
                              {!selected && <p className="mt-2 text-center text-[11.5px] text-gray-400">카드를 누르면 지점별 출고·패스 현황이 펼쳐집니다.</p>}
                            </div>
                            {selected && (
                              <div className="border-t border-gray-100 p-3 space-y-3 bg-gray-50">
                                <PassEntriesTable
                                  noticeId={n.id}
                                  noticeDate={n.notice_date}
                                  query={storeQuery}
                                  header={
                                    <NoticeStatusLine
                                      noticeId={n.id}
                                      productName={noticeName(n)}
                                      status={n.status}
                                      openedAt={n.opened_at}
                                      closedAt={n.closed_at}
                                      openTime={n.open_time ?? null}
                                      closeTime={n.close_time ?? null}
                                      pastCloseHint={isPastCloseNow(n.close_time || closeTime)}
                                      onChanged={(status, data) =>
                                        setNotices((prev) => prev.map((x) => (x.id === n.id ? { ...x, status, ...data } : x)))
                                      }
                                    />
                                  }
                                />
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div
                    className={`${displayedNotices.length ? "lg:block" : ""} hidden max-h-[max(12rem,calc(100dvh-16rem))] min-w-0 overflow-auto rounded-xl border border-gray-200 bg-white focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[var(--admin-accent)] `}
                    role="region"
                    aria-label="공지 목록"
                    tabIndex={0}
                  >
                    <table className="w-full">
                      <thead className="sticky top-0 z-10 !bg-slate-50 shadow-[0_1px_0_var(--admin-line)]">
                        <tr>
                          <th scope="col" className="!bg-slate-50 !text-slate-500 w-[1%] min-w-[120px] whitespace-nowrap px-3 py-3 text-[13px] font-bold">공지일자</th>
                          <th scope="col" className="!bg-slate-50 !text-slate-500 px-3 py-3 text-[13px] font-bold">상품명</th>
                          <th scope="col" className="!bg-slate-50 !text-slate-500 w-[1%] whitespace-nowrap px-3 py-3 text-[13px] font-bold">상태</th>
                          <th scope="col" className="!bg-slate-50 !text-slate-500 w-[1%] whitespace-nowrap px-3 py-3 text-[13px] font-bold">관리</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {(() => {
                          // 날짜별 그룹핑 — 순서 유지
                          const groups: { date: string; items: typeof notices }[] = [];
                          for (const n of displayedNotices) {
                            const last = groups[groups.length - 1];
                            if (last && last.date === n.notice_date) last.items.push(n);
                            else groups.push({ date: n.notice_date, items: [n] });
                          }
                          return groups.map(({ date, items }) =>
                            items.map((n, ni) => (
                          <tr
                            key={n.id}
                            onClick={() => setSelectedNoticeId(n.id)}
                            className={`cursor-pointer transition-colors ${
                              selectedNoticeId === n.id ? "bg-blue-50 shadow-[inset_4px_0_0_var(--admin-accent)]" : "hover:bg-gray-50"
                            }`}
                          >
                            {ni === 0 && (
                              <td
                                rowSpan={items.length}
                                className="px-3 py-3 align-middle"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <div className="flex flex-col gap-2">
                                  <span className="text-[13px] text-gray-500 whitespace-nowrap">{fmtNoticeDate(date)}{date > todayKst() && " 예약"}</span>
                                  {items.some((x) => x.status === "진행중") && (
                                    <button
                                      onClick={() => handleCloseByDate(date)}
                                      disabled={closingDate === date}
                                      className="px-2 py-1 text-[11px] font-bold rounded-lg bg-amber-50 text-amber-700 border border-amber-200 hover:bg-amber-100 disabled:opacity-50 whitespace-nowrap"
                                    >
                                      {closingDate === date ? "처리 중..." : "마감 처리"}
                                    </button>
                                  )}
                                </div>
                              </td>
                            )}
                            <td data-align-start className="px-3 py-2 text-[14px] font-bold leading-snug text-gray-900">
                              <div className="flex items-center gap-3">
                                <div
                                  // 가로형은 표준 비율(640:451)로 잘리지 않게, 세로형은 가로로 넓은 박스에 위쪽 기준으로 보여준다.
                                  className={`flex-shrink-0 rounded-md overflow-hidden border border-gray-100 bg-gray-50 ${n.temp_image_portrait ? "h-12 w-12" : "w-16"}`}
                                  style={n.temp_image_portrait ? undefined : { aspectRatio: noticeCoverAspect(false) }}
                                >
                                  {noticeImage(n) && (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img
                                      src={noticeImage(n)!}
                                      alt={noticeName(n)}
                                      loading="lazy"
                                      className={`w-full h-full ${n.temp_image_portrait ? "object-contain" : "object-cover"}`}
                                    />
                                  )}
                                </div>
                                <div className="min-w-0">
                                  <div>{noticeName(n)}</div>
                                  {/* 상품명 아래에 오픈/마감 시각 표기 — 전체(공식) 시간과 다르면 파란 굵은 글씨 */}
                                  {(() => {
                                    const openVal = n.status === "대기" ? n.open_time || "" : kstHm(n.opened_at) || n.open_time || "";
                                    const closeVal = n.status === "마감" ? kstHm(n.closed_at) || n.close_time || "" : n.close_time || "";
                                    const diff = "text-blue-600 font-bold";
                                    const openDiff = !!openVal && !!scheduleDefaults && openVal !== scheduleDefaults.openTime;
                                    const closeDiff = !!closeVal && !!scheduleDefaults && closeVal !== scheduleDefaults.closeTime;
                                    return (
                                      <div className="mt-0.5 text-[12px] font-medium text-gray-500">
                                        <span className={openDiff ? diff : ""}><ModeClock mode={n.status === "대기" ? null : n.open_mode} />오픈 {openVal || "—"}</span>
                                        <span className="mx-1.5 text-gray-300">|</span>
                                        <span className={closeDiff ? diff : ""}><ModeClock mode={n.status === "마감" ? n.close_mode : null} />마감 {closeVal || "—"}</span>
                                      </div>
                                    );
                                  })()}
                                </div>
                              </div>
                            </td>
                            <td className="px-3 py-2 whitespace-nowrap text-center">
                              <div className="flex flex-col items-center gap-1">
                                <div className="flex items-center gap-2">
                                  {n.store_total ? (
                                    <span className="flex items-center gap-1.5" title={`${n.store_total}개 지점 중 ${n.pass_count ?? 0}개 지점 패스`}>
                                      <span className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-200">
                                        <span className="block h-full rounded-full bg-blue-600" style={{ width: `${Math.round(((n.pass_count ?? 0) / n.store_total) * 100)}%` }} />
                                      </span>
                                      <span className="text-[12px] font-semibold text-gray-500">패스 {Math.round(((n.pass_count ?? 0) / n.store_total) * 100)}%</span>
                                    </span>
                                  ) : null}
                                  <NoticeStatusSelect
                                    noticeId={n.id}
                                    status={n.status}
                                    onChanged={(status, data) =>
                                      setNotices((prev) => prev.map((x) => (x.id === n.id ? { ...x, status, ...data } : x)))
                                    }
                                  />
                                </div>
                                {n.status === "진행중" && isPastCloseNow(n.close_time || closeTime) && (
                                  <span className="text-[11px] font-semibold text-amber-600 whitespace-nowrap" title="마감 시각이 지났습니다. 자동 마감 처리를 기다리는 중입니다.">
                                    마감 시각 경과
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="px-3 py-2 text-center whitespace-nowrap">
                              <div className="inline-flex gap-1.5">
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setEditingTempNotice(n);
                                  }}
                                  className="px-3 py-1.5 text-[13px] font-semibold text-gray-600 border border-gray-300 rounded-lg hover:border-blue-400 hover:text-blue-600"
                                >
                                  수정
                                </button>
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleDelete(n.id, noticeName(n));
                                  }}
                                  disabled={deletingId === n.id || n.status === "진행중"}
                                  title={n.status === "진행중" ? "진행중인 공지는 마감 후 삭제할 수 있습니다." : undefined}
                                  className="px-3 py-1.5 text-[13px] font-semibold text-red-500 border border-red-200 rounded-lg hover:bg-red-50 disabled:opacity-40 disabled:cursor-not-allowed"
                                >
                                  {deletingId === n.id ? "삭제 중..." : "삭제"}
                                </button>
                              </div>
                            </td>
                          </tr>
                            ))
                          );
                        })()}
                      </tbody>
                    </table>
                  </div>
                  </div>

                  <div className="hidden min-w-0 space-y-3 lg:col-start-2 lg:row-start-1 lg:block">
                    {selectedNotice && displayedNotices.length > 0 ? (
                      <>
                        <PassEntriesTable
                          noticeId={selectedNotice.id}
                          noticeDate={selectedNotice.notice_date}
                          query={storeQuery}
                          header={
                            <NoticeStatusLine
                              noticeId={selectedNotice.id}
                              productName={noticeName(selectedNotice)}
                              hideTimes
                              status={selectedNotice.status}
                              openedAt={selectedNotice.opened_at}
                              closedAt={selectedNotice.closed_at}
                              openTime={selectedNotice.open_time ?? null}
                              closeTime={selectedNotice.close_time ?? null}
                              pastCloseHint={isPastCloseNow(selectedNotice.close_time || closeTime)}
                              onChanged={(status, data) =>
                                setNotices((prev) => prev.map((n) => (n.id === selectedNotice.id ? { ...n, status, ...data } : n)))
                              }
                            />
                          }
                        />
                      </>
                    ) : (
                      <div className="py-16 text-center text-sm text-gray-400 bg-white border border-gray-200 rounded-xl">
                        공지를 선택하면 출고·패스 현황이 표시됩니다.
                      </div>
                    )}
                  </div>
                  </div>
                </>
              )}
            </div>
          ) : (
            <div className="w-full bg-white border border-gray-200 rounded-xl overflow-hidden" style={{ height: "85vh" }}>
              {currentSrc && <iframe key={currentSrc} src={currentSrc} className="w-full h-full border-0" title={adminTab} />}
            </div>
          )}
      </div>

      {editingTempNotice && (
        <TempNoticeEditModal
          noticeId={editingTempNotice.id}
          initialName={editingTempNotice.temp_name ?? ""}
          initialImageUrl={editingTempNotice.temp_image_url}
          initialTagline={editingTempNotice.temp_tagline}
          initialExtraImages={editingTempNotice.extra_images}
          initialBadge={editingTempNotice.badge}
          initialPortrait={editingTempNotice.temp_image_portrait ?? false}
          initialOpenTime={editingTempNotice.open_time ?? null}
          initialCloseTime={editingTempNotice.close_time ?? null}
          onClose={() => setEditingTempNotice(null)}
          onSaved={(data) => {
            setNotices((prev) => prev.map((n) => (n.id === editingTempNotice.id ? { ...n, ...data } : n)));
            setEditingTempNotice(null);
          }}
        />
      )}

      {/* ── 재등록 모달 ── */}
      {reregisterSource && (
        <div
          className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4"
          onClick={() => setReregisterSource(null)}
        >
          <div
            className="bg-white rounded-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sticky top-0 flex items-center justify-between px-5 py-4 border-b border-gray-100 bg-white z-10 rounded-t-2xl">
              <h3 className="font-bold text-[16px] text-gray-900">재등록 — {noticeName(reregisterSource)}</h3>
              <button onClick={() => setReregisterSource(null)} className="text-gray-400 hover:text-gray-700 text-2xl leading-none">×</button>
            </div>

            <div className="p-5 space-y-4">
              {reregInfo && <div className="px-4 py-3 bg-blue-50 border border-blue-200 text-blue-600 text-sm rounded-lg">{reregInfo}</div>}
              {reregError && <div className="px-4 py-3 bg-red-50 border border-red-200 text-red-600 text-sm rounded-lg">{reregError}</div>}

              <NoticeDateField value={reregDate} onChange={setReregDate} />
              <NoticeTimeFields openTime={reregTimes.openTime} closeTime={reregTimes.closeTime} onChange={setReregTimes} defaults={scheduleDefaults} />

              {/* 뱃지 선택 */}
              <div>
                <label className="block text-sm font-semibold text-gray-600 mb-2">뱃지 <span className="font-normal text-gray-400">(선택)</span></label>
                <div className="flex flex-wrap gap-1.5 mb-2">
                  <button type="button" onClick={() => { setReregBadge(""); setReregShowCustom(false); }}
                    className={`px-2.5 py-1 text-[12px] font-semibold rounded-full border transition-colors ${reregBadge === "" && !reregShowCustom ? "bg-gray-200 border-gray-400 text-gray-800" : "border-gray-200 text-gray-500 hover:border-gray-400"}`}>없음</button>
                  {PRESET_BADGES.map((b) => (
                    <button key={b} type="button" onClick={() => { setReregBadge(b); setReregShowCustom(false); }}
                      className={`px-2.5 py-1 text-[12px] font-semibold rounded-full border transition-colors ${reregBadge === b && !reregShowCustom ? "bg-orange-100 border-orange-400 text-orange-800" : "border-gray-200 text-gray-500 hover:border-orange-200 hover:text-orange-700"}`}>{b}</button>
                  ))}
                  <button type="button" onClick={() => { setReregShowCustom(true); if (PRESET_BADGES.includes(reregBadge)) setReregBadge(""); }}
                    className={`px-2.5 py-1 text-[12px] font-semibold rounded-full border transition-colors ${reregShowCustom ? "bg-orange-100 border-orange-400 text-orange-800" : "border-gray-200 text-gray-500 hover:border-orange-200 hover:text-orange-700"}`}>직접 입력</button>
                </div>
                {reregShowCustom && (
                  <input value={reregBadge} onChange={(e) => setReregBadge(e.target.value)}
                    placeholder="뱃지 내용 입력 (예: 한정수량)" maxLength={10}
                    className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-blue-600" />
                )}
              </div>

              {/* 이미지 */}
              <CoverAndDetailImagesField
                cover={reregCover}
                onCoverChange={setReregCover}
                portrait={reregPortrait}
                onPortraitChange={setReregPortrait}
                detailImages={[]}
                onDetailImagesChange={() => {}}
                showDetail={false}
                onError={setReregError}
                onInfo={(t) => { setReregInfo(t); setTimeout(() => setReregInfo(""), 4000); }}
                coverSize={140}
              />

              {/* 상품명 */}
              <div>
                <label className="block text-sm font-semibold text-gray-600 mb-1.5">상품명</label>
                <input value={reregName} onChange={(e) => setReregName(e.target.value)}
                  className="w-full border border-gray-200 rounded-lg px-4 py-2.5 text-sm focus:outline-none focus:border-blue-600" />
              </div>

              {/* 상품설명(태그라인) */}
              <div>
                <DescriptionField label="상품설명" value={reregTagline} onChange={setReregTagline} />
              </div>

              {/* 추가 사진 */}
              <CoverAndDetailImagesField
                showCover={false}
                cover=""
                onCoverChange={() => {}}
                detailImages={reregExtraImages}
                onDetailImagesChange={setReregExtraImages}
                detailLabel="추가 사진 (선택)"
                detailHint="대표 사진 아래에 함께 노출됩니다."
                onError={setReregError}
                onInfo={(t) => { setReregInfo(t); setTimeout(() => setReregInfo(""), 4000); }}
              />

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  disabled={reregSaving}
                  onClick={async () => {
                    if (!reregName.trim()) { setReregError("상품명을 입력해 주세요."); return; }
                    setReregError("");
                    setReregSaving(true);
                    try {
                      const badgeFinal = reregBadge.trim() || null;
                      const res = await fetch("/api/admin/notices", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                          notice_date: reregDate,
                          open_time: reregTimes.openTime || undefined,
                          close_time: reregTimes.closeTime || undefined,
                          product_id: reregisterSource.product_id,
                          temp_name: reregisterSource.product_id ? null : reregName.trim(),
                          temp_image_url: reregisterSource.product_id ? null : (reregCover || null),
                          temp_image_portrait: reregPortrait,
                          temp_tagline: reregisterSource.product_id ? null : (reregTagline.trim() || null),
                          description: reregDesc.trim() || null,
                          extra_images: reregExtraImages,
                          badge: badgeFinal,
                          product_name: reregName.trim(),
                        }),
                      });
                      const data = await res.json();
                      if (res.ok) {
                        setReregisterSource(null);
                        loadNotices();
                        setSelectedNoticeId(data.id);
                      } else {
                        setReregError(data.error ?? "재등록에 실패했습니다.");
                      }
                    } finally {
                      setReregSaving(false);
                    }
                  }}
                  className="flex-1 px-4 py-2.5 text-sm font-bold bg-[#E5541B] text-white rounded-xl hover:bg-[#e04500] disabled:opacity-50"
                >
                  {reregSaving ? "등록 중..." : "재등록 완료"}
                </button>
                <button type="button" onClick={() => setReregisterSource(null)}
                  className="flex-1 px-4 py-2.5 text-sm font-semibold border border-gray-200 rounded-xl hover:bg-gray-50">
                  취소
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {showScheduleModal && (
        <div
          className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4"
          onClick={() => setShowScheduleModal(false)}
        >
          <div
            className="bg-white rounded-2xl shadow-xl w-full max-w-sm p-6 space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-[16px] font-bold text-gray-900">공지 시간 설정</h3>
              <button
                onClick={() => setShowScheduleModal(false)}
                className="w-8 h-8 flex items-center justify-center rounded-full text-gray-400 hover:bg-gray-100 text-xl"
              >
                ×
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-semibold text-gray-600 mb-1.5">오픈 시각</label>
                <input
                  type="time"
                  value={editOpenTime}
                  onChange={(e) => setEditOpenTime(e.target.value)}
                  className="w-full border border-gray-200 rounded-lg px-4 py-2.5 text-sm focus:outline-none focus:border-blue-600"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-gray-600 mb-1.5">마감 시각</label>
                <input
                  type="time"
                  value={editCloseTime}
                  onChange={(e) => setEditCloseTime(e.target.value)}
                  className="w-full border border-gray-200 rounded-lg px-4 py-2.5 text-sm focus:outline-none focus:border-blue-600"
                />
              </div>
            </div>

            {scheduleMsg && (
              <p className={`text-sm font-semibold ${scheduleMsg.includes("실패") || scheduleMsg.includes("오류") ? "text-red-500" : "text-emerald-600"}`}>
                {scheduleMsg}
              </p>
            )}

            <div className="flex gap-2 pt-1">
              <button
                onClick={() => setShowScheduleModal(false)}
                className="flex-1 px-4 py-2.5 text-sm font-semibold border border-gray-200 rounded-xl hover:bg-gray-50"
              >
                취소
              </button>
              <button
                onClick={saveSchedule}
                disabled={savingSchedule}
                className="flex-1 px-4 py-2.5 text-sm font-bold bg-[#303236] text-white rounded-xl hover:bg-[#1f2124] disabled:opacity-50"
              >
                {savingSchedule ? "저장 중..." : "저장"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
