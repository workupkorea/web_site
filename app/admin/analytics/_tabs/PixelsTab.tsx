"use client";
import { useEffect, useState, useCallback, useMemo } from "react";
import Link from "next/link";
import ExcludedIpCard from "./ExcludedIpCard";
import { kstDate, monthStart } from "@/lib/kst";

interface PixelSetting {
  platform: string;
  pixel_id: string;
  enabled: boolean;
}

function getMonthLabel(offset: number) {
  return monthStart(kstDate(), -offset).slice(0, 7);
}

interface PlatformConfig {
  name: string;
  desc: string;
  idLabel: string;
  idPlaceholder: string;
  guide: string;
  guideUrl: string;
  codePreview: (id: string) => string;
}

const PLATFORMS: Record<string, PlatformConfig> = {
  gtm: {
    name:        "Google Tag Manager",
    desc:        "Meta Pixel, GA4, 네이버, 카카오 등 모든 태그를 하나로 관리. 가장 먼저 설정 권장.",
    idLabel:     "컨테이너 ID",
    idPlaceholder: "GTM-XXXXXXX",
    guide:       "1. tagmanager.google.com 접속 → 계정 생성 → 컨테이너 ID(GTM-XXXXXXX) 복사",
    guideUrl:    "https://tagmanager.google.com",
    codePreview: (id) => `<!-- GTM Head -->\n<script>(function(w,d,s,l,i){w[l]=w[l]||[];...})(window,document,'script','dataLayer','${id}');</script>\n<!-- GTM Body -->\n<noscript><iframe src="https://www.googletagmanager.com/ns.html?id=${id}" ...></noscript>`,
  },
  ga4: {
    name:        "Google Analytics 4",
    desc:        "방문자 수, 페이지뷰, 유입 경로, 기기/지역 분석. GTM을 통해 연동하거나 직접 삽입.",
    idLabel:     "측정 ID",
    idPlaceholder: "G-XXXXXXXXXX",
    guide:       "1. analytics.google.com → 속성 생성 → 데이터 스트림 → 측정 ID(G-XXXXXXXXXX) 복사",
    guideUrl:    "https://analytics.google.com",
    codePreview: (id) => `<script async src="https://www.googletagmanager.com/gtag/js?id=${id}"></script>\n<script>\n  window.dataLayer = window.dataLayer || [];\n  function gtag(){dataLayer.push(arguments);}\n  gtag('js', new Date());\n  gtag('config', '${id}');\n</script>`,
  },
  meta: {
    name:        "Meta Pixel",
    desc:        "Facebook · Instagram 광고 전환 추적. 방문, 문의, 매장찾기 등 오프라인 유도 이벤트 측정.",
    idLabel:     "픽셀 ID",
    idPlaceholder: "123456789012345",
    guide:       "1. business.facebook.com → 이벤트 관리자 → 픽셀 생성 → 픽셀 ID 복사",
    guideUrl:    "https://business.facebook.com/events_manager",
    codePreview: (id) => `<script>\n!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){...};\n  fbq('init', '${id}');\n  fbq('track', 'PageView');\n</script>\n<noscript><img height="1" width="1" src="https://www.facebook.com/tr?id=${id}&ev=PageView"/></noscript>`,
  },
  naver: {
    name:        "Naver 전환추적",
    desc:        "네이버 검색광고(SA) 전환 추적. 네이버 유입 고객의 문의·방문 행동을 측정.",
    idLabel:     "전환추적 ID",
    idPlaceholder: "s_XXXXXXXXXXXXXXXX",
    guide:       "1. searchad.naver.com → 도구 → 전환추적 → 스크립트 생성 → ID 복사",
    guideUrl:    "https://searchad.naver.com",
    codePreview: (id) => `<script type="text/javascript" src="//wcs.naver.net/wcslog.js"></script>\n<script>\nif(!wcs_add) var wcs_add = {};\nwcs_add["wa"] = "${id}";\nif(window.wcs) wcs_do();\n</script>`,
  },
  kakao: {
    name:        "Kakao Pixel",
    desc:        "카카오 모먼트 광고 전환 추적. 카카오 유입 고객의 행동을 측정하고 리타겟팅.",
    idLabel:     "픽셀 트래킹 ID",
    idPlaceholder: "XXXXXXXXXXXXXXXXXX",
    guide:       "1. moment.kakao.com → 픽셀 & SDK → 픽셀 생성 → 트래킹 ID 복사",
    guideUrl:    "https://moment.kakao.com",
    codePreview: (id) => `<script type='text/javascript' charset='UTF-8' src='//t1.kakaocdn.net/kas/static/kp.js'></script>\n<script>kakaoPixel('${id}').pageView();</script>`,
  },
};

// 넓은 화면에서 머리글과 각 줄이 공유하는 열 폭
const ROW = "xl:grid-cols-[minmax(0,1.5fr)_4.5rem_minmax(0,1fr)_3.5rem_4.5rem_6.5rem] xl:gap-3";

export default function PixelSettingsPage() {
  const [settings, setSettings] = useState<Record<string, PixelSetting>>({});
  const [loading, setLoading]   = useState(true);
  const [saving, setSaving]     = useState<string | null>(null);
  const [preview, setPreview]   = useState<string | null>(null);
  const [msg, setMsg]           = useState("");
  const [tableError, setTableError] = useState(false);

  // 회원가입 현황
  interface MemberStats { total: number; active: number; thisMonth: number; byMonth: { month: string; count: number }[] }
  const [memberStats, setMemberStats] = useState<MemberStats>({ total: 0, active: 0, thisMonth: 0, byMonth: [] });
  const [loadingM, setLoadingM] = useState(true);
  useEffect(() => {
    fetch("/api/admin/members/stats")
      .then((r) => r.json())
      .then((d) => { if (d && !d.error) setMemberStats(d); })
      .finally(() => setLoadingM(false));
  }, []);
  const memberChartData = useMemo(() => {
    const months = Array.from({ length: 6 }, (_, i) => getMonthLabel(i)).reverse();
    const byMonthMap = new Map(memberStats.byMonth.map((b) => [b.month, b.count]));
    const byMonth = months.map((m) => ({ month: m, count: byMonthMap.get(m) ?? 0 }));
    const max = Math.max(...byMonth.map((b) => b.count), 1);
    return { byMonth, max };
  }, [memberStats]);

  const showMsg = (t: string) => { setMsg(t); setTimeout(() => setMsg(""), 3000); };

  const load = useCallback(async () => {
    setLoading(true); setTableError(false);
    try {
      const r = await fetch("/api/admin/analytics/pixels");
      if (!r.ok) throw new Error();
      const d = await r.json();
      if (Array.isArray(d)) {
        const map: Record<string, PixelSetting> = {};
        d.forEach((row: PixelSetting) => { map[row.platform] = row; });
        setSettings(map);
      }
    } catch { setTableError(true); }
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  // 각 플랫폼별 로컬 수정값
  const [localIds, setLocalIds]       = useState<Record<string, string>>({});
  const [localEnabled, setLocalEnabled] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const ids: Record<string, string>    = {};
    const en:  Record<string, boolean>   = {};
    Object.entries(settings).forEach(([k, v]) => { ids[k] = v.pixel_id; en[k] = v.enabled; });
    setLocalIds(ids);
    setLocalEnabled(en);
  }, [settings]);

  const save = async (platform: string) => {
    setSaving(platform);
    try {
      await fetch("/api/admin/analytics/pixels", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          platform,
          pixel_id: localIds[platform] ?? "",
          enabled:  localEnabled[platform] ?? false,
        }),
      });
      showMsg(`${PLATFORMS[platform].name} 설정이 저장됐습니다.`);
      load();
    } catch { showMsg("저장 실패. 다시 시도해주세요."); }
    setSaving(null);
  };

  const activeRate = memberStats.total ? `${((memberStats.active / memberStats.total) * 100).toFixed(1)}%` : "";

  return (
    <div className="space-y-3">
      <h2 className="sr-only">픽셀 / 광고 설정</h2>

      {msg && <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm text-emerald-700">{msg}</div>}

      {!loading && tableError && (
        <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-4">
          <p className="mb-1 text-sm font-semibold text-amber-800">pixel_settings 테이블 미설정</p>
          <p className="text-[13px] text-amber-700">Supabase에서 SQL을 실행한 후 사용하세요. ID 값은 로컬에서 입력/미리보기할 수 있습니다.</p>
        </div>
      )}

      {/* 회원 요약 + 월별 추이 */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 xl:grid-cols-4">
        {[
          { label: "전체 회원", value: memberStats.total, note: "" },
          { label: "이번달 신규", value: memberStats.thisMonth, note: "" },
          { label: "활성 회원", value: memberStats.active, note: activeRate },
        ].map((s) => (
          <div key={s.label} className="flex flex-col justify-between gap-2 rounded-xl border border-gray-200 bg-white p-4">
            <p className="text-[13px] font-medium text-gray-500">{s.label}</p>
            <p className="text-2xl font-extrabold text-gray-900">
              {loadingM ? "-" : `${s.value.toLocaleString()}명`}
              {s.note && <span className="ml-2 text-[13px] font-medium text-gray-500">{s.note}</span>}
            </p>
          </div>
        ))}
        <div className="rounded-xl border border-gray-200 bg-white p-4 sm:col-span-3 xl:col-span-1">
          <div className="mb-2 flex items-center justify-between gap-2">
            <h3 className="text-[13px] font-bold text-gray-800">월별 신규 회원 추이</h3>
            <Link href="/admin/members" className="text-[13px] font-semibold text-blue-700 hover:underline">회원 관리</Link>
          </div>
          {loadingM ? (
            <p className="text-[13px] text-gray-500">불러오는 중...</p>
          ) : memberChartData.byMonth.every((b) => b.count === 0) ? (
            <p className="text-[13px] text-gray-500">가입 회원이 없어 데이터가 없습니다.</p>
          ) : (
            <div className="flex h-20 items-end gap-2">
              {memberChartData.byMonth.map(({ month, count }) => (
                <div key={month} className="flex flex-1 flex-col items-center gap-0.5" title={`${month.slice(5)}월 ${count}명`}>
                  <span className="text-[11px] font-bold text-gray-700">{count > 0 ? count : ""}</span>
                  <div className="w-full rounded-t bg-[var(--admin-accent)]" style={{ height: `${Math.max(3, (count / memberChartData.max) * 44)}px` }} />
                  <span className="text-[11px] text-gray-500">{month.slice(5)}월</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* 플랫폼 목록 */}
      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
        <div className={`hidden border-b border-gray-200 bg-gray-50 px-4 py-2.5 text-[12px] font-bold text-gray-500 xl:grid ${ROW}`} aria-hidden="true">
          <span>플랫폼</span><span>상태</span><span>ID 입력</span><span>ON/OFF</span><span>저장</span><span>관리</span>
        </div>
        {Object.entries(PLATFORMS).map(([key, cfg]) => {
          const pixelId   = localIds[key]     ?? "";
          const isEnabled = localEnabled[key] ?? false;
          const isSaving  = saving === key;
          const hasId     = pixelId.trim().length > 0;
          const open      = preview === key;
          const active    = isEnabled && hasId;

          return (
            <div key={key} className="border-b border-gray-200 last:border-b-0">
              <div className={`flex flex-wrap items-center gap-3 px-4 py-3 xl:grid ${ROW} ${open ? "bg-blue-50/40" : ""}`}>
                <div className="w-full min-w-0 xl:w-auto">
                  <h3 className="text-[15px] font-bold text-gray-900">
                    {cfg.name}
                    {key === "gtm" && <span className="ml-2 rounded border border-blue-200 bg-blue-50 px-1.5 py-0.5 text-[11px] font-bold text-blue-700">권장</span>}
                  </h3>
                  <p className="text-[12px] text-gray-500">{cfg.desc}</p>
                </div>
                <span className={`justify-self-start whitespace-nowrap rounded-full px-2.5 py-0.5 text-[12px] font-bold ${active ? "bg-blue-50 text-blue-700" : "bg-gray-100 text-gray-500"}`}>
                  {active ? "활성" : "비활성"}
                </span>
                <input
                  value={pixelId}
                  onChange={e => setLocalIds(p => ({ ...p, [key]: e.target.value }))}
                  aria-label={`${cfg.name} ${cfg.idLabel}`}
                  placeholder={cfg.idPlaceholder}
                  className="min-h-11 w-full min-w-0 flex-1 basis-56 rounded-lg border border-gray-200 bg-white px-3 font-mono text-[13px] focus:border-blue-600 focus:outline-none"
                />
                <button
                  type="button"
                  role="switch"
                  aria-checked={isEnabled}
                  aria-label={`${cfg.name} 사용`}
                  onClick={() => setLocalEnabled(p => ({ ...p, [key]: !p[key] }))}
                  className="flex min-h-11 items-center"
                >
                  <span className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${isEnabled ? "bg-[var(--admin-accent)]" : "bg-gray-300"}`}>
                    <span className={`absolute h-5 w-5 rounded-full bg-white shadow transition-transform ${isEnabled ? "translate-x-[22px]" : "translate-x-0.5"}`} />
                  </span>
                </button>
                <button type="button" onClick={() => save(key)} disabled={isSaving}
                  className="min-h-11 justify-self-start whitespace-nowrap rounded-lg bg-[var(--admin-accent)] px-4 text-[13px] font-bold text-white hover:bg-[var(--admin-accent-hover)] disabled:opacity-50">
                  {isSaving ? "저장 중" : "저장"}
                </button>
                <button type="button" aria-expanded={open} aria-controls={`pixel-${key}`} onClick={() => setPreview(open ? null : key)}
                  className="min-h-11 justify-self-start whitespace-nowrap rounded-lg border border-gray-200 bg-white px-3 text-[13px] font-semibold text-gray-700 hover:border-gray-400">
                  {open ? "닫기" : "가이드·코드"}
                </button>
              </div>
              {open && (
                <div id={`pixel-${key}`} className="grid gap-3 border-t border-gray-200 bg-gray-50 p-4 lg:grid-cols-2">
                  <div className="min-w-0">
                    <h4 className="mb-2 text-[13px] font-bold text-gray-800">설정 가이드</h4>
                    <div className="space-y-2 rounded-lg border border-gray-200 bg-white p-3 text-[13px] text-gray-700">
                      <p>{cfg.guide}</p>
                      <p>2. 위 ID 입력란에 붙여넣고 스위치를 켠 뒤 저장합니다.</p>
                      <a href={cfg.guideUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center font-semibold text-blue-700 hover:underline">관리 페이지 열기</a>
                    </div>
                  </div>
                  <div className="min-w-0">
                    <h4 className="mb-2 text-[13px] font-bold text-gray-800">코드 미리보기</h4>
                    <pre className="whitespace-pre-wrap break-all rounded-lg border border-gray-200 bg-white p-3 font-mono text-[12px] text-gray-700">
                      {cfg.codePreview(pixelId || cfg.idPlaceholder)}
                    </pre>
                    {!hasId && <p className="mt-2 text-[12px] text-amber-700">실제 {cfg.idLabel}를 입력하면 코드가 업데이트됩니다.</p>}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
      <p className="text-[12px] text-gray-500">저장된 ID는 사이트 전체에 자동 적용됩니다.</p>

      <ExcludedIpCard />
    </div>
  );
}
