"use client";
import { useEffect, useState, useCallback, type ReactNode } from "react";
import Link from "next/link";
import { useAdminUI } from "./admin-ui-context";
import { getNavLeafByHref, getRouteLabel, isSuperOnlyHref } from "./AdminSidebar";
import SuperBadge from "./admin/SuperBadge";

// ─── 통계 타입 ─────────────────────────────────────────────────────────────────
interface DashStats {
  members:   { total: number; week: number };
  inquiries: { total: number; week: number };
  stores:    { active: number };
  arrival:   { weekCount: number; list?: { product_name: string; brand: string | null; arrival_date: string }[] };
  recentInquiries: { id: string; name: string; title: string; type: string; created_at: string; status?: string }[];
  fetchedAt: string;
}

const INQUIRY_TYPE: Record<string, string> = {
  franchise: "가맹문의",
  wholesale: "도매문의",
  support:   "고객지원",
  group_order: "단체복",
  product:   "상품문의",
};

function fmtTimeAgo(iso: string) {
  const diff = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (diff < 60) return "방금 전";
  if (diff < 3600) return `${Math.floor(diff / 60)}분 전`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}시간 전`;
  return `${Math.floor(diff / 86400)}일 전`;
}

const CARD = "rounded-xl border border-[var(--admin-line)] bg-white";

function StatCard({ label, value, unit, sub, href, tone }: {
  label: string; value: number; unit: string; sub?: string; href: string; tone: string;
}) {
  return (
    <Link href={href} className={`${CARD} block p-4 transition-colors hover:border-blue-300`}>
      <p className="flex items-center gap-2 text-[13px] font-semibold text-slate-500">
        <span aria-hidden="true" className={`h-2 w-2 rounded-full ${tone}`} />{label}
      </p>
      <p className="mt-2 text-[28px] font-black leading-none text-slate-900">
        {value.toLocaleString("ko-KR")}<span className="ml-1 text-[14px] font-semibold text-slate-500">{unit}</span>
      </p>
      <p className="mt-2 min-h-4 text-[12px] text-slate-400">{sub}</p>
    </Link>
  );
}

function PanelHead({ title, href }: { title: string; href?: string }) {
  return (
    <div className="flex items-center justify-between border-b border-[var(--admin-line)] px-4 py-3">
      <h2 className="text-[14px] font-bold text-slate-800">{title}</h2>
      {href && <Link href={href} className="text-[12px] font-semibold text-blue-600 hover:underline">전체 보기</Link>}
    </div>
  );
}

/** "2026-12-04" → "12/4 (금)" */
function fmtDay(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return `${m}/${d} (${"일월화수목금토"[new Date(y, m - 1, d).getDay()]})`;
}

function StatsCards({ stats }: { stats: DashStats }) {
  return (
    <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
      <StatCard label="신규 문의 (7일)" value={stats.inquiries.week} unit="건" sub={`전체 ${stats.inquiries.total.toLocaleString("ko-KR")}건`} href="/admin/inquiries" tone="bg-amber-500" />
      <StatCard label="입고예정 (7일)" value={stats.arrival.weekCount} unit="건" href="/admin/arrival" tone="bg-blue-600" />
      <StatCard label="활성 매장" value={stats.stores.active} unit="개" href="/admin/stores" tone="bg-emerald-500" />
      <StatCard label="신규 회원 (7일)" value={stats.members.week} unit="명" sub={`전체 ${stats.members.total.toLocaleString("ko-KR")}명`} href="/admin/members" tone="bg-slate-400" />
    </div>
  );
}

function ArrivalPanel({ list }: { list: NonNullable<DashStats["arrival"]["list"]> }) {
  return (
    <section className={`${CARD} overflow-hidden`}>
      <PanelHead title="입고 예정 (7일)" href="/admin/arrival" />
      {list.length === 0 ? (
        <p className="px-4 py-6 text-center text-[13px] text-slate-400">7일 안에 예정된 입고가 없습니다.</p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {list.map((p, i) => (
            <li key={i} className="flex items-center gap-3 px-4 py-2.5 text-[13px]">
              <span className="w-20 shrink-0 font-semibold text-blue-700">{fmtDay(p.arrival_date)}</span>
              <span className="w-24 shrink-0 truncate text-slate-500">{p.brand}</span>
              <span className="min-w-0 flex-1 truncate text-slate-800">{p.product_name}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function InquiryPanel({ list }: { list: DashStats["recentInquiries"] }) {
  return (
    <section className={`${CARD} overflow-hidden`}>
      <PanelHead title="최근 문의" href="/admin/inquiries" />
      {list.length === 0 ? (
        <p className="px-4 py-6 text-center text-[13px] text-slate-400">최근 문의가 없습니다.</p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {list.map(q => (
            <li key={q.id}>
              <Link href="/admin/inquiries" className="flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-slate-50">
                <span className="shrink-0 rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-bold text-blue-700">{INQUIRY_TYPE[q.type] ?? q.type}</span>
                <span className="min-w-0 flex-1 truncate text-[13px] text-slate-800">{q.title}</span>
                <span className="hidden max-w-32 shrink-0 truncate text-[12px] text-slate-500 sm:inline">{q.name}</span>
                <span className="shrink-0 text-[12px] text-slate-400">{fmtTimeAgo(q.created_at)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

const LS_VISITS = "admin.visits.v1";

// 즐겨찾기·방문 기록이 전혀 없을 때 보여줄 기본 바로가기
const DEFAULT_HREFS = [
  "/admin/arrival",
  "/admin/pass",
  "/admin/main/popups",
  "/admin/marketing-support",
];

const FALLBACK_ICON = (
  <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24">
    <rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" />
    <rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" />
  </svg>
);

// 메뉴에 없는 화면을 즐겨찾기한 경우의 이름
const EXTRA_LABELS: Record<string, string> = {
  "/admin/main/editorial": "기획전 편집",
  "/admin/fix-log": "오류 수정 내역",
  "/admin/stores/analytics": "방문 분석",
  "/admin/members/list": "회원 조회",
  "/notices": "공지사항",
};

function resolve(href: string): { label: string; icon: ReactNode } {
  const leaf = getNavLeafByHref(href) || getNavLeafByHref(href.split("?")[0]);
  const extra = EXTRA_LABELS[href];
  if (extra) return { label: extra, icon: leaf?.icon ?? FALLBACK_ICON };
  if (leaf) return { label: leaf.label, icon: leaf.icon };
  const [path, query = ""] = href.split("?");
  return { label: getRouteLabel(path, query), icon: FALLBACK_ICON };
}

function StarIcon() {
  return (
    <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
      <path d="M9.05 2.93c.3-.92 1.6-.92 1.9 0l1.36 4.18a1 1 0 00.95.69h4.4c.97 0 1.37 1.24.59 1.81l-3.56 2.59a1 1 0 00-.36 1.12l1.36 4.18c.3.92-.76 1.69-1.54 1.12l-3.56-2.59a1 1 0 00-1.18 0l-3.56 2.59c-.78.57-1.84-.2-1.54-1.12l1.36-4.18a1 1 0 00-.36-1.12L2.1 9.61c-.78-.57-.38-1.81.59-1.81h4.4a1 1 0 00.95-.69z" />
    </svg>
  );
}

export default function AdminDashboard() {
  const { favorites, tabs, selectTab } = useAdminUI();
  const [visits, setVisits] = useState<Record<string, number>>({});
  const [stats, setStats] = useState<DashStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [today, setToday] = useState("");

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/dashboard-stats");
      if (res.ok) setStats(await res.json());
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    setToday(new Date().toLocaleDateString("ko-KR", { year: "numeric", month: "long", day: "numeric", weekday: "long" }));
  }, [load]);

  useEffect(() => {
    try {
      const raw = JSON.parse(localStorage.getItem(LS_VISITS) || "{}");
      if (raw && typeof raw === "object") setVisits(raw as Record<string, number>);
    } catch {
      /* noop */
    }
  }, []);

  const favSet = new Set(favorites);

  // 방문 많은 순 (즐겨찾기/대시보드 제외, 메뉴로 해석 가능한 것만)
  const topVisited = Object.entries(visits)
    .filter(([href]) => !favSet.has(href) && href !== "/admin" && getNavLeafByHref(href.split("?")[0]))
    .sort((a, b) => Number(b[1]) - Number(a[1]))
    .map(([href]) => href);

  // 자주 쓰는 메뉴 = 즐겨찾기 우선 + 방문 많은 순으로 최대 8개
  const primaryHrefs = [...favorites, ...topVisited].slice(0, 8);
  const usingDefaults = primaryHrefs.length === 0;
  const cards = (usingDefaults ? DEFAULT_HREFS : primaryHrefs).map((href) => ({
    href,
    ...resolve(href),
    favorite: favSet.has(href),
    count: Number(visits[href.split("?")[0]]) || Number(visits[href]) || 0,
  }));

  const recent = [...tabs].reverse().slice(0, 8);

  return (
    <div className="max-w-7xl">
      <div className="mb-4">
        <h1 className="text-2xl font-bold text-slate-900">대시보드</h1>
        <p className="mt-1 min-h-4 text-sm text-slate-500">{today}</p>
      </div>

      {loading ? (
        <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[...Array(4)].map((_, i) => <div key={i} className={`${CARD} h-28 animate-pulse`} />)}
        </div>
      ) : stats ? (
        <StatsCards stats={stats} />
      ) : (
        <p className={`${CARD} mb-4 px-4 py-3 text-[13px] text-slate-500`}>현황을 불러오지 못했습니다.</p>
      )}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] lg:items-start">
        <div className="space-y-4">
          {stats && <ArrivalPanel list={stats.arrival.list ?? []} />}
          {stats && <InquiryPanel list={stats.recentInquiries} />}
        </div>

        <div className="space-y-4">
          <section className={CARD}>
            <PanelHead title={usingDefaults ? "바로가기" : "자주 쓰는 메뉴"} />
            <div className="grid grid-cols-2 gap-2 p-3">
              {cards.map((card) => (
                <Link key={card.href} href={card.href}
                  className="relative flex min-w-0 flex-col gap-2 rounded-lg border border-[var(--admin-line)] p-3 transition-colors hover:border-blue-300 hover:bg-blue-50">
                  <span className="grid h-9 w-9 place-items-center rounded-lg bg-blue-50 text-blue-600">{card.icon}</span>
                  <span className="flex min-w-0 items-center gap-1.5">
                    <span className="truncate text-[13px] font-semibold text-slate-800">{card.label}</span>
                    {isSuperOnlyHref(card.href) && <SuperBadge />}
                  </span>
                  {card.favorite && <span className="absolute right-2 top-2 text-amber-500"><StarIcon /></span>}
                </Link>
              ))}
            </div>
            {usingDefaults && (
              <p className="px-4 pb-3 text-[12px] leading-relaxed text-slate-400">왼쪽 메뉴의 별표를 누르면 여기에 고정됩니다.</p>
            )}
          </section>

          {recent.length > 0 && (
            <section className={CARD}>
              <PanelHead title="최근 본 페이지" />
              <ul className="divide-y divide-slate-100">
                {recent.map((t) => (
                  <li key={t.href}>
                    <button type="button" onClick={() => selectTab(t.href)}
                      className="flex w-full items-center gap-1.5 px-4 py-2 text-left text-[13px] text-slate-700 transition-colors hover:bg-slate-50 hover:text-blue-700">
                      <span className="truncate">{t.label}</span>
                      {isSuperOnlyHref(t.href) && <SuperBadge />}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
