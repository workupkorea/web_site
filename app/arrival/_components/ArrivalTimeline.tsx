"use client";

import { Fragment, useState, useMemo, useCallback, useEffect, useLayoutEffect, useRef } from "react";
import type { ArrivalProduct, ArrivalStatus } from "@/lib/arrival";
import { parseWjumunItem } from "@/lib/wjumun-name";

// ─── 유틸 ────────────────────────────────────────────────────────────────────
const MONTH_KO = ["1월","2월","3월","4월","5월","6월","7월","8월","9월","10월","11월","12월"];
const DAY_KO   = ["일","월","화","수","목","금","토"];
const WEEKDAY_KO = ["월","화","수","목","금"]; // 캘린더 뷰: 토·일 제외
const DAY_EN   = ["SUN","MON","TUE","WED","THU","FRI","SAT"];

function parseDate(iso: string) {
  if (!iso?.trim()) return null;
  const d = new Date(iso.trim() + "T00:00:00");
  return isNaN(d.getTime()) ? null : d;
}
function fmtDate(iso: string) {
  const d = parseDate(iso);
  if (!d) return { mm:"--", dd:"--", day:"--", dayKo:"", month:"--", full: iso };
  return {
    mm:    String(d.getMonth() + 1).padStart(2, "0"),
    dd:    String(d.getDate()).padStart(2, "0"),
    day:   DAY_EN[d.getDay()],
    dayKo: DAY_KO[d.getDay()],
    month: MONTH_KO[d.getMonth()],
    full:  `${d.getMonth()+1}/${d.getDate()}(${DAY_KO[d.getDay()]})`,
  };
}

const BRAND_BG_HEX: Record<string, string> = {
  "켄타":        "#5b73a3",
  "디트로잇":    "#9a5a5a",
  "GRBD":        "#4f8a68",
  "K-WORKERS":   "#7a6aa8",
  "케이워커스":  "#7a6aa8",
  "덴버":        "#9a5f84",
  "디월트":      "#cbbd78",
  "매드독캠프":  "#3f7468",
  "모디뜨":      "#a8708e",
  "몬스톤":      "#9db6d2",
  "볼컴":        "#a8754a",
  "블랙스미스":  "#7d6247",
  "블랙아머":    "#4a4c5e",
  "유니보스":    "#4f8a94",
  "이글서플라이":"#c1a86a",
  "프레파라트":  "#8aa05a",
};

function brandBgHex(brand: string) {
  return BRAND_BG_HEX[brand] ?? "#edebe8";
}
// 밝은 배경색(노란색 계열)은 어두운 텍스트 사용
const LIGHT_BRANDS = new Set(["디월트", "프레파라트", "이글서플라이", "몬스톤"]);
function brandTextColor(brand: string) {
  return LIGHT_BRANDS.has(brand) ? "#1a1a1a" : "#fff";
}

function stripBrand(name: string, brand: string) {
  if (!brand) return name;
  const esc = (v: string) => v.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  // 표시명(케이워커스)과 원본 상품명 접두(K-WORKERS_)가 달라 둘 다 제거 대상으로 본다
  const names = brand === "케이워커스" ? [brand, "K-WORKERS"] : [brand];
  const prefix = new RegExp(`^(?:${names.map(esc).join("|")})[_\\s]+`, "i");
  const noBrand = name.replace(prefix, "").trim() || name;
  // 제품명 앞의 영문 업체 코드("DVT077_", "GSGSUTS02_")는 언더바까지 비노출
  return noBrand.replace(/^[A-Za-z0-9-]+_+/, "").trim() || noBrand;
}

function fmtPrice(n: number) {
  return n > 0 ? n.toLocaleString("ko-KR") + "원" : "—";
}
function toIsoDate(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
}
// 오늘이 속한 주의 월~금 범위 (주말 제외, 캘린더 뷰와 동일한 기준)
function getThisWeekRange(today: Date) {
  const day = today.getDay(); // 0=일 ~ 6=토
  // 일요일 00:00부터 다음 주(월~금)로 전환 (토요일까지는 해당 주 유지)
  const mondayOffset = day === 0 ? 1 : 1 - day;
  const monday = new Date(today); monday.setDate(today.getDate() + mondayOffset);
  const friday = new Date(monday); friday.setDate(monday.getDate() + 4);
  return { start: toIsoDate(monday), end: toIsoDate(friday), startFmt: fmtDate(toIsoDate(monday)).full, endFmt: fmtDate(toIsoDate(friday)).full };
}
// "10월 셋째주" 형태의 주차 라벨. 표시 중인 주(월~금)의 목요일 기준으로 월/주차를 정하고,
// 주는 일요일 시작(그 달 1일이 속한 주 = 첫째주)으로 센다.
const WEEK_ORDINALS = ["첫째", "둘째", "셋째", "넷째", "다섯째", "여섯째"];
function getWeekLabel(mondayIso: string) {
  const monday = parseDate(mondayIso);
  if (!monday) return "";
  const thu = new Date(monday); thu.setDate(monday.getDate() + 3);
  const firstDow = new Date(thu.getFullYear(), thu.getMonth(), 1).getDay();
  const week = Math.ceil((thu.getDate() + firstDow) / 7);
  return `${thu.getMonth() + 1}월 ${WEEK_ORDINALS[week - 1] ?? ""}주`;
}
// 관리자 등급: "관리자" 또는 "S관리자" (lib/admin-auth.ts 와 동일 기준 — 서버 전용이라 클라이언트에 별도 정의)
const isAdminGrade = (grade?: string) => grade === "관리자" || grade === "S관리자";
function isInWeekRange(iso: string | undefined, range: { start: string; end: string }) {
  if (!iso) return false;
  return iso >= range.start && iso <= range.end;
}
function toMonthKey(iso: string) {
  const d = parseDate(iso);
  if (!d) return "미정";
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}`;
}
const ALL_MONTHS = "all"; // 월 드롭박스의 "전체"
// 한 달씩 보는 화면의 기본 달: 기준 달, 없으면 그다음, 그것도 없으면 마지막 달
function pickMonth(keys: string[], picked: string, base: string) {
  return keys.includes(picked) ? picked : keys.find(k => k >= base) ?? keys[keys.length - 1];
}
function monthKeyLabel(key: string) {
  const [y, m] = key.split("-");
  return `${y}년 ${MONTH_KO[parseInt(m)-1]}`;
}

const STATUS_META: Record<ArrivalStatus, { label: string; cls: string }> = {
  입고완료:   { label: "완료",      cls: "bg-gray-200 text-gray-600" },
  입고예정:   { label: "예정",      cls: "bg-[#1a1a1a] text-white"  },
  입고지연:   { label: "지연",      cls: "bg-amber-100 text-amber-800" },
  일정미정:   { label: "미정",      cls: "bg-gray-200 text-gray-600" },
  대기:       { label: "대기",      cls: "bg-blue-50 text-[#c4430f]" },
  일정미표기: { label: "일정미정",   cls: "bg-gray-100 text-gray-500" },
};

// ─── 이미지 파싱 ─────────────────────────────────────────────────────────────
function parseImages(product: ArrivalProduct): string[] {
  if (!product.image) return [];
  return product.image.split(",").map(s => s.trim()).filter(Boolean);
}

// ─── 이미지 플레이스홀더 ──────────────────────────────────────────────────────
function ProductImage({ product, size = "md" }: { product: ArrivalProduct; size?: "sm" | "md" }) {
  const imgs = parseImages(product);
  const src = imgs[0] ?? `/images/arrival/${product.productCode}.jpg`;
  const [failed, setFailed] = useState(imgs.length === 0);
  const aspectCls = "aspect-square";
  if (failed) {
    return (
      <div className={`w-full ${aspectCls} bg-white flex flex-col items-center justify-center gap-1`}>
        <span className="text-[12px] tracking-widest text-gray-500 font-mono uppercase">{product.productCode}</span>
        <div className="w-6 h-px bg-gray-300" />
        <span className="text-[12px] text-gray-400">이미지 준비중입니다</span>
      </div>
    );
  }
  return (
    <img src={src} alt={product.productName}
      className={`w-full ${aspectCls} object-contain bg-white`}
      loading="lazy" decoding="async"
      onError={() => setFailed(true)} />
  );
}

// ─── 이미지 갤러리 (모달용) ───────────────────────────────────────────────────
function ImageGallery({ product, aspectCls = "aspect-square" }: { product: ArrivalProduct; aspectCls?: string }) {
  const customImages = parseImages(product);
  const fallback = `/images/arrival/${product.productCode}.jpg`;
  const images = customImages.length > 0 ? customImages : [fallback];

  const [index, setIndex] = useState(0);
  const [failedSet, setFailedSet] = useState<Set<number>>(new Set());

  const markFailed = (i: number) => setFailedSet(prev => new Set(prev).add(i));
  const allFailed  = images.every((_, i) => failedSet.has(i));

  const prev = (e: React.MouseEvent) => { e.stopPropagation(); setIndex(i => (i - 1 + images.length) % images.length); };
  const next = (e: React.MouseEvent) => { e.stopPropagation(); setIndex(i => (i + 1) % images.length); };

  if (allFailed) {
    return (
      <div className={`w-full ${aspectCls} bg-white flex flex-col items-center justify-center gap-1 rounded-sm`}>
        <span className="text-[12px] tracking-widest text-gray-500 font-mono uppercase">{product.productCode}</span>
        <div className="w-6 h-px bg-gray-300" />
        <span className="text-[12px] text-gray-400">이미지 준비중입니다</span>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      {/* 메인 이미지 + 양쪽 화살표 */}
      <div className="flex items-center gap-2">
        {/* 왼쪽 화살표 (이미지 바깥) */}
        {images.length > 1 ? (
          <button onClick={prev}
            className="shrink-0 w-9 h-9 bg-white border border-gray-200 hover:border-gray-400 rounded-full flex items-center justify-center text-[23px] text-gray-600 hover:text-[#1a1a1a] shadow-sm transition-all">
            ‹
          </button>
        ) : (
          <div className="shrink-0 w-9" />
        )}

        {/* 이미지 */}
        <div className={`relative flex-1 ${aspectCls} overflow-hidden rounded-sm bg-white`}>
          {!failedSet.has(index) && (
            <img
              key={images[index]}
              src={images[index]}
              alt={`${product.productName} ${index + 1}`}
              className="w-full h-full object-contain"
              decoding="async"
              onError={() => markFailed(index)}
            />
          )}
          {/* 다음 장 미리 받기 */}
          {images.length > 1 && (
            <img src={images[(index + 1) % images.length]} alt="" aria-hidden className="hidden" />
          )}
          {images.length > 1 && (
            <div className="absolute top-2 right-2 bg-black/40 text-white text-[13px] font-semibold px-2 py-0.5 rounded-full">
              {index + 1} / {images.length}
            </div>
          )}
        </div>

        {/* 오른쪽 화살표 (이미지 바깥) */}
        {images.length > 1 ? (
          <button onClick={next}
            className="shrink-0 w-9 h-9 bg-white border border-gray-200 hover:border-gray-400 rounded-full flex items-center justify-center text-[23px] text-gray-600 hover:text-[#1a1a1a] shadow-sm transition-all">
            ›
          </button>
        ) : (
          <div className="shrink-0 w-9" />
        )}
      </div>

      {/* 썸네일 — 큰 정사각 타일로 아래 공간을 채운다(여러 장이면 줄바꿈) */}
      {images.length > 1 && (
        <div className="px-11 pt-1">
          <div className="grid grid-cols-[repeat(auto-fill,minmax(104px,1fr))] gap-2.5">
            {images.map((src, i) => (
              <button key={i} onClick={() => setIndex(i)}
                className={`aspect-square rounded-md border bg-white overflow-hidden transition-all ${i === index ? "border-[#1a1a1a] ring-2 ring-[#1a1a1a]" : "border-gray-200 opacity-55 hover:opacity-90"}`}>
                {!failedSet.has(i) && (
                  <img src={src} alt="" className="w-full h-full object-contain" loading="lazy" decoding="async" onError={() => markFailed(i)} />
                )}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ─── 상품 상세 모달 ───────────────────────────────────────────────────────────
/** 사이즈 표기 간소화: "00M~4XL" → "M-4XL", 바지 "30N~38N" → "30-38" (표시 전용, 원본 데이터는 그대로) */
function fmtSize(raw?: string | null): string {
  if (!raw) return "";
  return raw
    .replace(/\s+/g, "")
    .replace(/~/g, "-")
    .replace(/(^|-)0{1,2}(?=[A-Za-z])/g, "$1") // 앞쪽 "0"/"00" 접두 제거 (00S → S, 0XL → XL)
    .replace(/(\d+)N(?![A-Za-z])/g, "$1"); // 숫자 뒤 N 제거 (30N → 30)
}

// 관리자 전용 — 품번으로 wjumun 상품(색상·사이즈별 재고·가격)을 조회해 보여준다. (서버가 저장된 계정으로 대신 로그인)
type WjumunItemRow = { name: string; tagCode?: string; barcode: string; posCode: string; qty: string; cost: number; supply: number; price: number; stock: number | null; imageUrl: string; adminUrl: string };
// 상품명 "디트로잇 DT6WUAJP126BR4XL 시어 ..." → 제목(품번 토큰 제외) + 컬러(BR) + 사이즈(4XL)로 분해
const WJUMUN_SIZE_ORDER = ["XXS", "XS", "S", "M", "L", "XL", "2XL", "3XL", "4XL", "5XL", "FREE", "F"];
function sizeRank(size: string): number {
  const idx = WJUMUN_SIZE_ORDER.indexOf(size.toUpperCase());
  if (idx >= 0) return idx;
  const n = parseFloat(size);
  return Number.isNaN(n) ? 999 : 100 + n; // 숫자 사이즈(95, 100, 28…)는 오름차순
}
function WjumunItemPopup({ code, onClose }: { code: string; onClose: () => void }) {
  const [items, setItems] = useState<WjumunItemRow[] | null>(null);
  const [searchUrl, setSearchUrl] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    fetch(`/api/admin/wjumun/item?code=${encodeURIComponent(code)}`)
      .then(async r => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error ?? "조회에 실패했습니다.");
        if (alive) { setItems(d.items); setSearchUrl(d.searchUrl); }
      })
      .catch(e => { if (alive) setError(e instanceof Error ? e.message : "조회에 실패했습니다."); });
    return () => { alive = false; };
  }, [code]);

  const won = (n: number) => (n > 0 ? n.toLocaleString("ko-KR") : "—");
  const totalStock = items?.reduce((s, i) => s + (i.stock ?? 0), 0) ?? 0;
  // 컬러별(첫 등장 순) → 작은 사이즈부터 큰 사이즈 순으로 정렬
  const rows = (items ?? []).map(i => ({ ...i, ...parseWjumunItem(i, code) }));
  const colorOrder: string[] = [];
  rows.forEach(r => { if (!colorOrder.includes(r.color)) colorOrder.push(r.color); });
  rows.sort((a, b) => colorOrder.indexOf(a.color) - colorOrder.indexOf(b.color) || sizeRank(a.size) - sizeRank(b.size));
  const productTitle = rows[0]?.title ?? "";

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center p-3 bg-black/50" onClick={e => { e.stopPropagation(); onClose(); }}>
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-3xl max-h-[85vh] flex flex-col" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between px-5 py-3 border-b border-gray-100">
          <div>
            <p className="text-[12px] text-gray-400 font-semibold">wjumun 상품 조회 (관리자)</p>
            <p className="font-mono text-[16px] font-bold text-[#1a1a1a]">{code}</p>
            {productTitle && <p className="text-[13px] text-gray-600">{productTitle}</p>}
          </div>
          <button type="button" onClick={onClose} aria-label="닫기" className="min-w-[44px] min-h-[44px] text-[22px] text-gray-400 hover:text-gray-700">×</button>
        </div>
        <div className="overflow-auto px-5 py-3 flex-1">
          {error && <p className="py-10 text-center text-red-500 text-[14px]">{error}</p>}
          {!error && !items && <p className="py-10 text-center text-gray-400 text-[14px]">wjumun에서 불러오는 중...</p>}
          {items && items.length === 0 && <p className="py-10 text-center text-gray-400 text-[14px]">검색 결과가 없습니다.</p>}
          {items && items.length > 0 && (
            <>
              <p className="text-[13px] text-gray-500 mb-2">{items.length}개 옵션 · 총 재고 <b className="text-gray-800">{totalStock.toLocaleString("ko-KR")}</b></p>
              <table className="w-full text-[13px] border-collapse">
                <thead>
                  <tr className="text-left text-gray-400 border-b border-gray-200">
                    <th className="py-1.5 pr-2 font-semibold">컬러 / 사이즈</th>
                    <th className="py-1.5 pr-2 font-semibold text-right">매입가</th>
                    <th className="py-1.5 pr-2 font-semibold text-right">공급가</th>
                    <th className="py-1.5 pr-2 font-semibold text-right">판매가</th>
                    <th className="py-1.5 font-semibold text-right">재고</th>
                  </tr>
                </thead>
                <tbody>
                  {colorOrder.map(color => {
                    const group = rows.filter(r => r.color === color);
                    return (
                      <Fragment key={color || "none"}>
                        <tr className="bg-gray-50">
                          <td colSpan={5} className="py-1.5 px-2 font-bold text-gray-800">{color || "—"}</td>
                        </tr>
                        {group.map(i => (
                          <tr key={i.barcode || i.name} className={i.stock === 0 ? "border-b border-red-100 bg-red-50 text-red-500" : "border-b border-gray-50"}>
                            <td className="py-1.5 pl-5 pr-2">{i.size || i.name}</td>
                            <td className="py-1.5 pr-2 text-right tabular-nums">{won(i.cost)}</td>
                            <td className="py-1.5 pr-2 text-right tabular-nums">{won(i.supply)}</td>
                            <td className="py-1.5 pr-2 text-right tabular-nums">{won(i.price)}</td>
                            <td className={`py-1.5 text-right tabular-nums font-bold ${i.stock === 0 ? "text-red-500" : ""}`}>{i.stock ?? "—"}</td>
                          </tr>
                        ))}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </>
          )}
        </div>
        {searchUrl && (
          <div className="px-5 py-3 border-t border-gray-100 text-right">
            <a href={searchUrl} target="_blank" rel="noopener noreferrer" className="text-[13px] text-[#c4430f] underline underline-offset-4">wjumun 관리자에서 열기 ↗</a>
          </div>
        )}
      </div>
    </div>
  );
}

function ProductModal({ product, onClose, openOrderLink, isAdmin, loggedIn }: { loggedIn?: boolean; product: ArrivalProduct; onClose: () => void; openOrderLink: (url: string, e: React.MouseEvent) => void; isAdmin?: boolean }) {
  const { full } = fmtDate(product.arrivalDate);
  const chip = statusChip(product.status);
  const won = (n?: number) => (n && n > 0 ? fmtPrice(n) : "—");
  const orderPct = orderRateOf(product);
  const salesPct = salesRateOf(product);
  const specs = [
    ["카테고리", product.category],
    ["구분", loggedIn ? [product.productType, product.newArrivalType].filter(Boolean).join(" / ") : ""],
    ["컬러", (product.color || "").split(",").map(c => c.trim()).filter(Boolean).join(", ")],
    ["사이즈", fmtSize(product.size)],
  ].filter((row): row is [string, string] => !!row[1]);
  const history = product.changeHistory ?? [];
  const [copied, setCopied] = useState(false);
  const [showWjumun, setShowWjumun] = useState(false);

  // 모바일 스와이프 다운으로 닫기
  const startY = useRef(0);
  const onTouchStart = (e: React.TouchEvent) => { startY.current = e.touches[0].clientY; };
  const onTouchEnd   = (e: React.TouchEvent) => {
    if (e.changedTouches[0].clientY - startY.current > 80) onClose();
  };

  function handleShare() {
    const url = `${window.location.origin}/arrival?product=${product.productCode}`;
    navigator.clipboard.writeText(url).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }

  return (
    <div className="fixed inset-0 z-[80] overflow-y-auto bg-black/50 backdrop-blur-sm" onClick={onClose}>
      {isAdmin && showWjumun && product.productCode && (
        <WjumunItemPopup code={product.productCode} onClose={() => setShowWjumun(false)} />
      )}
      <div className="flex min-h-full items-center justify-center p-3 sm:p-6">
      <div
        className="bg-white w-full max-w-[1025px] flex flex-col rounded-2xl overflow-hidden shadow-2xl"
        onClick={e => e.stopPropagation()}
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
      >
        {/* 상단: 공유 · 닫기 */}
        <div className="flex justify-end px-2 pt-1 sm:px-3 sm:pt-2 shrink-0">
          <div className="flex items-center gap-1">
            <button onClick={handleShare} title="링크 공유"
              className="hidden sm:flex h-10 items-center rounded-md px-3 text-[13px] font-semibold text-gray-500 hover:bg-gray-100 hover:text-[#1a1a1a] transition-colors">
              {copied ? <span className="text-[#15803d]">복사됨</span> : <span>공유</span>}
            </button>
            <button onClick={onClose} aria-label="닫기" className="flex h-11 w-11 items-center justify-center rounded-md text-[24px] leading-none text-gray-400 hover:bg-gray-100 hover:text-gray-700">×</button>
          </div>
        </div>

        {/* 본문 (스크롤) */}
        <div className="overflow-y-auto">
          <div className="flex flex-col sm:flex-row gap-0 sm:items-start">
            {/* 이미지 영역 */}
            <div className="w-full sm:w-[520px] shrink-0">
              <div className="relative px-3 pt-1 pb-1 sm:px-4 sm:pt-4 sm:pb-4">
                <ImageGallery product={product} aspectCls="aspect-square" />
                {isAdmin && product.marketingUsage && (
                  <span className="sm:hidden absolute top-4 left-6 inline-flex items-center gap-1 px-2 py-0.5 bg-orange-500 text-white text-[12px] font-bold rounded-full shadow">
                    마케팅
                  </span>
                )}
              </div>
            </div>

            {/* 정보 영역 — PC·모바일 공통, 목록 카드와 같은 순서 */}
            <div className="flex-1 flex flex-col gap-3 sm:gap-4 px-3 sm:px-4 sm:pr-6 pb-4 sm:pb-6 pt-1 sm:pt-4 min-w-0 sm:border-l sm:border-gray-100">
            <div>
              <div className="mb-2 flex items-center gap-1.5">
                <span className={`rounded px-2 py-1 text-[12px] font-bold leading-none ${chip.cls}`}>{chip.label}</span>
                {product.newArrivalType === "재진행" && <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#ffd700] text-[12px] font-bold leading-none text-[#1a1a1a]" title="재진행 상품">R</span>}
              </div>
              <p className="text-[13px] text-gray-500">
                <span className="uppercase">{product.brand}</span> ·{" "}
                {isAdmin && product.productCode ? (
                  // 관리자 전용: 누르면 wjumun 상품(재고·가격)을 서버에서 조회해 팝업으로 표시
                  <button type="button" onClick={() => setShowWjumun(true)} title="wjumun에서 이 품번 조회"
                    className="min-h-[44px] font-mono underline decoration-dotted underline-offset-4 hover:text-[#c4430f]">
                    {product.productCode}
                  </button>
                ) : (
                  <span className="font-mono">{product.productCode}</span>
                )}
              </p>
              <h2 className="mt-1 text-[19px] sm:text-[24px] font-bold leading-snug text-[#1a1a1a] break-keep">{stripBrand(product.productName, product.brand)}</h2>
            </div>

            <div className="flex items-end justify-between gap-3 border-y border-gray-200 py-3">
              <div>
                <p className="text-[12px] text-gray-500">입고일</p>
                <p className={`text-[17px] font-semibold ${product.status === "입고예정" ? "text-[#c4430f]" : "text-[#1a1a1a]"}`}>{full || "—"}</p>
              </div>
              <div className="text-right">
                <p className="text-[12px] text-gray-500">판매가</p>
                <p className="text-[22px] font-bold text-[#1a1a1a]">{won(product.price)}</p>
              </div>
            </div>

            {specs.length > 0 && (
              <dl className="grid grid-cols-[72px_1fr] gap-x-3 gap-y-2 text-[14px]">
                {specs.map(([label, value]) => (
                  <div key={label} className="contents">
                    <dt className="text-gray-500">{label}</dt>
                    <dd className="text-[#1a1a1a]">{value}</dd>
                  </div>
                ))}
              </dl>
            )}

            {/* 같은 품번을 W주문에서 찾는다: 관리자 모드는 관리자 상품목록, 대리점 모드는 new_shop */}
            {product.productCode && (() => {
              const q = encodeURIComponent(product.productCode);
              const url = isAdmin
                ? `https://wjumun.com/admin/shop/item_list.php?ius=&fmDt=&toDt=&search_field1=it_tag_code&search_word1=${q}`
                : `https://wjumun.com/new_shop/list.php?brand=&search_word_1=${q}&search_word_2=`;
              return (
                <div className="relative">
                  <a href={url} target="_blank" rel="noopener noreferrer" onClick={e => openOrderLink(url, e)}
                    className="flex min-h-[48px] w-full items-center justify-center rounded-md bg-[#e5541b] text-[15px] font-bold text-white transition-colors hover:bg-[#c4430f]">
                    W주문에서 제품 보기
                  </a>
                  {/* 관리자 모드: 안내 문구는 버튼 안 오른쪽 i 아이콘에 접어 둔다 (자리를 차지하지 않게) */}
                  {isAdmin && (
                    <span className="group absolute right-3 top-1/2 -translate-y-1/2">
                      {/* 마우스를 올리면 보이고, 손가락으로는 누르면(포커스) 보인다 */}
                      <button type="button" aria-label="W주문에 로그인한 상태에서만 확인할 수 있습니다." className="relative flex h-5 w-5 items-center justify-center rounded-full border border-white/80 text-[12px] font-bold leading-none text-white after:absolute after:-inset-3">i</button>
                      <span role="tooltip" className="pointer-events-none invisible absolute bottom-full right-0 z-10 mb-3 w-max max-w-[260px] rounded-md bg-[#303236] px-3 py-2 text-[12px] text-white opacity-0 shadow-lg transition-opacity group-hover:visible group-hover:opacity-100 group-focus-within:visible group-focus-within:opacity-100">W주문에 로그인한 상태에서만 확인할 수 있습니다.</span>
                    </span>
                  )}
                  {!isAdmin && <p className="mt-1.5 text-center text-[12px] text-gray-500">W주문에 로그인한 상태에서만 확인할 수 있습니다.</p>}
                </div>
              );
            })()}

            {isAdmin && (
              // 3칸 × 2줄 표: 윗줄 원가·공급가·마진율(공급가 기준), 아랫줄 주문율·판매율·재고
              <div className="grid grid-cols-3 gap-px overflow-hidden rounded-lg border border-[#d9d6cf] bg-[#d9d6cf] text-center tabular-nums">
                {([
                  ["원가", won(product.costPrice), "text-[#1a1a1a]"],
                  ["공급가", won(product.supplyPrice), "text-[#1a1a1a]"],
                  ["마진율", product.costPrice && product.supplyPrice ? `${Math.round((1 - product.costPrice / product.supplyPrice) * 100)}%` : "—", "text-[#1a1a1a]"],
                  ["주문율", orderPct != null ? `${orderPct}%` : "—", "text-[#c4430f]"],
                  ["판매율", salesPct != null ? `${salesPct}%` : "—", "text-[#15803d]"],
                  ["재고", product.stockQuantity != null ? product.stockQuantity.toLocaleString("ko-KR") : "—", "text-[#1a1a1a]"],
                ] as const).map(([label, value, cls]) => (
                  <div key={label} className="flex min-w-0 flex-col bg-white">
                    <span className="bg-[#f4f4f2] py-1 text-[12px] text-gray-500">{label}</span>
                    <b className={`break-words px-1 py-2 text-[15px] ${cls}`}>{value}</b>
                  </div>
                ))}
              </div>
            )}

            {product.description && (
              <div>
                <p className="text-[13px] tracking-widest text-gray-400 uppercase font-semibold mb-2">설명</p>
                <p className="text-[15px] text-gray-700 leading-loose whitespace-pre-line">
                  {product.description.replace(/\\n/g, "\n")}
                </p>
              </div>
            )}

            {history.length > 0 && (
              <div>
                <p className="text-[13px] tracking-widest text-gray-400 uppercase font-semibold mb-2">변경 이력</p>
                <div className="space-y-2">
                  {history.slice().reverse().map((h, i) => (
                    <div key={i} className="text-[15px] bg-gray-50 rounded-lg px-3 py-2.5">
                      <div className="flex items-center gap-2 text-gray-600">
                        <span className="line-through">{h.previousDate}</span>
                        <span className="text-gray-400">→</span>
                        <span className="font-semibold text-[#1a1a1a]">{h.newDate}</span>
                      </div>
                      <p className="text-gray-600 mt-1">{h.reason}</p>
                      <p className="text-[13px] text-gray-400 mt-1">{new Date(h.changedAt).toLocaleString("ko-KR")}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
          </div>
        </div>
      </div>
      </div>
    </div>
  );
}

// ─── 타입 ─────────────────────────────────────────────────────────────────────
type ViewMode  = "grid" | "calendar" | "timeline" | "gantt";
// 사이즈 문자열("S/M/L", "95,100,105" 등)을 낱개 사이즈로 분리
// 필터용 낱개 사이즈. 표기 간소화와 동일하게 정규화: 00S→S, 0XL→XL, 00F→F, 26N→26
function splitSizes(size?: string | null): string[] {
  return (size ?? "").split(/[\s,/|·~\-]+/)
    .map(t => t.trim().toUpperCase().replace(/^0{1,2}(?=[A-Z])/, "").replace(/^(\d+)N$/, "$1"))
    .filter(Boolean);
}
const SIZE_ORDER = ["XXS", "XS", "S", "M", "L", "XL", "2XL", "XXL", "3XL", "XXXL", "4XL", "FREE", "F"];
// 알파벳 사이즈는 S→XL 순, 숫자 사이즈는 오름차순, 그 외는 가나다순
function compareSize(a: string, b: string): number {
  const ia = SIZE_ORDER.indexOf(a), ib = SIZE_ORDER.indexOf(b);
  if (ia >= 0 || ib >= 0) return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib);
  const na = Number(a), nb = Number(b);
  if (!isNaN(na) && !isNaN(nb)) return na - nb;
  if (!isNaN(na)) return -1;
  if (!isNaN(nb)) return 1;
  return a.localeCompare(b);
}

type GroupMode = "date" | "month" | "category" | "brand";
/** 판매량/주문량 정렬 시 모든 제품을 한 그룹으로 모을 때 쓰는 내부 키 */
const SORTED_GROUP_KEY = "__sorted__";

// ─── 상품 카드 (그리드용) ─────────────────────────────────────────────────────
// 이미지·타임라인·캘린더 뷰가 같은 가로폭을 쓰도록 상단 바와 본문이 공유하는 좌우 여백
const PAGE_X_PAD = "px-3 sm:px-5 lg:px-8";

// 마케팅 체크 시 이미지 하단에 얹는 용도 뱃지 (관리자 전용 — 호출 측에서 showMarketing으로 게이트)
function MarketingBadge({ usage, lifted }: { usage?: string; lifted?: boolean }) {
  if (!usage) return null;
  return (
    <span className={`absolute ${lifted ? "bottom-[22px]" : "bottom-1"} left-1 right-1 z-10 max-w-[calc(100%-8px)] truncate rounded bg-blue-500/95 px-1.5 py-0.5 text-[11px] font-bold leading-none text-white shadow-sm w-fit`} title={usage}>
      {usage}
    </span>
  );
}
/** 현재 목록 전체 기준 주문량·판매량 순위 (관리자 이미지 뷰 전용) */
type SalesRank = { order?: number; sales?: number; total: number };
const rankKey = (p: ArrivalProduct) => `${p.productCode}__${p.arrivalDate || "none"}`;

/** 초도 입고일 기준 경과일 라벨: 입고 후 D+92, 입고 전 D-3, 당일 D+0 (날짜 없으면 빈 값) */
function daysSinceLabel(arrivalDate?: string | null): string {
  const d = arrivalDate ? parseDate(arrivalDate) : null;
  if (!d) return "";
  const t = new Date(); t.setHours(0, 0, 0, 0);
  const a = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const diff = Math.round((t.getTime() - a.getTime()) / 86400000);
  return diff >= 0 ? `D+${diff}` : `D${diff}`;
}

// 카드 위 상태 칩 (이미지·타임라인·캘린더 공통)
function statusChip(status: ArrivalStatus) {
  const meta = STATUS_META[status] ?? STATUS_META["입고예정"];
  if (status === "입고예정") return { label: "입고예정", cls: "bg-[#c4430f] text-white" };
  if (status === "입고완료") return { label: meta.label, cls: "bg-[#15803d] text-white" };
  return meta;
}

function ProductCard({ product, onSelect, showMarketing, showRates, rank, qtyMode, showOrderQty, flat, place }: { place?: number; flat?: boolean; showOrderQty?: boolean; product: ArrivalProduct; onSelect: () => void; showMarketing?: boolean; showRates?: boolean; rank?: SalesRank; qtyMode?: boolean }) {
  const chip = statusChip(product.status);
  const { full } = fmtDate(product.arrivalDate);
  const dLabel = daysSinceLabel(product.arrivalDate);
  const upcoming = product.status === "입고예정";
  // 사이즈 · 컬러를 한 줄로 ("카키,블랙" → "카키, 블랙")
  const colorTxt = (product.color || "").split(",").map(c => c.trim()).filter(Boolean).join(", ");
  const spec = [fmtSize(product.size), colorTxt].filter(Boolean).join(" · ");
  // 갤러리 배지·날짜 색: 완료는 초록, 입고예정은 주황
  const done = product.status === "입고완료";
  const dateCls = done ? "text-[#15803d]" : upcoming ? "text-[#c4430f]" : "text-[#6b645c]";
  return (
    <button onClick={onSelect}
      className={`w-full text-left flex flex-col overflow-hidden bg-white transition-shadow hover:shadow-md ${flat ? "" : "rounded-lg"} ${showMarketing && product.marketingUsage ? "border-2 border-blue-500" : flat ? "" : "border border-[#e7e2d9]"}`}>
      <div className="relative w-full overflow-hidden">
        <ProductImage product={product} size="sm" />
        {/* 좌측 상단: 입고 상태 / 우측 상단: 경과일(관리자)·재진행 표시 */}
        {/* 판매량순·주문량순 정렬 중: 모서리에 순위만 붙이고 "완료" 표시는 뺀다 (1~3위는 주황) */}
        {place !== undefined && (
          <span aria-label={`${place}위`} className={`absolute top-0 left-0 z-10 flex h-9 min-w-9 items-center justify-center rounded-br-lg px-2 text-[16px] font-black leading-none tabular-nums text-white ${place <= 3 ? "bg-[#c4430f]" : "bg-[#1c1917]"}`}>{place}</span>
        )}
        {!(place !== undefined && done) && (
          <span className={`absolute left-2 z-10 rounded px-2.5 py-1.5 text-[12px] font-bold leading-none ${place !== undefined ? "top-11" : "top-2"} ${chip.cls}`}>{chip.label}</span>
        )}
        <div className="absolute top-2 right-2 z-10 flex max-w-[60%] flex-col items-end gap-1">
          {showMarketing && product.marketingUsage && (
            <span className="max-w-full truncate rounded bg-blue-500 px-1.5 py-1 text-[11px] font-bold leading-none text-white shadow-sm" title={product.marketingUsage}>{product.marketingUsage}</span>
          )}
          {showRates && dLabel && <span className="rounded bg-white/90 px-1.5 py-1 text-[11px] font-bold leading-none tabular-nums text-gray-600" title="초도 입고일 기준 경과일">{dLabel}</span>}
          {product.newArrivalType === "재진행" && (
            <span className="w-5 h-5 rounded-full bg-[#ffd700] text-[#1a1a1a] text-[12px] font-bold flex items-center justify-center leading-none shadow" title="재진행 상품">R</span>
          )}
        </div>
      </div>
      <div className="flex w-full flex-1 flex-col gap-1 px-3 pt-3 pb-2.5">
        <p className="truncate text-[12px] text-[#6b645c]">
          <span className="uppercase">{product.brand}</span> · <span className="font-mono">{product.productCode}</span>
        </p>
        {/* 브랜드·제품명·사이즈는 붙여 한 묶음으로. 남는 높이는 아래 날짜·가격 선 위로 간다 */}
        <p className="text-[15px] font-bold leading-[1.35] text-[#1c1917] line-clamp-2 break-keep" title={product.productName}>
          {stripBrand(product.productName, product.brand)}
        </p>
        {spec && <p className="truncate text-[12px] leading-tight text-gray-500" title={spec}>{spec}</p>}
        <div className="mt-auto w-full pt-2">
          <div className="flex w-full items-center justify-between gap-1 border-t border-[#e7e2d9] pt-2">
            <span className="whitespace-nowrap text-[12px] text-[#6b645c]">{done ? "입고일" : "입고예정"}</span>
            <span className={`whitespace-nowrap text-[13px] font-bold ${dateCls}`}>{product.arrivalDate ? full : "미정"}</span>
          </div>
          {product.price > 0 && (
            <p className="mt-1 flex w-full items-center justify-between gap-1">
              <span className="whitespace-nowrap text-[12px] text-[#6b645c]">판매가</span>
              <span className="whitespace-nowrap text-[15px] font-bold text-[#1c1917]">{fmtPrice(product.price)}</span>
            </p>
          )}
        </div>
      </div>
      {/* 관리자 전용: 손님용 정보와 구분되는 옅은 칸 (원가·경과일 / 주문율·판매율·재고) */}
      {showRates && (() => {
        const o = orderRateOf(product);
        const sr = salesRateOf(product);
        const stock = product.stockQuantity;
        const dash = "—";
        const num = (n?: number | null) => (n != null && n > 0 ? n.toLocaleString("ko-KR") : dash);
        // 타임라인: 제목 / 수량 / 비율 3줄 표. 재고는 비율 칸을 비운다
        if (showOrderQty) {
          const cols = [
            ["주문", num(product.orderQuantity), o != null ? `${o}%` : dash, "text-[#c4430f]"],
            ["판매", num(product.salesQuantity), sr != null ? `${sr}%` : dash, "text-[#15803d]"],
            ["재고", stock != null ? stock.toLocaleString("ko-KR") : dash, "", ""],
          ] as const;
          return (
            <div className="grid w-full grid-cols-3 divide-x divide-[#d9d6cf] border-t border-gray-200 bg-[#f4f4f2] py-1.5 text-center text-[11px] leading-tight tabular-nums">
              {cols.map(([label, qty, rate, cls]) => (
                <span key={label} className="flex flex-col gap-0.5">
                  <span className="text-gray-500">{label}</span>
                  <b className="text-[12px] font-bold text-[#1a1a1a]">{qty}</b>
                  <b className={`text-[12px] font-bold ${cls}`}>{rate || "\u00a0"}</b>
                </span>
              ))}
            </div>
          );
        }
        return (
          <div className="w-full border-t border-gray-200 bg-[#f4f4f2] px-2.5 py-1.5 text-[11px] leading-tight tabular-nums">
            <div className="grid grid-cols-3 items-center text-center text-gray-500">
              <span className="whitespace-nowrap">
                {rank?.order !== undefined && <>순위 <b className="font-bold text-[#c4430f]">{rank.order}</b></>}
              </span>
              <span className="whitespace-nowrap">
                {rank?.sales !== undefined && <>순위 <b className="font-bold text-[#15803d]">{rank.sales}</b></>}
              </span>
              <span className="whitespace-nowrap">원가 <b className="font-semibold text-gray-700">{num(product.costPrice)}</b></span>
            </div>
            <div className="mt-1 grid grid-cols-3 border-t border-gray-200 pt-1 text-center">
              {/* 판매량순·주문량순 정렬 중에는 비율(%) 대신 주문·판매 수량을 표기 */}
              <span className="flex flex-col items-center gap-0.5 text-gray-500">{qtyMode ? "주문량" : "주문율"} <b className="font-bold text-[#c4430f]">{qtyMode ? num(product.orderQuantity) : o != null ? `${o}%` : dash}</b></span>
              <span className="flex flex-col items-center gap-0.5 text-gray-500">{qtyMode ? "판매량" : "판매율"} <b className="font-bold text-[#15803d]">{qtyMode ? num(product.salesQuantity) : sr != null ? `${sr}%` : dash}</b></span>
              <span className="flex flex-col items-center gap-0.5 text-gray-500">재고 <b className="font-bold text-[#1a1a1a]">{stock != null ? stock.toLocaleString("ko-KR") : dash}</b></span>
            </div>
          </div>
        );
      })()}
    </button>
  );
}

const GRID_COLS = "grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3 sm:gap-4";

// ─── 브랜드 카탈로그 URL 매핑 ────────────────────────────────────────────────
const BRAND_CATALOG_SLUGS: Record<string, string> = {
  "켄타":      "kenta",
  "블랙아머":  "black-armor",
  "블랙스미스":"black-smith",
  "덴버":      "denver",
  "디트로잇":  "detroit",
  "디월트":    "dewalt",
  "이글서플라이": "eagle-supply",
  "GRBD":      "grbd",
  "K-WORKERS": "k-workers",
  "케이워커스": "k-workers",
  "매드독캠프":"maddog",
  "몬스톤":    "monston",
  "유니보스":  "uniboss",
  "볼컴":      "volcom",
};

function getBrandCatalogUrl(brand: string): string | null {
  const slug = BRAND_CATALOG_SLUGS[brand];
  return slug ? `/brands/${slug}/catalog` : null;
}

function BrandCatalogLink({ brand }: { brand: string }) {
  const url = getBrandCatalogUrl(brand);
  if (!url) return null;
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      onClick={e => e.stopPropagation()}
      className="inline-flex items-center gap-1.5 text-[13px] text-[#1a1a1a] bg-gray-100 hover:bg-[#1a1a1a] hover:text-white border border-gray-300 hover:border-[#1a1a1a] rounded-md px-3 py-1 transition-all ml-2 font-semibold shrink-0"
      title={`${brand} 카탈로그 보기`}
    >
      카탈로그
      <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>
        <polyline points="15 3 21 3 21 9"/>
        <line x1="10" y1="14" x2="21" y2="3"/>
      </svg>
    </a>
  );
}

// ─── 그룹 헤더 ───────────────────────────────────────────────────────────────
function GroupHeader({ groupKey, groupMode, count, sortLabel }: { groupKey: string; groupMode: GroupMode; count: number; sortLabel?: string }) {
  if (groupKey === SORTED_GROUP_KEY) {
    return (
      <div className="flex items-baseline gap-3 mb-4">
        <span className="text-[21px] font-black text-[#1a1a1a] tracking-tight leading-none">전체 {sortLabel}</span>
        <span className="text-[14px] text-gray-500 font-medium">{count}개</span>
      </div>
    );
  }
  if (groupMode === "date") {
    const { mm, dd, day, month } = fmtDate(groupKey);
    return (
      <div className="flex items-baseline gap-3 mb-4">
        <div className="flex items-baseline gap-1.5">
          <span className="text-[23px] font-black text-[#1a1a1a] tracking-tighter leading-none">{mm}.{dd}</span>
          <span className="text-[14px] tracking-[0.12em] text-gray-600 uppercase font-semibold">{day}</span>
          <span className="text-[14px] text-gray-500">{month}</span>
        </div>
        <span className="text-[14px] text-gray-500 font-medium">{count}개</span>
      </div>
    );
  }
  if (groupMode === "month") {
    const label = groupKey === "미정" ? "일정 미정" : monthKeyLabel(groupKey);
    return (
      <div className="flex items-baseline justify-between gap-3 mb-4 border-b border-gray-200 pb-3">
        <span className="text-[20px] sm:text-[22px] font-bold text-[#1a1a1a] tracking-tight leading-none">{label}</span>
        <span className="text-[14px] text-gray-500">{count}개 상품</span>
      </div>
    );
  }
  return (
    <div className="flex items-center gap-3 mb-4">
      <span className="text-[19px] font-black text-[#1a1a1a] tracking-tight leading-none uppercase">{groupKey || "미분류"}</span>
      {groupMode === "brand" && groupKey && groupKey !== "미분류" && <BrandCatalogLink brand={groupKey} />}
      <span className="text-[14px] text-gray-500 font-medium ml-auto">{count}개</span>
    </div>
  );
}

// 한 달 안의 상품을 주차(월~일)별로 나눈다. 1주차는 1일이 속한 주.
function splitByWeek(items: ArrivalProduct[]) {
  const weeks = new Map<number, ArrivalProduct[]>();
  for (const p of items) {
    const d = parseDate(p.arrivalDate);
    const week = d ? Math.ceil((d.getDate() + ((new Date(d.getFullYear(), d.getMonth(), 1).getDay() + 6) % 7)) / 7) : 0;
    if (!weeks.has(week)) weeks.set(week, []);
    weeks.get(week)!.push(p);
  }
  return [...weeks.entries()].sort(([a], [b]) => a - b)
    .map(([week, list]) => ({ week, items: [...list].sort((a, b) => (a.arrivalDate || "").localeCompare(b.arrivalDate || "")) }));
}

const SECTION_TITLE_CLS = "text-[20px] sm:text-[26px] font-bold leading-tight tracking-tight text-[#1c1917]";

// 주차·브랜드 제목이 함께 쓰는 줄: 제목 · (상태) · 정렬 버튼 · 오른쪽 끝 개수
function SectionHeader({ title, action, count, children }: { title: React.ReactNode; action?: React.ReactNode; count: number; children?: React.ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-center gap-x-2 sm:gap-x-3 gap-y-1 border-b border-[#1c1917] pb-2.5">
      {title}
      {action && <span className="flex items-center">{action}</span>}
      <span className="ml-auto flex items-center gap-2 sm:gap-3">
        {children}
        <span className="text-[13px] font-semibold text-[#6b645c]">{count}개<span className="max-sm:hidden"> 상품</span></span>
      </span>
    </div>
  );
}

function WeekHeader({ monthKey, week, items, action }: { monthKey: string; week: number; items: ArrivalProduct[]; action?: React.ReactNode }) {
  let title = "일정 미정";
  if (week > 0) {
    const [y, m] = monthKey.split("-").map(Number);
    const offset = (new Date(y, m - 1, 1).getDay() + 6) % 7;
    // 월~일 실제 날짜. 달을 넘기는 주에만 끝 날짜에도 월을 붙인다
    const start = new Date(y, m - 1, (week - 1) * 7 - offset + 1);
    const end = new Date(y, m - 1, week * 7 - offset);
    const endText = start.getMonth() === end.getMonth() ? `${end.getDate()}` : `${end.getMonth() + 1}/${end.getDate()}`;
    title = `${week}주차 · ${start.getMonth() + 1}/${start.getDate()} - ${endText}`;
  }
  const doneCount = items.filter(p => p.status === "입고완료").length;
  // 전부 입고된 주는 따로 표시하지 않는다
  const state = week === 0 || doneCount === items.length ? null
    : doneCount === 0 ? { label: "입고 예정", cls: "text-[#c4430f]" }
    : { label: "진행중", cls: "text-[#c4430f]" };
  return (
    <SectionHeader count={items.length} action={action}
      title={<h2 className={SECTION_TITLE_CLS}>{title}</h2>}>
      {state && <span className={`text-[13px] font-bold ${state.cls}`}>{state.label}</span>}
    </SectionHeader>
  );
}

// ─── 그리드 뷰 ───────────────────────────────────────────────────────────────
function GridView({ grouped, groupMode, onSelect, showMarketing, showRates, ranks, sortLabel, qtyMode, headerAction }: {
  headerAction?: React.ReactNode; grouped: [string, ArrivalProduct[]][]; groupMode: GroupMode; onSelect: (p: ArrivalProduct) => void; showMarketing?: boolean; showRates?: boolean;
  ranks?: Map<string, SalesRank>; sortLabel?: string; qtyMode?: boolean;
}) {
  const collapsible = (groupMode === "category" || groupMode === "brand") && !grouped.some(([k]) => k === SORTED_GROUP_KEY);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const toggle = (key: string) =>
    setCollapsed(prev => { const n = new Set(prev); n.has(key) ? n.delete(key) : n.add(key); return n; });

  return (
    <div>
      {grouped.map(([key, items], gi) => {
        const isCollapsed = collapsible && collapsed.has(key);
        const card = (p: ArrivalProduct, i: number) => <ProductCard key={`${p.productCode}_${p.arrivalDate || "none"}_${i}`} product={p} onSelect={() => onSelect(p)} showMarketing={showMarketing} showRates={showRates} rank={ranks?.get(rankKey(p))} qtyMode={qtyMode} place={key === SORTED_GROUP_KEY ? i + 1 : undefined} />;
        // 월별 보기는 주차 제목을 달아 나눈다 (id 는 월 단위 그대로 — 모바일 월 바로가기가 쓴다)
        if (groupMode === "month" && key !== SORTED_GROUP_KEY) {
          return (
            <div key={key} id={`group-${key}`} style={{ scrollMarginTop: "calc(var(--arrival-topbar-h, 90px) + var(--wu-header-h, 0px))" }}>
              {splitByWeek(items).map(({ week, items: weekItems }, wi) => (
                <section key={week} className="pt-6 pb-4">
                  <WeekHeader monthKey={key} week={week} items={weekItems} action={gi === 0 && wi === 0 ? headerAction : undefined} />
                  <div className={GRID_COLS}>{weekItems.map(card)}</div>
                </section>
              ))}
            </div>
          );
        }
        return (
          <div key={key} id={`group-${key}`} className="pt-6 pb-4" style={{ scrollMarginTop: "calc(var(--arrival-topbar-h, 90px) + var(--wu-header-h, 0px))" }}>
            {collapsible ? (
              <SectionHeader count={items.length} action={gi === 0 ? headerAction : undefined}
                title={(
                  <h2 className={SECTION_TITLE_CLS}>
                    <button type="button" onClick={() => toggle(key)} aria-expanded={!isCollapsed} title={isCollapsed ? "펼치기" : "접기"}
                      className="relative flex items-center gap-1.5 text-left uppercase after:absolute after:inset-x-0 after:-inset-y-2">
                      {key || "미분류"}
                      {isCollapsed && <span aria-hidden="true" className="text-[13px] text-gray-400">▼</span>}
                    </button>
                  </h2>
                )}>
                {groupMode === "brand" && key && key !== "미분류" && <BrandCatalogLink brand={key} />}
              </SectionHeader>
            ) : (
              <GroupHeader groupKey={key} groupMode={groupMode} count={items.length} sortLabel={sortLabel} />
            )}
            {!isCollapsed && (
              <div className={GRID_COLS}>
                {items.map(card)}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
function MiniThumb({ product, fit = "cover" }: { product: ArrivalProduct; fit?: "cover" | "contain" }) {
  const images = parseImages(product);
  const src = images[0] ?? (product.image ? product.image : null);
  const [failed, setFailed] = useState(!src);

  if (failed || !src) {
    return (
      <div className="absolute inset-0 flex items-center justify-center px-1">
        <span className="text-[9px] text-gray-400 text-center leading-tight">이미지 준비중입니다</span>
      </div>
    );
  }
  return (
    <img src={src} alt={product.productName}
      className={`absolute inset-0 w-full h-full ${fit === "contain" ? "object-contain" : "object-cover"}`}
      loading="lazy" decoding="async"
      onError={() => setFailed(true)} />
  );
}

// ─── PDF 생성 ─────────────────────────────────────────────────────────────────
// A4 가로 기준 높이 추정값 (mm)
const PDF_COL_W_MM   = 281 / 7;          // 열 너비 ≈ 40mm
const PDF_IMG_MM     = 40;               // 이미지 고정 높이 (CSS .pi-img height와 동일)
const PDF_PRODUCT_MM = PDF_IMG_MM + 22;  // 이미지 40mm + 텍스트·여유 22mm = 62mm
const PDF_THEAD_MM   = 20;                // 월 제목 + 요일 헤더
const PDF_PAGE_MM    = 210 - 12;          // A4 가로 사용 가능 높이 (상하 마진 6mm×2)
const PDF_CONTENT_MM = PDF_PAGE_MM - PDF_THEAD_MM; // 178mm

function pdfWeekHeightMM(
  week: (number | null)[],
  dateMap: Map<string, ArrivalProduct[]>,
  year: number,
  month: number
): number {
  let max = 0;
  for (const day of week) {
    if (!day) continue;
    const key = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    const cnt = dateMap.get(key)?.length ?? 0;
    if (cnt > max) max = cnt;
  }
  return Math.max(max * PDF_PRODUCT_MM + 4, 14);
}

function buildCalendarPDF(
  products: ArrivalProduct[],
  dateMap: Map<string, ArrivalProduct[]>,
  months: { year: number; month: number }[],
  allDates: string[]
) {
  let isFirstTable = true;
  const monthsHTML = months.map(({ year, month }) => {
    const monthTotal = allDates.filter(d => {
      const dd = parseDate(d);
      return dd && dd.getFullYear() === year && dd.getMonth() === month;
    }).reduce((sum, d) => sum + (dateMap.get(d)?.length ?? 0), 0);
    if (monthTotal === 0) return "";

    const firstDay    = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: (number | null)[] = [
      ...Array(firstDay).fill(null),
      ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
    ];
    while (cells.length % 7 !== 0) cells.push(null);

    // 주 단위로 분할 + 입고 없는 주 제거
    const allWeeks: (number | null)[][] = [];
    for (let i = 0; i < cells.length; i += 7) allWeeks.push(cells.slice(i, i + 7));
    const weeks = allWeeks.filter(week =>
      week.some(day => {
        if (!day) return false;
        const k = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
        return (dateMap.get(k)?.length ?? 0) > 0;
      })
    );

    // 추정 높이 기반으로 청크 분리 (각 청크 = 독립 테이블 + 헤더)
    const chunks: (number | null)[][][] = [];
    let curChunk: (number | null)[][] = [];
    let curH = 0;
    for (const week of weeks) {
      const wh = pdfWeekHeightMM(week, dateMap, year, month);
      if (curH + wh > PDF_CONTENT_MM && curChunk.length > 0) {
        chunks.push(curChunk);
        curChunk = [];
        curH = 0;
      }
      curChunk.push(week);
      curH += wh;
    }
    if (curChunk.length > 0) chunks.push(curChunk);

    const dayHeaderCells = DAY_KO.map(d => `<th class="dh">${d}</th>`).join("");
    const theadHTML = `<thead>
      <tr><td colspan="7" class="mh-cell">
        <span class="mt">WORKUP — ${year}. ${MONTH_KO[month]}</span>
        <span class="mc">${monthTotal}개 상품</span>
      </td></tr>
      <tr>${dayHeaderCells}</tr>
    </thead>`;

    return chunks.map(chunk => {
      const weeksHTML = chunk.map(week => {
        const tds = week.map(day => {
          if (!day) return `<td class="ec"></td>`;
          const isoKey   = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
          const items    = dateMap.get(isoKey) ?? [];
          const done     = items.length > 0 && items.every(p => p.status === "입고완료");
          const itemsHTML = items.map(p => {
            const imgSrc      = parseImages(p)[0] ?? "";
            const statusLabel = STATUS_META[p.status]?.label ?? "";
            const statusCls   = p.status === "입고예정" ? "s-upcoming" : p.status === "입고지연" ? "s-delay" : "s-done";
            const bgHex       = brandBgHex(p.brand);
            const pName       = stripBrand(p.productName, p.brand);
            const priceLine   = p.price > 0 ? `판매 ${p.price.toLocaleString("ko-KR")}` : "";
            return `<div class="pi">
              <div class="pi-img">
                ${imgSrc
                  ? `<img class="pimg" src="${imgSrc}" alt="" />`
                  : `<div class="pimg-no"></div>`}
              </div>
              <div class="pi-body">
                <div class="pi-meta">
                  <span class="${statusCls}">${statusLabel}</span>
                  <span class="pbrand" style="background:${bgHex};color:${brandTextColor(p.brand)};">${p.brand}</span>
                </div>
                <p class="pname">${pName}</p>
                ${priceLine ? `<p class="pprice">${priceLine}</p>` : ""}
              </div>
            </div>`;
          }).join("");
          return `<td class="cell${done ? " done" : ""}">
            <span class="dn${items.length === 0 ? " dn-empty" : ""}">${day}</span>
            ${itemsHTML}
          </td>`;
        }).join("");
        return `<tr>${tds}</tr>`;
      }).join("");
      const needsBreak = !isFirstTable;
      isFirstTable = false;
      return `<table class="cg${needsBreak ? " cg-break" : ""}">${theadHTML}<tbody>${weeksHTML}</tbody></table>`;
    }).join("");
  }).filter(Boolean).join("");

  if (!monthsHTML) return null;

  return `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8">
<title>워크업 입고 캘린더</title>
<style>
  @page { size: A4 landscape; margin: 6mm 8mm; }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: -apple-system, 'Helvetica Neue', Arial, sans-serif; background: #fff; color: #1a1a1a; -webkit-print-color-adjust: exact; print-color-adjust: exact; }

  /* 각 페이지 청크를 독립 테이블로 생성 → 헤더(월 제목+요일) 100% 반복 보장 */
  .cg { width: 100%; border-collapse: collapse; table-layout: fixed; }
  .cg-break { page-break-before: always; }
  thead { display: table-header-group; }
  tbody { display: table-row-group; }

  /* 월 제목 행 */
  .mh-cell { padding: 2px 0 5px 0; border-bottom: 1.5px solid #1a1a1a; }
  .mt { font-size: 13px; font-weight: 900; letter-spacing: -0.02em; margin-right: 8px; }
  .mc { font-size: 9px; color: #6b7280; font-weight: 600; }

  /* 요일 헤더 */
  .dh {
    text-align: center;
    font-size: 8px;
    font-weight: 800;
    padding: 3px 2px;
    color: #6b7280;
    border: 1px solid #d1d5db;
    letter-spacing: 0.05em;
    background: #fff;
  }

  /* 주(tr) 단위 잘림 방지 — 각 청크가 이미 독립 테이블이므로 thead 반복과 충돌 없음 */
  tr { page-break-inside: avoid; break-inside: avoid; }

  /* 날짜 셀 */
  .cell {
    padding: 3px 3px 4px;
    vertical-align: top;
    border: 1px solid #d1d5db;
  }
  .ec {
    border: 1px solid #d1d5db;
    min-height: 8mm;
  }

  .dn { display: block; font-size: 10px; font-weight: 900; color: #1a1a1a; margin-bottom: 2px; line-height: 1; }
  .dn-empty { color: #d1d5db; }

  /* 제품 아이템 단위 잘림 방지 */
  .pi { margin-bottom: 3px; page-break-inside: avoid; break-inside: avoid; }
  .pi:last-child { margin-bottom: 0; }
  /* 이미지 컨테이너: 인쇄 모드에서 aspect-ratio 미지원 대비 명시적 고정 높이 사용 */
  .pi-img { width: 100%; height: 40mm; background: #fff; display: flex; align-items: center; justify-content: center; }
  .pi-body { padding: 2px 3px 3px; }

  .pimg     { width: 100%; height: 100%; object-fit: contain; display: block; }
  .pimg-no  { width: 100%; height: 100%; display: block; background: #f3f4f6; }
  .pi-meta    { display: flex; align-items: center; gap: 2px; flex-wrap: wrap; margin-bottom: 1px; }
  .s-upcoming { font-size: 6.5px; font-weight: 700; color: #374151; }
  .s-delay    { font-size: 6.5px; font-weight: 700; color: #b45309; }
  .s-done     { font-size: 6.5px; font-weight: 600; color: #9ca3af; }
  .pbrand     { font-size: 6.5px; font-weight: 700; color: #fff; padding: 1px 3px; border-radius: 2px; }
  .pname    { font-size: 7.5px; font-weight: 700; color: #1a1a1a; line-height: 1.2; }
  .pprice   { font-size: 6.5px; color: #6b7280; margin-top: 1px; }
  .pqty     { font-size: 6.5px; color: #6b7280; }
  .cell.done .pname { color: #9ca3af; }
  .cell.done .dn    { color: #9ca3af; }
</style>
</head>
<body>${monthsHTML}</body>
</html>`;
}

// ─── 캘린더 뷰 ───────────────────────────────────────────────────────────────
function CalendarView({ products, onSelect, showMarketing, thisWeekRange, filterThisWeek, openOrderLink, syncLabel, modeToggle }: {
  /** 상세·요약 전환 버튼 (안내 박스 앞에 놓는다) */
  modeToggle?: React.ReactNode;
  products: ArrivalProduct[]; onSelect: (p: ArrivalProduct) => void; showMarketing?: boolean;
  thisWeekRange?: { start: string; end: string }; filterThisWeek?: boolean;
  openOrderLink: (url: string, e: React.MouseEvent) => void;
  /** 데이터 기준 시각 문구. 첫 번째 월 헤더 우측 끝에 표시 */
  syncLabel?: string;
}) {
  const [isAdmin, setIsAdmin] = useState(false);
  useEffect(() => {
    fetch("/api/member/me")
      .then(r => r.json())
      .then(data => setIsAdmin(isAdminGrade(data?.grade)))
      .catch(() => setIsAdmin(false));
  }, []);

  const today = useMemo(() => { const d = new Date(); d.setHours(0,0,0,0); return d; }, []);
  const thisYear  = today.getFullYear();
  const thisMonth = today.getMonth();

  const dateMap = useMemo(() => {
    const m = new Map<string, ArrivalProduct[]>();
    for (const p of products) {
      const key = p.arrivalDate?.trim();
      if (!key) continue;
      if (!m.has(key)) m.set(key, []);
      m.get(key)!.push(p);
    }
    return m;
  }, [products]);

  // 매장입고일이 비어 있는 품목은 달력에 못 올라가므로 "일정미정" 그룹으로 따로 모은다
  const undated = useMemo(() => products.filter(p => !p.arrivalDate?.trim()), [products]);

  const allDates = Array.from(dateMap.keys()).sort();
  if (allDates.length === 0) return undated.length > 0
    ? <UndatedSection items={undated} onSelect={onSelect} showMarketing={showMarketing} />
    : <div className="py-20 text-center text-gray-400 text-[16px]">표시할 데이터가 없습니다.</div>;

  const minDate = parseDate(allDates[0])!;
  const maxDate = parseDate(allDates[allDates.length-1])!;
  const months: { year: number; month: number }[] = [];
  const cur = new Date(minDate.getFullYear(), minDate.getMonth(), 1);
  const end = new Date(maxDate.getFullYear(), maxDate.getMonth(), 1);
  while (cur <= end) {
    months.push({ year: cur.getFullYear(), month: cur.getMonth() });
    cur.setMonth(cur.getMonth() + 1);
  }

  const isPast = (year: number, month: number) =>
    year < thisYear || (year === thisYear && month < thisMonth);

  const scrollToTodayLine = useCallback(() => {
    const target = months.find(({ year, month }) => !isPast(year, month)) ?? months[months.length - 1];
    if (!target) return;
    const monthId = `cal-month-${target.year}-${target.month}`;
    setTimeout(() => {
      // 모바일/PC 캘린더가 동시에 DOM에 존재할 수 있으므로(반응형으로 하나만 보임),
      // 실제로 화면에 보이는(레이아웃된) 오늘 셀만 골라서 스크롤 대상으로 삼는다.
      const candidates = Array.from(document.querySelectorAll<HTMLElement>("[data-cal-today]"));
      const todayEl = candidates.find(el => el.offsetParent !== null) ?? null;
      if (todayEl) {
        // 날짜가 쓰인 셀의 맨 윗줄(날짜 라인)이 상단 sticky 필터바 바로 아래에 오도록 정확히 스크롤
        const topbarH = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--arrival-topbar-h")) || 64;
        const todayY = todayEl.getBoundingClientRect().top + window.scrollY - topbarH - 8;
        // 월 헤더(월·개수·재입고·클릭 안내)가 상단 바에 가려지지 않도록,
        // 오늘 줄이 월 헤더 바로 아래(약 350px 이내)에 있으면 월 헤더 기준으로 스크롤한다.
        const monthHeaderEl = document.getElementById(monthId);
        const headerY = monthHeaderEl ? monthHeaderEl.getBoundingClientRect().top + window.scrollY - topbarH - 8 : todayY;
        const targetY = todayY - headerY < 350 ? headerY : todayY;
        window.scrollTo({ top: targetY, behavior: "smooth" });
        return;
      }
      document.getElementById(monthId)?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 80);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // "이번주 입고품목"을 해제하면(전체 보기로 전환) 지난 달은 다시 접고, 이번주 라인으로 이동
  const prevFilterThisWeekRef = useRef(filterThisWeek);
  useEffect(() => {
    if (prevFilterThisWeekRef.current === true && filterThisWeek === false) {
      scrollToTodayLine();
    }
    prevFilterThisWeekRef.current = filterThisWeek;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filterThisWeek]);

  // 클릭 안내 + 기준 시각 박스 (이번 달 헤더 또는 접힌 달 줄 오른쪽 끝에 표시)
  const infoBox = (
    <span className="ml-auto flex shrink-0 items-center gap-2">
    {modeToggle}
    {/* 모바일의 기준 시각은 본문 맨 위 "이번주" 줄에 둔다 */}
    <span className="hidden sm:flex items-center divide-x divide-[#e7e2d9] shrink-0 whitespace-nowrap rounded-lg border border-[#e7e2d9] bg-white overflow-hidden">
      {/* 클릭 안내 (PC) + 기준 시각을 한 박스로 묶음 */}
      <span className="hidden sm:flex items-center gap-1.5 px-3 py-1 text-[13px] font-semibold text-[#1c1917] animate-pulse motion-reduce:animate-none">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
        제품을 클릭하면 크게 볼 수 있습니다
      </span>
      {syncLabel && <span className="px-3 py-1 text-[12px] font-normal text-[#6b645c] tabular-nums">{syncLabel}</span>}
    </span>
    </span>
  );
  const shownMonths = months.filter(({ year, month }) =>
    allDates.some(d => { const dd = parseDate(d); return dd && dd.getFullYear() === year && dd.getMonth() === month; }));

  function handlePDF() {
    const html = buildCalendarPDF(products, dateMap, months, allDates);
    if (!html) return;
    const w = window.open("", "_blank", "width=1400,height=900");
    if (!w) { alert("팝업이 차단되었습니다. 팝업 허용 후 다시 시도해주세요."); return; }
    w.document.write(html);
    w.document.close();
    // 이미지 로드 완료 후 인쇄 (최대 6초 대기)
    let printed = false;
    const doPrint = () => { if (!printed) { printed = true; w.focus(); w.print(); } };
    const imgs = Array.from(w.document.images);
    if (imgs.length === 0) { setTimeout(doPrint, 300); return; }
    let loaded = 0;
    const onLoad = () => { if (++loaded >= imgs.length) setTimeout(doPrint, 200); };
    imgs.forEach(img => {
      if (img.complete) onLoad();
      else { img.addEventListener("load", onLoad); img.addEventListener("error", onLoad); }
    });
    setTimeout(doPrint, 6000);
  }

  return (
    <div className="space-y-4">

      {shownMonths.map(({ year, month }, monthIndex) => {
        const monthKey = `${year}-${month}`;
        const past = isPast(year, month);

        const monthDates = allDates.filter(d => {
          const dd = parseDate(d);
          return dd && dd.getFullYear() === year && dd.getMonth() === month;
        });
        const monthTotal = monthDates.reduce((sum, d) => sum + (dateMap.get(d)?.length ?? 0), 0);
        const monthReorder = monthDates.reduce((sum, d) => sum + (dateMap.get(d)?.filter(p => p.newArrivalType === "재진행").length ?? 0), 0);

        // 월요일 시작 기준 오프셋(토·일 제외한 5일 그리드 구성용)
        const firstDay = new Date(year, month, 1).getDay();
        const mondayOffset = (firstDay + 6) % 7;
        const daysInMonth = new Date(year, month+1, 0).getDate();
        const rawCells: (number|null)[] = [...Array(mondayOffset).fill(null), ...Array.from({length:daysInMonth},(_,i)=>i+1)];
        while (rawCells.length % 7 !== 0) rawCells.push(null);
        // 주 단위(월~일 7칸)로 분리한 뒤 토·일(뒤 2칸)을 잘라내 월~금만 사용
        const allWeeks: (number|null)[][] = [];
        for (let i = 0; i < rawCells.length; i += 7) allWeeks.push(rawCells.slice(i, i + 5));
        // 입고 상품이 하나도 없는 주는 숨긴다 (주 안에 하루라도 있으면 그 주는 전체 표시)
        const weeks = allWeeks.filter(week =>
          week.some(day => {
            if (!day) return false;
            const key = `${year}-${String(month+1).padStart(2,"0")}-${String(day).padStart(2,"0")}`;
            return (dateMap.get(key)?.length ?? 0) > 0;
          })
        );
        const cells = allWeeks.flat();

        return (
          <div key={monthKey} id={`cal-month-${year}-${month}`}>
            {/* 월 헤더: [제목] 개수·재입고 …… 도구 */}
            <div className="mb-4 flex flex-wrap items-center gap-x-1.5 sm:gap-x-3 gap-y-2 border-b-2 border-[#1c1917] pt-0.5 sm:pt-3 pb-4">
              <h2 className={`text-[20px] sm:text-[26px] font-black leading-tight tracking-tight text-[#1c1917]`}>{year}년 {MONTH_KO[month]}</h2>
              {monthTotal > 0 && (
                <span className={`inline-flex h-7 shrink-0 items-center rounded-full bg-[#efebe3] px-2 sm:px-3 text-[13px] font-bold leading-none text-[#1c1917]`}>
                  {monthTotal}개
                </span>
              )}
              {monthReorder > 0 && (
                <span className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full bg-[#efebe3] pl-1 pr-2 sm:pr-3 text-[13px] font-bold leading-none text-[#1c1917]">
                  <span className="w-5 h-5 rounded-full bg-[#ffd700] text-[11px] font-bold flex items-center justify-center leading-none">R</span>
                  <span><span className="max-sm:hidden">재입고 </span>{monthReorder}개</span>
                </span>
              )}
              {monthIndex === 0 && infoBox}
            </div>

              <>
                {/* ── 모바일: 날짜별 이미지 카드 (2열) ─────────────────────── */}
                <div className="sm:hidden space-y-5">
                  {allDates
                    .filter(d => { const dd = parseDate(d); return dd && dd.getFullYear() === year && dd.getMonth() === month; })
                    .map(d => {
                      const items = dateMap.get(d) ?? [];
                      const dd = parseDate(d)!;
                      const isToday = year === thisYear && month === thisMonth && dd.getDate() === today.getDate();
                      const isThisWeek = thisWeekRange ? isInWeekRange(d, thisWeekRange) : false;
                      return (
                        <div key={d} data-cal-today={isToday ? "true" : undefined} className={`overflow-hidden rounded-xl border bg-white transition duration-200 hover:-translate-y-1 hover:shadow-lg active:-translate-y-1 active:shadow-lg motion-reduce:transform-none ${isThisWeek ? "border-[#f0cdb8]" : "border-[#e7ddd6]"}`}>
                          <div className={`flex items-baseline gap-2 border-b px-4 py-3 ${isThisWeek ? "border-[#f0cdb8] bg-[#fdf1e9] text-[#c4430f]" : "border-[#e7ddd6] bg-[#f8f7f4] text-[#1c1917]"}`}>
                            <span className="text-[15px] font-bold">{month + 1}/{dd.getDate()}({DAY_KO[dd.getDay()]})</span>
                            <span className="text-[13px] text-[#6b645c]">{items.length}개</span>
                          </div>
                          <div className="grid grid-cols-2">
                            {items.map((p, i) => (
                              <div key={`${p.productCode}_${p.arrivalDate || "none"}_${i}`} className={`flex min-w-0 border-[#eee9e0] ${i % 2 === 0 ? "border-r" : ""} ${i >= 2 ? "border-t" : ""}`}>
                                <ProductCard product={p} onSelect={() => onSelect(p)} showMarketing={showMarketing} flat />
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                </div>

                {/* ── PC: 이미지 + 텍스트 (좌우 스크롤) ──────────────────── */}
                <div className="hidden sm:block overflow-x-auto">
                  <div className="min-w-[600px] space-y-px">
                    {/* 요일 헤더 */}
                    <div className="grid grid-cols-5 gap-px bg-[#e7e2d9] rounded-t-xl overflow-hidden border border-b-0 border-[#e7e2d9]">
                      {WEEKDAY_KO.map(d => (
                        <div key={d} className="bg-white text-center text-[12px] text-[#6b645c] py-2 font-semibold leading-tight">{d}</div>
                      ))}
                    </div>
                    {/* 모든 주 렌더 (데이터 없는 주도 가로라인 표시) */}
                    {weeks.map((week, wi) => (
                      <div key={wi} className={`grid grid-cols-5 gap-px bg-[#e7e2d9] border border-[#e7e2d9] ${wi === weeks.length - 1 ? "rounded-b-xl [&>*:first-child]:rounded-bl-xl [&>*:last-child]:rounded-br-xl" : ""}`}>
                        {week.map((day, di) => {
                          if (!day) return <div key={di} className="bg-[#fbfaf7]" />;
                          const isoKey     = `${year}-${String(month+1).padStart(2,"0")}-${String(day).padStart(2,"0")}`;
                          const items      = dateMap.get(isoKey) ?? [];
                          const hasItems   = items.length > 0;
                          const isToday    = year === thisYear && month === thisMonth && day === today.getDate();
                          const dayKoLabel = DAY_KO[new Date(year, month, day).getDay()];
                          // 오늘 이전 날짜: 점 깜빡임 중지 + 날짜 짙은 회색
                          const isPastDay  = new Date(year, month, day).getTime() < new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
                          return (
                            <div key={di} data-cal-today={isToday ? "true" : undefined} className={`bg-white flex flex-col ${hasItems ? "relative hover:z-10 transition duration-200 hover:-translate-y-1 hover:shadow-lg active:-translate-y-1 active:shadow-lg motion-reduce:transform-none" : ""}`}>
                              {!hasItems && (
                                <div className="flex flex-1 flex-col">
                                  {/* 입고 없는 날: 입고완료처럼 회색 날짜 + 안내 문구 */}
                                  <div className="flex h-9 items-center px-2 border-b border-[#eee9e0] bg-[#fbfaf7]">
                                    <span className="text-[13px] font-bold leading-none whitespace-nowrap text-gray-400">
                                      {month + 1}/{day}
                                      <span className="ml-0.5 font-medium text-gray-300">({dayKoLabel})</span>
                                    </span>
                                  </div>
                                  <p className="pt-3 text-center text-[13px] font-medium text-gray-300">입고 없음</p>
                                </div>
                              )}
                              {hasItems && (
                                <div className="flex flex-1 flex-col">
                                  {/* 날짜 줄: 오늘 이후는 주황 점·날짜, 지난 날은 짙은 회색, 이번 주는 연한 주황 배경 */}
                                  {(() => {
                                    const isThisWeek = thisWeekRange ? isInWeekRange(isoKey, thisWeekRange) : false;
                                    return (
                                      <div className={`flex h-9 items-center gap-1.5 px-2 border-b border-[#eee9e0] ${isThisWeek ? "bg-orange-50" : "bg-[#fbfaf7]"}`}>
                                        {!isToday && (!isPastDay || isThisWeek) && (
                                          <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
                                            {!isPastDay && <span className="absolute inline-flex h-full w-full rounded-full bg-orange-400 opacity-75 animate-ping motion-reduce:hidden" />}
                                            <span className={`relative inline-flex h-2 w-2 rounded-full ${isPastDay ? "bg-gray-400" : "bg-orange-500"}`} />
                                          </span>
                                        )}
                                        <span className={`text-[13px] font-bold leading-none whitespace-nowrap ${isToday ? "rounded-full bg-[#c4430f] px-2 py-1 text-white" : isPastDay ? "text-gray-700" : "text-[#c4430f]"}`}>
                                          {month + 1}/{day} <span className="font-medium">({dayKoLabel})</span>
                                        </span>
                                        <span className="ml-auto text-[12px] text-gray-400">{items.length}개</span>
                                      </div>
                                    );
                                  })()}
                                  <div className="flex flex-col gap-1.5 p-1.5">
                                    {items.map(p => {
                                      const chip = statusChip(p.status);
                                      const colorTxt = (p.color || "").split(",").map(c => c.trim()).filter(Boolean).join(", ");
                                      const spec = [fmtSize(p.size), colorTxt].filter(Boolean).join(" · ");
                                      return (
                                        <button key={`${p.productCode}_${p.arrivalDate || "none"}`} onClick={() => onSelect(p)}
                                          className={`w-full flex flex-col overflow-hidden rounded-lg bg-white text-left transition-shadow hover:shadow-md ${showMarketing && p.marketingUsage ? "border-2 border-blue-500" : "border border-[#e7e2d9]"}`}>
                                          <div className="relative w-full aspect-square overflow-hidden bg-white">
                                            <MiniThumb product={p} fit="contain" />
                                            <div className="absolute top-1.5 left-1.5 z-10 flex items-center gap-1">
                                              <span className={`rounded px-1.5 py-1 text-[11px] font-bold leading-none ${chip.cls}`}>{chip.label}</span>
                                              {p.newArrivalType === "재진행" && <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#ffd700] text-[11px] font-bold leading-none text-[#1c1917]" title="재진행 상품">R</span>}
                                            </div>
                                            {showMarketing && <MarketingBadge usage={p.marketingUsage} />}
                                          </div>
                                          <div className="flex w-full flex-col gap-0.5 border-t border-[#eee9e0] px-2 py-1.5">
                                            <p className="truncate text-[12px] text-[#6b645c]">{p.brand} · <span className="font-mono">{p.productCode}</span></p>
                                            <p className="line-clamp-2 break-keep text-[13px] font-semibold leading-[1.35] text-[#1c1917]" title={p.productName}>
                                              {stripBrand(p.productName, p.brand).replace(/^[A-Za-z][A-Za-z0-9]*_/, "")}
                                            </p>
                                            <p className="truncate text-[12px] leading-tight text-[#6b645c]" title={spec}>{spec}</p>
                                            <p className="h-5 text-right text-[14px] font-bold text-[#1c1917]">{p.price > 0 ? fmtPrice(p.price) : ""}</p>
                                          </div>
                                        </button>
                                      );
                                    })}
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    ))}
                  </div>
                </div>
              </>
          </div>
        );
      })}
      {undated.length > 0 && <UndatedSection items={undated} onSelect={onSelect} showMarketing={showMarketing} />}
    </div>
  );
}

// ─── 캘린더 하단: 매장입고일 미정 그룹 ────────────────────────────────────────
function UndatedSection({ items, onSelect, showMarketing }: {
  items: ArrivalProduct[]; onSelect: (p: ArrivalProduct) => void; showMarketing?: boolean;
}) {
  const [open, setOpen] = useState(false); // 기본은 접힌 상태
  return (
    <div>
      <button type="button" onClick={() => setOpen(o => !o)} aria-expanded={open}
        className="w-full flex items-center gap-3 mb-4 border-b-2 border-[#1c1917] pt-3 pb-4 text-left">
        <span className="text-[20px] sm:text-[26px] font-black leading-tight tracking-tight text-[#1c1917]">일정미정</span>
        <span className="text-[14px] font-bold px-2.5 py-1 rounded-full bg-[#efebe3] text-[#6b645c] leading-none">{items.length}개</span>
        <span className="text-[14px] text-[#6b645c] whitespace-nowrap">{open ? "▲ 접기" : "▼ 펼치기"}</span>
      </button>
      {open && (
        <div className={GRID_COLS}>
          {items.map((p, i) => (
            <ProductCard key={`${p.productCode}_none_${i}`} product={p} onSelect={() => onSelect(p)} showMarketing={showMarketing} />
          ))}
        </div>
      )}
    </div>
  );
}

// ─── 캘린더 요약 보기: 한 달을 한눈에(제품명) + 선택한 날의 상세 ─────────────
const COMPACT_MAX_PER_DAY = 4; // 칸에 보여줄 최대 개수, 넘으면 "+n개"

const shortName = (p: ArrivalProduct) => stripBrand(p.productName, p.brand).replace(/^[A-Za-z][A-Za-z0-9]*_/, "");
const dotCls = (status: ArrivalStatus) => (status === "입고완료" ? "bg-[#15803d]" : "bg-[#c4430f]");

function CompactCalendar({ products, onSelect, modeToggle }: { products: ArrivalProduct[]; onSelect: (p: ArrivalProduct) => void; modeToggle: React.ReactNode }) {
  const todayIso = toIsoDate(new Date());
  const [dateState, setDateState] = useState("");
  const panelRef = useRef<HTMLElement>(null);

  const dateMap = useMemo(() => {
    const m = new Map<string, ArrivalProduct[]>();
    for (const p of products) {
      const key = p.arrivalDate?.trim();
      if (!key || !parseDate(key)) continue;
      if (!m.has(key)) m.set(key, []);
      m.get(key)!.push(p);
    }
    return m;
  }, [products]);
  const undated = useMemo(() => products.filter(p => !p.arrivalDate?.trim()), [products]);
  const allDates = [...dateMap.keys()].sort();

  if (allDates.length === 0) return undated.length > 0
    ? <UndatedSection items={undated} onSelect={onSelect} />
    : <div className="py-20 text-center text-gray-400 text-[16px]">표시할 데이터가 없습니다.</div>;

  const monthKey = allDates[0].slice(0, 7);
  const monthDates = allDates.filter(d => d.startsWith(monthKey));
  const selected = dateState.startsWith(monthKey) ? dateState
    : monthDates.find(d => d >= todayIso) ?? monthDates[monthDates.length - 1];
  const selectedItems = dateMap.get(selected) ?? [];
  const monthItems = monthDates.flatMap(d => dateMap.get(d)!);
  const doneCount = monthItems.filter(p => p.status === "입고완료").length;
  const reorderCount = monthItems.filter(p => p.newArrivalType === "재진행").length;
  const upcoming = allDates.filter(d => d > selected).flatMap(d => dateMap.get(d)!)
    .filter(p => p.status !== "입고완료").slice(0, 5);

  const [year, month] = monthKey.split("-").map(Number);
  const offset = (new Date(year, month - 1, 1).getDay() + 6) % 7;
  const cells: (number | null)[] = [...Array(offset).fill(null), ...Array.from({ length: new Date(year, month, 0).getDate() }, (_, i) => i + 1)];
  while (cells.length % 7 !== 0) cells.push(null);
  const isoOf = (day: number) => `${monthKey}-${String(day).padStart(2, "0")}`;

  const pickDate = (iso: string) => {
    setDateState(iso);
    // 상세 칸이 달력 아래에 놓이는 화면에서는 그 칸으로 내려간다
    if (window.innerWidth < 1280) setTimeout(() => panelRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }), 50);
  };

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-x-1.5 sm:gap-x-3 gap-y-2 border-b-2 border-[#1c1917] pt-0.5 sm:pt-3 pb-4">
        <h2 className="text-[20px] sm:text-[26px] font-black leading-tight tracking-tight text-[#1c1917]">{year}년 {month}월</h2>
        <span className="inline-flex h-7 shrink-0 items-center rounded-full bg-[#efebe3] px-2 sm:px-3 text-[13px] font-bold leading-none text-[#1c1917]">{monthItems.length}개</span>
        {reorderCount > 0 && (
          <span className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full bg-[#efebe3] pl-1 pr-2 sm:pr-3 text-[13px] font-bold leading-none text-[#1c1917]">
            <span className="w-5 h-5 rounded-full bg-[#ffd700] text-[11px] font-bold flex items-center justify-center leading-none">R</span>
            <span><span className="max-sm:hidden">재입고 </span>{reorderCount}개</span>
          </span>
        )}
        <span className="max-sm:hidden ml-auto flex items-center gap-3 text-[13px] font-semibold text-[#1c1917]">
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#15803d]" />완료 {doneCount}</span>
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#c4430f]" />입고예정 {monthItems.length - doneCount}</span>
        </span>
        <span className="max-sm:ml-auto">{modeToggle}</span>
      </div>

      <div className="flex flex-col gap-4 xl:flex-row xl:items-start">
        <div className="min-w-0 flex-1">
          {/* 모바일: 날짜별 한 줄 목록 */}
          <div className="space-y-3 md:hidden">
            {monthDates.map(d => (
              <div key={d} className="overflow-hidden rounded-lg border border-[#e7e2d9] bg-white">
                <p className="flex justify-between border-b border-[#e7e2d9] bg-[#fbfaf7] px-3 py-2 text-[14px] font-bold text-[#1c1917]">
                  {fmtDate(d).full}<span className="font-semibold text-[#6b645c]">{dateMap.get(d)!.length}개</span>
                </p>
                <ul className="divide-y divide-[#eee9e0]">
                  {dateMap.get(d)!.map((p, i) => (
                    <li key={`${p.productCode}_${i}`}>
                      <button type="button" onClick={() => onSelect(p)} className="flex min-h-[52px] w-full items-center gap-2.5 px-3 py-1.5 text-left">
                        <span className="relative h-10 w-10 shrink-0 overflow-hidden rounded border border-[#e7e2d9] bg-white"><MiniThumb product={p} fit="contain" /></span>
                        <span className={`h-2 w-2 shrink-0 rounded-full ${dotCls(p.status)}`} />
                        <span className="line-clamp-2 min-w-0 break-keep text-[14px] font-semibold leading-snug text-[#1c1917]">{shortName(p)}</span>
                        {p.newArrivalType === "재진행" && <span role="img" aria-label="재입고" className="w-5 h-5 shrink-0 rounded-full bg-[#ffd700] text-[11px] font-bold flex items-center justify-center leading-none">R</span>}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          {/* PC: 월 달력 */}
          <div className="hidden overflow-hidden rounded-lg border border-[#e7e2d9] bg-[#e7e2d9] md:block">
            <div className="grid grid-cols-7 gap-px">
              {["월", "화", "수", "목", "금", "토", "일"].map((w, i) => (
                <div key={w} className={`bg-[#fbfaf7] py-2 text-center text-[13px] font-bold ${i === 6 ? "text-[#c4430f]" : "text-[#6b645c]"}`}>{w}</div>
              ))}
              {cells.map((day, i) => {
                if (!day) return <div key={`e${i}`} className="bg-[#fbfaf7]" />;
                const iso = isoOf(day);
                const items = dateMap.get(iso) ?? [];
                const isSel = iso === selected && items.length > 0;
                return (
                  <div key={iso} className={`flex min-h-[112px] min-w-0 flex-col gap-1 bg-white p-1.5 ${isSel ? "ring-2 ring-inset ring-[#1c1917]" : ""}`}>
                    <button type="button" onClick={() => pickDate(iso)} disabled={items.length === 0} aria-pressed={isSel}
                      aria-label={`${month}월 ${day}일 ${items.length}개`} className="flex min-h-[28px] w-full items-center justify-between">
                      <span className={`flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-[13px] font-bold ${isSel ? "bg-[#1c1917] text-white" : iso === todayIso ? "bg-[#c4430f] text-white" : i % 7 === 6 ? "text-[#c4430f]" : "text-[#1c1917]"}`}>{day}</span>
                      {items.length > 0 && <span className="text-[12px] font-bold text-[#6b645c]">{items.length}건</span>}
                    </button>
                    {items.slice(0, COMPACT_MAX_PER_DAY).map((p, n) => (
                      <button key={`${p.productCode}_${n}`} type="button" onClick={() => onSelect(p)} title={p.productName}
                        className={`flex w-full items-center gap-1 rounded-md border p-1 text-left hover:shadow-sm ${p.status === "입고완료" ? "border-[#e7e2d9] bg-[#fbfaf7]" : "border-[#f3d2bd] bg-[#fff6f0]"}`}>
                        <span className="relative hidden h-7 w-7 shrink-0 overflow-hidden rounded bg-white lg:block"><MiniThumb product={p} fit="contain" /></span>
                        <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${dotCls(p.status)}`} />
                        <span className="line-clamp-2 min-w-0 break-all text-[12px] font-semibold leading-tight text-[#1c1917]">{shortName(p)}</span>
                      </button>
                    ))}
                    {items.length > COMPACT_MAX_PER_DAY && (
                      <button type="button" onClick={() => pickDate(iso)} className="rounded py-0.5 text-[12px] font-bold text-[#6b645c] hover:bg-[#efebe3]">+{items.length - COMPACT_MAX_PER_DAY}개 더</button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <aside ref={panelRef} className="hidden shrink-0 rounded-lg border border-[#e7e2d9] bg-white p-4 md:block xl:w-[340px]">
          <div className="mb-3 flex items-end justify-between gap-2 border-b border-[#e7e2d9] pb-3">
            <div>
              <p className="text-[12px] text-[#6b645c]">선택된 입고일</p>
              <p className="text-[18px] font-black text-[#1c1917]">{fmtDate(selected).full}</p>
            </div>
            <span className="rounded bg-[#efebe3] px-2 py-1 text-[12px] font-bold text-[#1c1917]">{selectedItems.length}개 상품</span>
          </div>
          <ul className="grid gap-2 md:grid-cols-2 xl:grid-cols-1">
            {selectedItems.map((p, i) => {
              const chip = statusChip(p.status);
              const spec = [fmtSize(p.size), (p.color || "").split(",").map(c => c.trim()).filter(Boolean).join(", ")].filter(Boolean).join(" · ");
              return (
                <li key={`${p.productCode}_${i}`}>
                  <button type="button" onClick={() => onSelect(p)} className="flex w-full items-center gap-3 rounded-lg border border-[#e7e2d9] p-2 text-left hover:shadow-md">
                    <span className="relative h-16 w-16 shrink-0 overflow-hidden rounded border border-[#e7e2d9] bg-white"><MiniThumb product={p} fit="contain" /></span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-1">
                        <span className="truncate text-[12px] text-[#6b645c]">{p.brand} · {p.productCode}</span>
                        <span className={`shrink-0 rounded px-1.5 py-1 text-[11px] font-bold leading-none ${chip.cls}`}>{chip.label}</span>
                      </span>
                      <span className="mt-1 line-clamp-2 break-keep text-[14px] font-bold leading-snug text-[#1c1917]">{shortName(p)}</span>
                      {spec && <span className="block truncate text-[12px] text-[#6b645c]">{spec}</span>}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          {upcoming.length > 0 && (
            <div className="mt-4 border-t border-[#e7e2d9] pt-3">
              <p className="mb-2 text-[14px] font-bold text-[#1c1917]">다음 입고 예정</p>
              <ul className="space-y-1.5">
                {upcoming.map((p, i) => (
                  <li key={`${p.productCode}_${i}`}>
                    <button type="button" onClick={() => onSelect(p)} className="flex min-h-[40px] w-full items-center justify-between gap-2 rounded-md border border-[#f3d2bd] bg-[#fff6f0] px-2.5 text-left">
                      <span className="truncate text-[13px] font-semibold text-[#1c1917]">{shortName(p)}</span>
                      <span className="shrink-0 text-[13px] font-bold text-[#c4430f]">{fmtDate(p.arrivalDate).full}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </aside>
      </div>

      {undated.length > 0 && <div className="mt-6"><UndatedSection items={undated} onSelect={onSelect} /></div>}
    </div>
  );
}

// 캘린더 상세 ↔ 요약 전환. 고른 방식은 이 브라우저에 기억한다.
function CalendarSection(props: React.ComponentProps<typeof CalendarView>) {
  // 고른 적이 없으면 모바일은 요약, PC는 상세
  const [compact, setCompact] = useState(() => {
    if (typeof window === "undefined") return false;
    const saved = window.localStorage.getItem("arrival-calendar-mode");
    return saved ? saved === "compact" : window.matchMedia("(max-width: 639px)").matches;
  });
  const choose = (next: boolean) => {
    setCompact(next);
    window.localStorage.setItem("arrival-calendar-mode", next ? "compact" : "detail");
  };
  const btn = (on: boolean) => `relative h-7 rounded-full px-2.5 text-[12px] font-bold transition-colors after:absolute after:inset-x-0 after:-inset-y-2 ${on ? "bg-[#1c1917] text-white" : "text-[#6b645c]"}`;
  const toggle = (
    <span role="group" aria-label="캘린더 보기 방식" className="inline-flex shrink-0 gap-0.5 rounded-full border border-[#ddd6cb] bg-white p-0.5">
      <button type="button" onClick={() => choose(false)} aria-pressed={!compact} className={btn(!compact)}>상세</button>
      <button type="button" onClick={() => choose(true)} aria-pressed={compact} className={btn(compact)}>요약</button>
    </span>
  );
  if (!compact) return <CalendarView {...props} modeToggle={toggle} />;
  // 요약 보기는 달력 하나가 한 달이라, "전체"면 달마다 하나씩 그린다
  const monthOf = (p: ArrivalProduct) => (p.arrivalDate?.trim() ? toMonthKey(p.arrivalDate) : "미정");
  const months = [...new Set(props.products.map(monthOf))].filter(m => m !== "미정").sort();
  if (months.length <= 1) return <CompactCalendar products={props.products} onSelect={props.onSelect} modeToggle={toggle} />;
  const undated = props.products.filter(p => monthOf(p) === "미정");
  return (
    <div className="space-y-6">
      {months.map((m, i) => (
        <CompactCalendar key={m} products={props.products.filter(p => monthOf(p) === m)} onSelect={props.onSelect} modeToggle={i === 0 ? toggle : null} />
      ))}
      {undated.length > 0 && <UndatedSection items={undated} onSelect={props.onSelect} />}
    </div>
  );
}

// ─── 간트 뷰 (브랜드 × 날짜 매트릭스) ──────────────────────────────────────
function GanttView({ products, onSelect, showMarketing }: {
  products: ArrivalProduct[]; onSelect: (p: ArrivalProduct) => void; showMarketing?: boolean;
}) {
  const todayIso = useMemo(() => {
    const d = new Date(); d.setHours(0,0,0,0);
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
  }, []);

  // 고유 날짜 목록 (오름차순) & 브랜드 목록 (오름차순)
  const dates  = useMemo(() => Array.from(new Set(products.map(p => p.arrivalDate).filter(Boolean))).sort(), [products]);
  const brands = useMemo(() => Array.from(new Set(products.map(p => p.brand))).sort(), [products]);

  // 셀 조회용 맵 [brand][date] → ArrivalProduct[]
  const cellMap = useMemo(() => {
    const m = new Map<string, Map<string, ArrivalProduct[]>>();
    for (const p of products) {
      if (!p.arrivalDate) continue;
      if (!m.has(p.brand)) m.set(p.brand, new Map());
      const dm = m.get(p.brand)!;
      if (!dm.has(p.arrivalDate)) dm.set(p.arrivalDate, []);
      dm.get(p.arrivalDate)!.push(p);
    }
    return m;
  }, [products]);

  // 날짜 미정 제품
  const undated = useMemo(() => products.filter(p => !p.arrivalDate), [products]);

  if (dates.length === 0) return (
    <div className="py-20 text-center text-gray-400 text-[16px]">표시할 데이터가 없습니다.</div>
  );

  // 날짜 헤더를 월별로 그룹 (colspan용)
  type MonthGroup = { label: string; dates: string[] };
  const monthGroups: MonthGroup[] = [];
  for (const iso of dates) {
    const { mm: m } = fmtDate(iso);
    const d = parseDate(iso)!;
    const label = `${d.getFullYear()}. ${d.getMonth()+1}월`;
    const last = monthGroups[monthGroups.length - 1];
    if (last && last.label === label) last.dates.push(iso);
    else monthGroups.push({ label, dates: [iso] });
  }

  return (
    <div className="overflow-x-auto">
      <table className="border-collapse text-[13px]" style={{ minWidth: `${140 + dates.length * 56}px` }}>
        <thead>
          {/* 월 헤더 */}
          <tr>
            <th className="w-[140px] min-w-[140px] bg-gray-50 border border-gray-200 px-3 py-2 text-left text-[12px] text-gray-400 font-semibold">브랜드</th>
            {monthGroups.map(mg => (
              <th key={mg.label} colSpan={mg.dates.length}
                className="bg-gray-50 border border-gray-200 px-2 py-2 text-center text-[12px] font-bold text-gray-600 whitespace-nowrap">
                {mg.label}
              </th>
            ))}
          </tr>
          {/* 날짜 헤더 */}
          <tr>
            <th className="bg-gray-50 border border-gray-200" />
            {dates.map(iso => {
              const { mm, dd, dayKo } = fmtDate(iso);
              const isToday = iso === todayIso;
              return (
                <th key={iso} className={`border border-gray-200 px-1 py-1.5 text-center whitespace-nowrap w-14 ${isToday ? "bg-red-50" : "bg-white"}`}>
                  <span className={`block text-[13px] font-black ${isToday ? "text-red-500" : "text-gray-700"}`}>{mm}.{dd}</span>
                  <span className={`block text-[11px] font-medium ${isToday ? "text-red-400" : "text-gray-400"}`}>{dayKo}</span>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {brands.map((brand, bi) => {
            const dm = cellMap.get(brand);
            const brandTotal = products.filter(p => p.brand === brand).length;
            return (
              <tr key={brand} className={bi % 2 === 0 ? "bg-white" : "bg-gray-50/60"}>
                {/* 브랜드명 열 */}
                <td className="border border-gray-200 px-3 py-2 font-bold text-gray-700 uppercase whitespace-nowrap sticky left-0 bg-inherit z-10">
                  <span className="block text-[13px] leading-snug">{brand}</span>
                  <span className="block text-[11px] text-gray-400 font-normal">{brandTotal}개</span>
                </td>
                {/* 날짜 셀 */}
                {dates.map(iso => {
                  const ps = dm?.get(iso) ?? [];
                  if (ps.length === 0) {
                    return <td key={iso} className={`border border-gray-100 w-14 ${iso === todayIso ? "bg-red-50/40" : ""}`} />;
                  }
                  const hasMarketing = showMarketing && ps.some(p => p.marketingUsage);
                  const allDone      = ps.every(p => p.status === "입고완료");
                  const cellCls = hasMarketing
                    ? "bg-blue-50 border-blue-200"
                    : allDone
                    ? "bg-gray-100 border-gray-200"
                    : "bg-[#1a1a1a]/5 border-gray-200";
                  const badgeCls = hasMarketing
                    ? "bg-orange-400 text-white"
                    : allDone
                    ? "bg-gray-300 text-gray-600"
                    : "bg-[#1a1a1a] text-white";
                  return (
                    <td key={iso} className={`border w-14 p-1 text-center align-middle ${cellCls}`}>
                      <button
                        onClick={() => onSelect(ps[0])}
                        title={ps.map(p => p.productName).join("\n")}
                        className="w-full h-full flex items-center justify-center hover:opacity-70 transition-opacity">
                        <span className={`inline-flex items-center justify-center text-[12px] font-black rounded-full w-5 h-5 leading-none ${badgeCls}`}>
                          {ps.length}
                        </span>
                      </button>
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>

      {/* 날짜 미정 */}
      {undated.length > 0 && (
        <div className="mt-6 pt-4 border-t border-gray-100">
          <p className="text-[13px] font-bold text-gray-400 mb-2">일정 미정 ({undated.length}개)</p>
          <div className="flex flex-wrap gap-1.5">
            {undated.map(p => (
              <button key={`${p.productCode}_none`} onClick={() => onSelect(p)}
                className="text-[12px] text-gray-500 border border-gray-200 rounded px-2 py-0.5 hover:border-gray-400 hover:text-gray-700 transition-colors">
                {p.brand} · {stripBrand(p.productName, p.brand).slice(0, 14)}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* 범례 */}
      <div className="flex items-center gap-5 mt-5 pt-4 border-t border-gray-100 text-[12px] text-gray-400">
        <span className="flex items-center gap-1.5"><span className="inline-flex w-5 h-5 rounded-full bg-[#1a1a1a] items-center justify-center text-white text-[11px] font-black">N</span>입고예정</span>
        <span className="flex items-center gap-1.5"><span className="inline-flex w-5 h-5 rounded-full bg-gray-300 items-center justify-center text-gray-600 text-[11px] font-black">N</span>입고완료</span>
        {showMarketing && <span className="flex items-center gap-1.5"><span className="inline-flex w-5 h-5 rounded-full bg-orange-400 items-center justify-center text-white text-[11px] font-black">N</span>마케팅 활용</span>}
      </div>
    </div>
  );
}

// ─── 타임라인 뷰 ─────────────────────────────────────────────────────────────
function TimelineView({ products, onSelect, showMarketing, showRates }: {
  products: ArrivalProduct[]; onSelect: (p: ArrivalProduct) => void; showMarketing?: boolean; showRates?: boolean;
}) {
  // 월별 → 날짜별 2단 그룹
  const byMonth = useMemo(() => {
    const monthMap = new Map<string, Map<string, ArrivalProduct[]>>();
    for (const p of products) {
      const dateKey = p.arrivalDate?.trim() || "미정";
      const mKey = toMonthKey(dateKey);
      if (!monthMap.has(mKey)) monthMap.set(mKey, new Map());
      const dateMap = monthMap.get(mKey)!;
      if (!dateMap.has(dateKey)) dateMap.set(dateKey, []);
      dateMap.get(dateKey)!.push(p);
    }
    return Array.from(monthMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([mKey, dateMap]) => ({
        mKey,
        label: mKey === "미정" ? "일정 미정" : monthKeyLabel(mKey),
        dates: Array.from(dateMap.entries()).sort(([a], [b]) => a.localeCompare(b)),
        total: Array.from(dateMap.values()).reduce((s, v) => s + v.length, 0),
      }));
  }, [products]);

  const today = useMemo(() => { const d = new Date(); d.setHours(0,0,0,0); return d; }, []);
  if (byMonth.length === 0) return (
    <div className="py-20 text-center text-gray-400 text-[16px]">표시할 데이터가 없습니다.</div>
  );

  return (
    <div className="space-y-4 overflow-x-hidden">
      {byMonth.map(({ mKey, label, dates, total }) => {
        return (
          <div key={mKey}>
            {/* 월 헤더: [제목] …… 개수 */}
            <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-2 border-b-2 border-[#1c1917] pt-3 pb-4">
              <h2 className="text-[20px] sm:text-[26px] font-black leading-tight tracking-tight text-[#1c1917]">{label}</h2>
              <span className="ml-auto text-[14px] text-[#6b645c]">{total}개 상품</span>
            </div>

              <div className="relative">
                {/* 세로 연결선: 날짜열(3.5rem) + 도트열(1.5rem) 절반 */}
                <div className="absolute left-[3.75rem] sm:left-[5.25rem] top-2 bottom-2 w-px bg-[#e7e2d9] pointer-events-none" />

                <div>
                  {dates.map(([dateKey, items]) => {
                    const { mm, dd, dayKo } = fmtDate(dateKey);
                    const isToday = dateKey === toIsoDate(today);
                    return (
                      <div key={dateKey} id={isToday ? "timeline-today" : undefined} data-timeline-date={dateKey} className="flex items-start gap-0 mt-4 pt-4 border-t border-[#e7e2d9] first:mt-0 first:pt-0 first:border-t-0">
                        {/* 날짜 레이블 열 */}
                        <div className="w-[3rem] sm:w-[4.5rem] shrink-0 flex flex-col items-end pr-1 pt-0.5">
                          <span className="text-[15px] sm:text-[19px] font-bold text-[#1c1917] leading-none tabular-nums">{mm}.{dd}</span>
                          <span className="text-[11px] sm:text-[12px] text-[#6b645c] mt-1">{dayKo}요일</span>
                          <span className="text-[11px] sm:text-[12px] text-gray-400">{items.length}개</span>
                        </div>

                        {/* 도트 열 */}
                        <div className="w-6 shrink-0 flex justify-center pt-2">
                          <div className="w-2.5 h-2.5 rounded-full bg-white border-2 border-[#1c1917] z-10 relative" />
                        </div>

                        {/* 상품 카드 가로 스크롤 */}
                        <div className="flex-1 min-w-0 overflow-x-auto pb-2 pl-1 [scrollbar-width:thin] [scrollbar-color:#d1d5db_transparent] [&::-webkit-scrollbar]:h-[3px] [&::-webkit-scrollbar-thumb]:bg-gray-300 [&::-webkit-scrollbar-thumb]:rounded-full">
                          <div className="flex items-stretch gap-3" style={{ width: "max-content" }}>
                            {items.map(p => (
                              <div key={`${p.productCode}_${p.arrivalDate || "none"}`} className="w-[170px] sm:w-[210px] shrink-0">
                                <ProductCard product={p} onSelect={() => onSelect(p)} showMarketing={showMarketing} showRates={showRates} showOrderQty />
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
          </div>
        );
      })}
    </div>
  );
}

// ─── 주문 현황 순위표 모달 ───────────────────────────────────────────────────
type RankSortKey = "orderRate" | "orderQty" | "stockQty" | "salesQty" | "inQty" | "salesRate" | "supplyPrice" | "price";

function pct(n?: number, d?: number) {
  if (n == null || !d) return null;
  return Math.round((n / d) * 100);
}

// 시트의 주문율/판매율(수기 보정 포함)을 우선 사용하고, 없으면(재동기화 전 데이터) 수량으로 계산
const orderRateOf = (p: ArrivalProduct) => p.orderRate ?? pct(p.orderQuantity, p.quantity);
const salesRateOf = (p: ArrivalProduct) => p.salesRate ?? pct(p.salesQuantity, p.quantity);

// W주문 주문량 — 화면을 새로 열기 전까지는 같은 기간을 한 번만 불러온다. from이 비면 누적
// sales는 시트 포스판매(주 단위). 읽지 못하면 없다
type WjumunOrders = { from: string; through: string; totals: Record<string, number>; sales?: Record<string, number>; salesFrom?: string; salesThrough?: string };
const wjumunOrdersCache = new Map<string, Promise<WjumunOrders>>();

function loadWjumunOrders(range: { from: string; to: string }) {
  const key = `${range.from}~${range.to}`;
  let request = wjumunOrdersCache.get(key);
  if (!request) {
    request = fetch(`/api/admin/wjumun/orders?${new URLSearchParams(range)}`, { cache: "no-store" }).then(async r => {
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data?.error ?? "조회에 실패했습니다.");
      return data as WjumunOrders;
    });
    request.catch(() => wjumunOrdersCache.delete(key)); // 실패는 남기지 않는다
    wjumunOrdersCache.set(key, request);
  }
  return request;
}

const md = (iso?: string) => iso ? `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))}` : "";
const salesLabel = (wj: WjumunOrders) =>
  !wj.sales ? "판매 불러오기 실패" : !wj.salesThrough ? "판매 자료 없음" : wj.from ? `판매 ${md(wj.salesFrom)}~${md(wj.salesThrough)}(주 단위)` : `판매 ~${md(wj.salesThrough)}`;

/** 주문·판매의 수량과 율을 조회 값으로 바꾼다. 기간 조회에 없는 품번은 0, 누적에 없는 품번은 저장값 그대로 */
function withWjumunOrders(products: ArrivalProduct[], wj: WjumunOrders | null) {
  if (!wj) return products;
  return products.map(p => {
    const pick = (map: Record<string, number>) => map[p.productCode] ?? (wj.from ? 0 : undefined);
    const q = pick(wj.totals);
    const s = wj.sales ? pick(wj.sales) : undefined;
    return {
      ...p,
      ...(q === undefined ? {} : { orderQuantity: q, orderRate: pct(q, p.quantity) ?? undefined }),
      ...(s === undefined ? {} : { salesQuantity: s, salesRate: pct(s, p.quantity) ?? undefined }),
    };
  });
}

function OrderRankModal({ products, loadWjumun, onClose, onSelect }: {
  products: ArrivalProduct[]; loadWjumun: boolean; onClose: () => void; onSelect: (p: ArrivalProduct) => void;
}) {
  const [sortKey, setSortKey] = useState<RankSortKey>("orderRate");
  const [sortAsc, setSortAsc] = useState(false);

  const [range, setRange] = useState({ from: "", to: "" }); // 조회한 기간. 비면 누적
  const [fromInput, setFromInput] = useState("");
  const [toInput, setToInput] = useState("");
  const [wj, setWj] = useState<WjumunOrders | null>(null);
  const [wjLoading, setWjLoading] = useState(false);
  const [wjError, setWjError] = useState("");
  useEffect(() => {
    if (!loadWjumun) return;
    let alive = true;
    setWjError(""); setWjLoading(true);
    loadWjumunOrders(range)
      .then(data => { if (alive) setWj(data); })
      .catch(e => { if (alive) setWjError(e instanceof Error ? e.message : "조회에 실패했습니다."); })
      .finally(() => { if (alive) setWjLoading(false); });
    return () => { alive = false; };
  }, [loadWjumun, range]);

  const search = (from: string, to: string) => {
    setFromInput(from); setToInput(to); setRange({ from, to });
    if (from) { setSortKey("orderQty"); setSortAsc(false); }
  };
  const recentWeek = () => {
    const today = new Date(); const start = new Date(today); start.setDate(today.getDate() - 6);
    search(toIsoDate(start), toIsoDate(today));
  };

  const merged = useMemo(() => withWjumunOrders(products, wj), [products, wj]);

  // 주문이 있는 상품만
  const ordered = useMemo(() => merged.filter(p => (p.orderQuantity ?? 0) > 0), [merged]);

  const rows = useMemo(() => {
    const val = (p: ArrivalProduct): number => {
      switch (sortKey) {
        case "orderRate": return orderRateOf(p) ?? -1;
        case "salesRate": return salesRateOf(p) ?? -1;
        case "orderQty":  return p.orderQuantity ?? -1;
        case "stockQty":  return p.stockQuantity ?? -1;
        case "salesQty":  return p.salesQuantity ?? -1;
        case "inQty":     return p.quantity ?? -1;
        case "supplyPrice": return p.supplyPrice || -1;
        case "price":     return p.price || -1;
      }
    };
    // 값이 없는 상품(-1)은 방향과 상관없이 맨 아래
    return [...ordered].sort((a, b) => {
      const x = val(a), y = val(b);
      if (x < 0 || y < 0) return y - x;
      return sortAsc ? x - y : y - x;
    });
  }, [ordered, sortKey, sortAsc]);

  const totals = useMemo(() => ordered.reduce((t, p) => ({
    inQty:    t.inQty + (p.quantity ?? 0),
    orderQty: t.orderQty + (p.orderQuantity ?? 0),
    stockQty: t.stockQty + (p.stockQuantity ?? 0),
    salesQty: t.salesQty + (p.salesQuantity ?? 0),
  }), { inQty: 0, orderQty: 0, stockQty: 0, salesQty: 0 }), [ordered]);

  const num = (n?: number) => (n != null && n > 0 ? n.toLocaleString("ko-KR") : "—");
  // 제목 줄을 눌러 정렬: 처음은 큰 값부터, 다시 누르면 반대로
  const sortTh = (key: RankSortKey, label: string) => (
    <th aria-sort={sortKey === key ? (sortAsc ? "ascending" : "descending") : undefined} className="p-0 text-center whitespace-nowrap">
      <button onClick={() => { setSortAsc(sortKey === key ? !sortAsc : false); setSortKey(key); }}
        className={`h-11 w-full px-2 font-bold hover:bg-[#e9e8e4] focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#e5541b] ${sortKey === key ? "text-[#1c1917]" : ""}`}>
        <span className="inline-flex items-center gap-1">
          {label}
          {/* 화살표 하나: 지금 정렬 중인 칸은 진한 원, 누를 때마다 방향이 뒤집힌다 */}
          <span aria-hidden="true" className={`flex h-4 w-4 items-center justify-center rounded-full transition-colors ${sortKey === key ? "bg-[#c4430f] text-white" : "text-[#b7b2a8]"}`}>
            <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"
              className={`transition-transform motion-reduce:transition-none ${sortKey === key && sortAsc ? "rotate-180" : ""}`}>
              <path d="M5 1.5v7M2 5.5l3 3 3-3" />
            </svg>
          </span>
        </span>
      </button>
    </th>
  );

  return (
    <div className="fixed inset-0 z-[70] bg-black/50 backdrop-blur-sm flex items-start justify-center overflow-y-auto" onClick={onClose}>
      <div className="bg-[#f7f5f0] w-full max-w-[1100px] my-4 mx-2 rounded-lg shadow-2xl overflow-hidden flex flex-col max-h-[92vh]" onClick={e => e.stopPropagation()}>
        {/* 헤더 */}
        <div className="px-4 sm:px-6 py-3 border-b-2 border-[#1c1917] flex items-center justify-between shrink-0">
          <div>
            <h2 className="text-[20px] sm:text-[26px] font-black leading-tight tracking-tight text-[#1c1917]">{wj?.from ? "기간 주문 순위" : "누적 주문 순위"}</h2>
            {/* PC: 불러오기 상태와 합계를 한 줄로 */}
            <div className="mt-1 flex flex-wrap items-baseline gap-x-4">
              {loadWjumun && <p role="status" className={`text-[13px] ${wjError ? "text-[#c4430f]" : "text-[#6b645c]"}`}>
                {wjLoading ? "W주문 불러오는 중…" : wjError ? `불러오기 실패 — ${wjError}` : wj ? (wj.from ? `주문 ${md(wj.from)}~${md(wj.through)} · ${salesLabel(wj)} · 재고는 누적` : `주문: W주문 기준 · ${salesLabel(wj)}`) : ""}
              </p>}
              <p className="text-[13px] text-[#6b645c] tabular-nums max-sm:hidden">
                주문 {rows.length}개 · 입고 {totals.inQty.toLocaleString("ko-KR")} / 주문 {totals.orderQty.toLocaleString("ko-KR")}
                {totals.inQty > 0 && <span className="text-[#c4430f] font-bold"> ({Math.round(totals.orderQty / totals.inQty * 100)}%)</span>}
                {" "}/ 재고 {totals.stockQty.toLocaleString("ko-KR")} / 판매 {totals.salesQty.toLocaleString("ko-KR")}
              </p>
            </div>
          </div>
          {/* 주문 기간 설정 (W주문 주문일 기준, S관리자) */}
          {loadWjumun && (
            <form onSubmit={e => { e.preventDefault(); if (fromInput) search(fromInput, toInput); }}
              className="ml-auto mr-1 flex min-w-0 flex-wrap items-center justify-end gap-1.5 pl-2 text-[13px] font-semibold text-[#6b645c]">
              <input type="date" aria-label="주문일 시작" value={fromInput} max={toInput || undefined} onChange={e => setFromInput(e.target.value)}
                className="h-11 w-[132px] rounded-md border border-[#e7e2d9] bg-white px-2 tabular-nums focus:border-[#1c1917] focus:outline-none" />
              <span aria-hidden="true">~</span>
              <input type="date" aria-label="주문일 끝" value={toInput} min={fromInput || undefined} onChange={e => setToInput(e.target.value)}
                className="h-11 w-[132px] rounded-md border border-[#e7e2d9] bg-white px-2 tabular-nums focus:border-[#1c1917] focus:outline-none" />
              <button type="submit" disabled={!fromInput || wjLoading} className="h-11 rounded-md bg-[#1c1917] px-3 text-white disabled:opacity-40">조회</button>
              <button type="button" onClick={recentWeek} disabled={wjLoading} className="h-11 rounded-md border border-[#e7e2d9] bg-white px-3 disabled:opacity-40">최근 7일</button>
              {range.from && <button type="button" onClick={() => search("", "")} className="h-11 rounded-md px-2 text-[#c4430f]">누적</button>}
            </form>
          )}
          <button onClick={onClose} aria-label="닫기" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-[24px] leading-none text-gray-400 hover:bg-[#efebe3] hover:text-gray-700">×</button>
        </div>

        {/* 표 */}
        <div className="overflow-auto bg-white [&::-webkit-scrollbar]:h-1.5 [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-[#c9c4ba] [&::-webkit-scrollbar-thumb:hover]:bg-[#8f897e] [&::-webkit-scrollbar-corner]:bg-transparent supports-[-moz-appearance:none]:[scrollbar-width:thin]">
          <table className="w-full text-[14px] border-collapse [&_th+th]:border-l [&_td+td]:border-l [&_th]:border-[#e7e2d9] [&_td]:border-[#e7e2d9]">
            <thead className="sticky top-0 bg-[#f4f4f2] z-10">
              <tr className="text-[12px] text-[#6b645c] border-b border-[#e7e2d9]">
                <th className="px-2 py-2 text-center w-10 whitespace-nowrap">순위</th>
                <th className="px-2 py-2 text-center">상품</th>
                <th className="px-2 py-2 text-center whitespace-nowrap">입고일</th>
                {sortTh("inQty", "입고")}
                {sortTh("orderQty", "주문")}
                {sortTh("orderRate", "주문율")}
                {sortTh("stockQty", "재고")}
                {sortTh("salesQty", "판매")}
                {sortTh("salesRate", "판매율")}
                {sortTh("supplyPrice", "공급가")}
                {sortTh("price", "판매가")}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#eee9e0]">
              {rows.map((p, i) => {
                const oRate = orderRateOf(p);
                const sRate = salesRateOf(p);
                return (
                  <tr key={`${p.productCode}_${p.arrivalDate || "none"}`}
                    onClick={() => onSelect(p)}
                    className="hover:bg-gray-50 cursor-pointer">
                    <td className="px-2 py-1.5 text-center text-gray-400 tabular-nums">{i + 1}</td>
                    <td className="px-2 py-1.5">
                      <div className="flex items-center gap-2 min-w-[140px] sm:min-w-[180px]">
                        <div className="w-10 h-10 shrink-0 relative overflow-hidden rounded-md border border-[#e7e2d9] bg-white max-sm:hidden">
                          <MiniThumb product={p} fit="contain" />
                        </div>
                        <div className="min-w-0">
                          <span className="flex items-center gap-1 text-[12px] text-[#6b645c]">
                            {p.brand}
                            {p.newArrivalType === "재진행" && <span className="flex h-4 w-4 items-center justify-center rounded-full bg-[#ffd700] text-[10px] font-bold leading-none text-[#1c1917]" title="재진행 상품">R</span>}
                          </span>
                          <p className="text-[14px] font-semibold text-[#1c1917] leading-snug truncate">{stripBrand(p.productName, p.brand)}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-2 py-1.5 text-center text-[#6b645c] tabular-nums whitespace-nowrap">{parseDate(p.arrivalDate) ? fmtDate(p.arrivalDate).full : "—"}</td>
                    <td className="px-2 py-1.5 text-center tabular-nums">{num(p.quantity)}</td>
                    <td className="px-2 py-1.5 text-center tabular-nums font-semibold">{num(p.orderQuantity)}</td>
                    <td className="px-2 py-1.5 text-center tabular-nums font-bold text-[#c4430f]">{oRate != null ? `${oRate}%` : "—"}</td>
                    <td className="px-2 py-1.5 text-center tabular-nums">{num(p.stockQuantity)}</td>
                    <td className="px-2 py-1.5 text-center tabular-nums">{num(p.salesQuantity)}</td>
                    <td className="px-2 py-1.5 text-center tabular-nums font-bold text-[#15803d]">{sRate != null ? `${sRate}%` : "—"}</td>
                    <td className="px-2 py-1.5 text-center tabular-nums text-[#6b645c]">{p.supplyPrice && p.supplyPrice > 0 ? p.supplyPrice.toLocaleString("ko-KR") : "—"}</td>
                    <td className="px-2 py-1.5 text-center tabular-nums text-gray-700">{p.price > 0 ? p.price.toLocaleString("ko-KR") : "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {rows.length === 0 && <div className="py-16 text-center text-gray-400 text-[15px]">표시할 상품이 없습니다.</div>}
        </div>
      </div>
    </div>
  );
}

// ─── 메인 컴포넌트 ────────────────────────────────────────────────────────────
export default function ArrivalTimeline({ season }: { season: string }) {
  const [sheetProducts, setProducts] = useState<ArrivalProduct[]>([]); // 저장된 시트 값
  const [loadingData, setLoadingData] = useState(true);
  const [selectedProduct, setSelectedProduct] = useState<ArrivalProduct | null>(null);
  const [showRank, setShowRank] = useState(false);
  // 주문순위는 관리자 로그인 상태에서만 노출
  const [isAdmin, setIsAdmin] = useState(false);
  // W주문 불러오기는 S관리자만
  const [isSuper, setIsSuper] = useState(false);
  // S관리자: 오늘까지의 W주문 누적 주문량을 화면 전체에 반영 (재고·판매는 시트 값)
  const [wjTotal, setWjTotal] = useState<WjumunOrders | null>(null);
  const [wjFailed, setWjFailed] = useState("");
  useEffect(() => {
    if (!isSuper) return;
    let alive = true;
    setWjFailed("");
    loadWjumunOrders({ from: "", to: "" })
      .then(data => { if (alive) setWjTotal(data); })
      .catch(e => { if (alive) setWjFailed(e instanceof Error ? e.message : "조회에 실패했습니다."); });
    return () => { alive = false; };
  }, [isSuper]);
  const products = useMemo(() => withWjumunOrders(sheetProducts, isSuper ? wjTotal : null), [sheetProducts, isSuper, wjTotal]);
  // 이 페이지는 사이트 헤더가 없어 별도 로그인 진입점이 필요 — 본문 맨 아래의 작은 로그인 버튼
  const [loggedIn, setLoggedIn] = useState(false);
  const [loginOpen, setLoginOpen] = useState(false);
  const [pickedMonth, setPickedMonth] = useState(""); // 상단 월 드롭박스에서 고른 값 ("YYYY-MM" | 전체 | 아직 안 고름)
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPw, setLoginPw] = useState("");
  const [loginError, setLoginError] = useState("");
  const [loginBusy, setLoginBusy] = useState(false);
  useEffect(() => {
    fetch("/api/member/me")
      .then(r => r.json())
      .then(data => { setLoggedIn(!!data); setIsAdmin(isAdminGrade(data?.grade)); setIsSuper(data?.grade === "S관리자"); })
      .catch(() => { setLoggedIn(false); setIsAdmin(false); setIsSuper(false); });
  }, []);
  const submitLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loginBusy) return;
    setLoginBusy(true); setLoginError("");
    try {
      const res = await fetch("/api/member/login", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: loginEmail, password: loginPw }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { setLoginError(data?.error ?? "로그인에 실패했습니다."); return; }
      setLoggedIn(true);
      setIsAdmin(isAdminGrade(data?.member?.grade));
      setIsSuper(data?.member?.grade === "S관리자");
      setLoginOpen(false); setLoginPw("");
    } catch { setLoginError("오류가 발생했습니다."); }
    finally { setLoginBusy(false); }
  };
  const doLogout = async () => {
    try { await fetch("/api/member/logout", { method: "POST" }); } catch { /* noop */ }
    setLoggedIn(false); setIsAdmin(false); setIsSuper(false);
  };

  // 팝업(iframe)으로 삽입된 상태인지 여부. 이 경우 "주문하기"를 매번 새 탭으로 열면
  // 클릭할 때마다 창이 계속 쌓이므로, 고정된 이름의 창 하나를 재사용해 열어준다.
  const [isEmbedded] = useState(() => {
    if (typeof window === "undefined") return false;
    try { return window.self !== window.top; } catch { return true; }
  });

  // 발주 링크 클릭: 임베드 상태면 "wjumun_order"라는 이름의 창을 재사용(같은 이름 → 새 창 안 만들고 기존 창 재활용),
  // 아니면 기본 동작(target=_blank로 새 탭) 그대로 둔다.
  const openOrderLink = useCallback((url: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (isEmbedded) {
      e.preventDefault();
      window.open(url, "wjumun_order");
    }
  }, [isEmbedded]);

  // ?popup=1: W주문 팝업(iframe) 전용 — 상단에 이번 주차 띠("10월 셋째주")를 자동 표시
  const [isPopup] = useState(() => {
    if (typeof window === "undefined") return false;
    const q = new URLSearchParams(window.location.search);
    // "&amp;popup=1" 처럼 HTML 이스케이프된 채로 걸린 링크("amp;popup")도 팝업으로 인식
    return q.get("popup") === "1" || q.get("amp;popup") === "1";
  });

  // ?view=calendar 같은 링크로 접속하면 해당 뷰로 바로 진입 (캘린더뷰 전용 공유 링크)
  const [viewMode,  setViewMode]  = useState<ViewMode>(() => {
    if (typeof window === "undefined") return "grid";
    const q = new URLSearchParams(window.location.search);
    const v = q.get("view");
    if (v === "calendar" || v === "timeline" || v === "gantt") return v as ViewMode;
    // 팝업(W주문)은 view 파라미터가 없어도 캘린더가 기본
    return q.get("popup") === "1" || q.get("amp;popup") === "1" ? "calendar" : "grid";
  });
  const [groupMode, setGroupMode] = useState<GroupMode>("month");

  // 보기 방식을 바꾸면 항상 맨 위(제목)에서 시작
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "auto" });
  }, [viewMode]);

  // 현재 뷰를 URL(?view=)에 반영 → 캘린더뷰 등을 그대로 링크로 공유 가능
  useEffect(() => {
    const url = new URL(window.location.href);
    if (viewMode === "grid") url.searchParams.delete("view");
    else url.searchParams.set("view", viewMode);
    window.history.replaceState(null, "", url.toString());
  }, [viewMode]);

  const [filterBrand,     setFilterBrand]     = useState("all");
  const [filterCategory,  setFilterCategory]  = useState("all");
  const [filterSize,      setFilterSize]      = useState("all");
  const [filterStatus,    setFilterStatus]    = useState("all");
  const [sortKey,         setSortKey]         = useState<"" | "sales" | "order">(""); // 관리자 이미지 뷰: 판매량/주문량 정렬
  const [filterKind,      setFilterKind]      = useState(""); // 데스크탑 필터: 현재 값을 고르는 중인 필터 종류
  const [filterNewArrival, setFilterNewArrival] = useState("all"); // all / 신규 / 재진행
  const [searchQuery,     setSearchQuery]     = useState("");
  const [filterMarketing, setFilterMarketing] = useState(false);
  const [filterThisWeek,  setFilterThisWeek]  = useState(true);
  const [filterOpen,      setFilterOpen]      = useState(false);
  // 모바일 검색: 평소엔 아이콘, 누르면 제목 자리에 입력창이 열린다 (상단바 높이는 그대로)
  const [searchOpen,      setSearchOpen]      = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (searchOpen) searchInputRef.current?.focus();
  }, [searchOpen]);
  const toggleSearch = () => {
    if (searchOpen) setSearchQuery("");
    setSearchOpen(!searchOpen);
  };

  const [todayKey, setTodayKey] = useState(() => toIsoDate(new Date()));
  const thisWeekRange = useMemo(() => getThisWeekRange(new Date()), [todayKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // 탭을 열어둔 채 자정을 넘기면 날짜 갱신 → 일요일 00:00에 이번주 범위가 자동 전환
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const sync = () => setTodayKey(toIsoDate(new Date()));
    const schedule = () => {
      const now = new Date();
      const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 1);
      timer = setTimeout(() => { sync(); schedule(); }, next.getTime() - now.getTime());
    };
    schedule();
    // 절전/백그라운드 탭에서 타이머가 밀렸을 때 복귀 즉시 보정
    const onVisible = () => { if (document.visibilityState === "visible") sync(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => { clearTimeout(timer); document.removeEventListener("visibilitychange", onVisible); };
  }, []);

  // 서버가 로그인 상태에 따라 내려주는 항목이 다르므로, 관리자 로그인·로그아웃 때 다시 받는다.
  useEffect(() => {
    let stale = false; // 늦게 도착한 이전 권한의 응답은 버린다
    fetch("/api/arrival")
      .then(r => r.json())
      .then(data => { if (!stale && Array.isArray(data)) setProducts(data.map((p: ArrivalProduct) => p.brand === "K-WORKERS" ? { ...p, brand: "케이워커스" } : p)); })
      .finally(() => { if (!stale) setLoadingData(false); });
    return () => { stale = true; };
  }, [isAdmin]);

  // 상단 sticky 필터바 실측 높이 → 캘린더 요일바가 그 아래에 고정되도록 CSS 변수로 공개
  const topBarRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = topBarRef.current;
    if (!el) return;
    const publish = () => {
      document.documentElement.style.setProperty("--arrival-topbar-h", `${el.getBoundingClientRect().height}px`);
    };
    publish();
    const ro = new ResizeObserver(publish);
    ro.observe(el);
    return () => ro.disconnect();
  // 로딩 화면에서는 상단바가 없으므로, 로딩이 끝난 뒤 다시 실행해야 실측된다
  }, [loadingData]);

  // 마운트 시점의 ?product= 값을 미리 저장 (URL sync effect가 지우기 전에)
  const initialProductCode = useRef(
    typeof window !== "undefined"
      ? new URLSearchParams(window.location.search).get("product")
      : null
  );

  // 공유 링크 (?product=CODE) 로 접속 시 해당 제품 팝업 자동 오픈
  useEffect(() => {
    if (loadingData || products.length === 0) return;
    const code = initialProductCode.current;
    if (code) {
      const found = products.find(p => p.productCode === code);
      if (found) setSelectedProduct(found);
    }
  }, [loadingData, products]);

  // 팝업 열림/닫힘에 따라 URL 파라미터 동기화 (로딩 중엔 건드리지 않음)
  useEffect(() => {
    if (loadingData) return;
    const url = new URL(window.location.href);
    if (selectedProduct) {
      url.searchParams.set("product", selectedProduct.productCode);
    } else {
      url.searchParams.delete("product");
    }
    window.history.replaceState(null, "", url.toString());
  }, [selectedProduct, loadingData]);

  const brands     = useMemo(() => Array.from(new Set(products.map(p => p.brand))).sort(),     [products]);
  const categories = useMemo(() => Array.from(new Set(products.map(p => p.category))).sort(), [products]);
  // 사이즈 드롭다운 옵션: 상품별 사이즈 문자열("S/M/L", "95,100" 등)을 낱개로 쪼개 중복 제거 후 정렬
  const sizes = useMemo(() => {
    const set = new Set<string>();
    for (const p of products) splitSizes(p.size).forEach(s => set.add(s));
    return Array.from(set).sort(compareSize);
  }, [products]);
  const lastSync = useMemo(() => {
    const t = products.map(p => p.syncedAt).filter(Boolean) as string[];
    return t.length ? t.reduce((a, b) => (a > b ? a : b)) : null;
  }, [products]);

  const baseFiltered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products
      .filter(p => {
        if (filterBrand    !== "all" && p.brand    !== filterBrand)    return false;
        if (filterCategory !== "all" && p.category !== filterCategory) return false;
        if (filterSize     !== "all" && !splitSizes(p.size).includes(filterSize)) return false;
        if (filterStatus   !== "all" && p.status   !== filterStatus)   return false;
        if (filterNewArrival !== "all" && (p.newArrivalType ?? "") !== filterNewArrival) return false;
        if (isAdmin && viewMode === "grid" && filterMarketing && !p.marketingUsage) return false;
        if (q && !p.productName.toLowerCase().includes(q) && !p.productCode.toLowerCase().includes(q)) return false;
        return true;
      })
      .sort((a, b) => {
        const da = a.arrivalDate || "9999-99-99";
        const db = b.arrivalDate || "9999-99-99";
        if (da !== db) return da.localeCompare(db);
        return (a.brand || "").localeCompare(b.brand || "");
      });
  }, [products, filterBrand, filterCategory, filterSize, filterStatus, filterNewArrival, filterMarketing, isAdmin, viewMode, searchQuery]);
  const filtered = useMemo(
    () => viewMode === "calendar" && filterThisWeek ? baseFiltered.filter(p => isInWeekRange(p.arrivalDate, thisWeekRange)) : baseFiltered,
    [baseFiltered, viewMode, filterThisWeek, thisWeekRange],
  );


  // 전체 누적(필터와 무관한 전체 데이터) 기준 주문량·판매량 순위 — 관리자 이미지 뷰 카드 우상단 뱃지용 (동률은 같은 순위)
  // 수량이 0/없음인 제품은 해당 순위에서 제외(뱃지 없음)
  const salesRanks = useMemo(() => {
    const map = new Map<string, SalesRank>();
    if (!isAdmin) return map;
    const rankBy = (pick: (p: ArrivalProduct) => number) => {
      const vals = products.map(pick).filter(v => v > 0);
      return (v: number) => (v > 0 ? 1 + vals.filter(x => x > v).length : undefined);
    };
    const orderRank = rankBy(p => p.orderQuantity ?? 0);
    const salesRank = rankBy(p => p.salesQuantity ?? 0);
    for (const p of products) {
      const order = orderRank(p.orderQuantity ?? 0);
      const sales = salesRank(p.salesQuantity ?? 0);
      if (order === undefined && sales === undefined) continue;
      map.set(rankKey(p), { order, sales, total: products.length });
    }
    return map;
  }, [products, isAdmin]);

  const grouped = useMemo<[string, ArrivalProduct[]][]>(() => {
    const map = new Map<string, ArrivalProduct[]>();
    for (const p of filtered) {
      let key: string;
      if      (groupMode === "date")     key = p.arrivalDate || "미정";
      else if (groupMode === "month")    key = toMonthKey(p.arrivalDate);
      else if (groupMode === "brand")    key = p.brand || "미분류";
      else                               key = p.category || "미분류";
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(p);
    }
    // 관리자: 판매량/주문량 정렬은 월·그룹과 무관하게 전체 누적 기준으로 한 목록에 (1위부터 순서대로)
    if (isAdmin && sortKey) {
      const qty = (p: ArrivalProduct) => (sortKey === "sales" ? p.salesQuantity : p.orderQuantity) ?? 0;
      // 수량이 0/없는 제품은 해당 정렬(순위) 목록에서 제외
      return [[SORTED_GROUP_KEY, filtered.filter(p => qty(p) > 0).sort((a, b) => qty(b) - qty(a))]];
    }
    return Array.from(map.entries()).sort(([a],[b]) => a.localeCompare(b));
  }, [filtered, groupMode, isAdmin, sortKey]);

  // 날짜별 모드로 전환 시 오늘과 가장 가까운 날짜 그룹으로 스크롤
  useEffect(() => {
    if (groupMode !== "date" || viewMode === "calendar" || viewMode === "gantt" || grouped.length === 0) return;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const target = grouped.find(([key]) => {
      const d = parseDate(key);
      return d !== null && d >= today;
    }) ?? grouped[grouped.length - 1];
    if (!target) return;
    setTimeout(() => {
      document.getElementById(`group-${target[0]}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 80);
  }, [groupMode, viewMode]);

  const stats = useMemo(() => ({
    total:     products.length,
    completed: products.filter(p => p.status === "입고완료").length,
    upcoming:  products.filter(p => p.status === "입고예정").length,
    brands:    new Set(products.map(p => p.brand)).size,
  }), [products]);

  const resetFilters = useCallback(() => {
    setFilterBrand("all"); setFilterCategory("all"); setFilterSize("all");
    setFilterStatus("all"); setFilterNewArrival("all"); setSearchQuery(""); setFilterMarketing(false); setFilterThisWeek(false);
  }, []);
  const filterDefs = [
    { key: "brand",    label: "브랜드",   value: filterBrand,    set: setFilterBrand,    options: brands.map(b => ({ v: b, l: b })) },
    { key: "category", label: "카테고리", value: filterCategory, set: setFilterCategory, options: categories.map(c => ({ v: c, l: c })) },
    { key: "size",     label: "사이즈",   value: filterSize,     set: setFilterSize,     options: sizes.map(z => ({ v: z, l: z })) },
    { key: "status",   label: "상태",     value: filterStatus,   set: setFilterStatus,   options: [{ v: "입고예정", l: "입고예정" }, { v: "입고완료", l: "입고완료" }, { v: "일정미표기", l: "일정미정" }] },
  ];
  const activeFilterDef = filterDefs.find(d => d.key === filterKind);
  const activeFilterCount = [filterBrand !== "all", filterCategory !== "all", filterSize !== "all", filterStatus !== "all", filterNewArrival !== "all", filterMarketing && viewMode === "grid", viewMode === "calendar" && filterThisWeek].filter(Boolean).length;
  const syncLabel = lastSync ? `${new Date(lastSync).toLocaleString("ko-KR", { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false })} 기준` : undefined;
  const showLogin = !(viewMode === "calendar" && isPopup);
  const canGroup = viewMode !== "calendar" && viewMode !== "timeline" && viewMode !== "gantt";
  // 상단 월 드롭박스 — 세 보기가 같은 자리를 쓴다
  const monthCounts = new Map<string, number>();
  for (const p of baseFiltered) {
    const key = p.arrivalDate ? toMonthKey(p.arrivalDate) : "미정";
    if (key === "미정" && viewMode === "calendar") continue; // 달력에는 미정 달이 없다
    monthCounts.set(key, (monthCounts.get(key) ?? 0) + 1);
  }
  const monthOptions = [...monthCounts.keys()].sort();
  const thisYearKey = todayKey.slice(0, 4);
  const monthLabel = (key: string) => key === "미정" ? "일정 미정"
    : `${key.startsWith(thisYearKey) ? "" : `${key.slice(2, 4)}년 `}${Number(key.slice(5, 7))}월`;
  // 안 골랐을 때: 이미지는 전체, 타임라인·캘린더는 이번 달. "이번주" 캘린더는 주가 두 달에 걸칠 수 있어 거르지 않는다
  const picked = pickedMonth === ALL_MONTHS || monthOptions.includes(pickedMonth) ? pickedMonth : "";
  const defaultMonth = viewMode === "grid" ? ALL_MONTHS
    : pickMonth(monthOptions.filter(k => k !== "미정"), "", viewMode === "calendar" && filterThisWeek ? toMonthKey(thisWeekRange.start) : todayKey.slice(0, 7)) ?? ALL_MONTHS;
  const shownMonth = picked || defaultMonth;
  const keepAll = shownMonth === ALL_MONTHS || viewMode === "gantt" || (!picked && viewMode === "calendar" && filterThisWeek);
  const inMonth = (p: ArrivalProduct) => keepAll
    || (p.arrivalDate ? toMonthKey(p.arrivalDate) === shownMonth : viewMode === "calendar" || shownMonth === "미정");
  const viewProducts = filtered.filter(inMonth);
  const viewGroups = grouped.map(([key, items]) => [key, items.filter(inMonth)] as [string, ArrivalProduct[]]).filter(([, items]) => items.length > 0);
  const selectMonth = (key: string) => {
    setPickedMonth(key);
    setFilterThisWeek(false); // 고른 기간을 보려면 "이번주"를 풀어야 한다
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const SEG_WRAP = "flex items-center gap-1 rounded-md border border-gray-200 bg-[#f4f4f2] p-1";
  const segCls = (on: boolean) => `flex-1 whitespace-nowrap rounded px-3 max-sm:px-1.5 h-9 max-sm:h-10 text-[14px] font-semibold transition-colors ${on ? "bg-[#1c1917] text-white" : "text-[#6b645c] hover:text-[#1c1917]"}`;
  const toolCls = (on: boolean) => `h-10 whitespace-nowrap rounded-md border px-3 text-[14px] font-semibold transition-colors ${on ? "bg-[#1a1a1a] border-[#1a1a1a] text-white" : "bg-white border-gray-200 text-gray-600 hover:border-gray-400"}`;
  const hasFilter = filterBrand !== "all" || filterCategory !== "all" || filterSize !== "all" || filterStatus !== "all" || filterNewArrival !== "all" || searchQuery !== "" || (filterMarketing && viewMode === "grid") || (viewMode === "calendar" && filterThisWeek);

  if (loadingData) {
    return (
      <div className="min-h-screen bg-[#fafaf8] flex items-center justify-center">
        <div className="text-center">
          <div className="w-8 h-8 border-2 border-[#1a1a1a] border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-[14px] tracking-[0.2em] text-gray-400 uppercase">Loading</p>
        </div>
      </div>
    );
  }

  // 정렬 기준 버튼 — 일정별·브랜드별 모두 첫 제목 줄 오른쪽 끝에 둔다
  const toggleInWeekHeader = !isAdmin && canGroup && viewMode === "grid" && viewProducts.length > 0 && (groupMode === "month" || groupMode === "brand") && viewGroups[0]?.[0] !== SORTED_GROUP_KEY;
  const groupToggle = (
    <button type="button"
      onClick={() => { setGroupMode(groupMode === "month" ? "brand" : "month"); setSortKey(""); }}
      title="묶는 기준 바꾸기"
      className={`relative whitespace-nowrap rounded-md border border-gray-200 bg-white after:absolute after:inset-x-0 after:-inset-y-1.5 ${isAdmin ? "h-10 px-3 text-[14px]" : "h-8 px-2 text-[12px]"}`}>
      <span aria-hidden="true" className="mr-1 text-gray-500">⇄</span>
      <span className={groupMode === "month" ? "font-bold text-[#1a1a1a]" : "text-gray-400"}>일정별</span>
      <span className="text-gray-400"> / </span>
      <span className={groupMode === "brand" ? "font-bold text-[#1a1a1a]" : "text-gray-400"}>브랜드별</span>
    </button>
  );

  return (
    <div className="min-h-screen bg-[#f7f5f0]" style={{ paddingTop: "var(--arrival-topbar-h, 90px)", fontFamily: "'Pretendard', 'Noto Sans KR', sans-serif" }}>
      {/* 타이틀 전용 폰트(페이퍼로지 Bold 700만 로드). Pretendard 는 layout.tsx 에서 전역 로드됨 */}
      <style>{`@font-face{font-family:'Paperlogy';font-weight:700;font-style:normal;font-display:swap;src:url('https://cdn.jsdelivr.net/gh/fonts-archive/Paperlogy/Paperlogy-7Bold.woff2') format('woff2');}`}</style>
      {/* ── 필터 + 뷰 전환 ──
          일부 레이아웃(특히 모바일)에서는 조상 요소 중 하나가 overflow-y:auto 스크롤 컨테이너인데
          정작 그 컨테이너 자신은 내부적으로 스크롤되지 않고(항상 scrollTop 0) 대신 문서 전체가
          스크롤되는 경우가 있다. 이때 position:sticky는 "가장 가까운 스크롤 컨테이너" 기준으로
          계산되므로 화면상 고정되지 않고 그냥 같이 흘러가버린다(모바일에서 상단바가 고정되지 않던
          원인). position:fixed는 조상의 스크롤 컨테이너 여부와 무관하게 항상 뷰포트 기준으로
          고정되므로 이 문제를 확실하게 피해간다. 대신 fixed는 문서 흐름에서 빠지므로, 위 wrapper에
          그 높이만큼 padding-top을 줘서 본문이 가려지지 않게 한다. */}
      <div ref={topBarRef} className={`fixed top-0 md:top-[var(--wu-header-h,0px)] left-0 right-0 z-30 ${PAGE_X_PAD} py-2 sm:py-3 border-b-2 border-[#1c1917] bg-[#f7f5f0]`}>
        {isPopup && viewMode === "calendar" && (
          <div className="sm:hidden mb-2 rounded-xl border border-[#ffe08a] bg-[#fff3cd] py-2 text-center text-[13px] font-semibold text-[#7a5c00]">
            {getWeekLabel(thisWeekRange.start)}
          </div>
        )}
        <div className="relative">

          {/* ── Row 1: PC는 한 줄(타이틀·검색·필터·보기), 모바일은 두 줄(타이틀·검색·필터 / 보기·월) ── */}
          <div className="flex flex-wrap items-center gap-2 lg:gap-x-3">
            <div className={`order-1 flex flex-1 sm:flex-none min-w-0 items-center gap-2 sm:mr-2 ${searchOpen ? "max-sm:hidden" : ""}`} style={{ fontFamily: "'Paperlogy', 'Pretendard', sans-serif" }}>
              {isPopup && viewMode === "calendar" && (
                <span className="hidden sm:inline shrink-0 whitespace-nowrap text-[15px] font-bold leading-none tracking-tight text-orange-600">
                  {getWeekLabel(thisWeekRange.start)}
                </span>
              )}
              <span title={lastSync ? `${new Date(lastSync).toLocaleString("ko-KR", { year: "2-digit", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false })} 기준` : undefined} className="whitespace-nowrap text-[17px] font-semibold leading-none tracking-tight text-[#1a1a1a]">워크업 {season} 입고 스케쥴</span>
              <a href={isAdmin ? "https://wjumun.com/admin/shop/item_list.php" : "https://wjumun.com/new_shop"} target="_blank" rel="noopener noreferrer" onClick={e => openOrderLink(isAdmin ? "https://wjumun.com/admin/shop/item_list.php" : "https://wjumun.com/new_shop", e)} title="W주문 열기"
                className={`relative shrink-0 rounded-full border px-2.5 py-1 text-[12px] font-bold leading-none after:absolute after:inset-x-0 after:-inset-y-2.5 ${isAdmin ? "border-[#c4430f] bg-[#c4430f] text-white" : "border-[#303236] bg-white text-[#303236]"}`}>{isAdmin ? "관리자 모드" : "대리점 모드"}</a>
              {isSuper && (
                <span role="status" title={wjFailed || undefined} className={`truncate text-[11px] ${wjFailed ? "text-[#c4430f]" : "text-[#6b645c]"}`}>
                  {wjTotal ? `주문: 오늘까지 W주문 · ${salesLabel(wjTotal)}` : wjFailed ? "W주문 불러오기 실패" : "W주문 불러오는 중…"}
                </span>
              )}
            </div>

            {/* 검색 */}
            <input ref={searchInputRef} type="text" value={searchQuery} onChange={e => setSearchQuery(e.target.value)}
              placeholder="상품명 / 코드 검색" aria-label="상품명 또는 코드 검색"
              className={`${searchOpen ? "" : "max-sm:hidden"} order-3 min-w-0 flex-1 sm:flex-none sm:w-52 lg:w-60 h-11 sm:h-10 rounded-md border border-gray-200 bg-white px-3 text-[16px] sm:text-[14px] text-gray-800 placeholder:text-gray-400 focus:outline-none focus:border-[#1a1a1a]`} />

            {/* 모바일 검색 열기/닫기 버튼 — 닫으면 검색어도 지운다 */}
            <button type="button" onClick={toggleSearch} aria-expanded={searchOpen} aria-label={searchOpen ? "검색 닫기" : "검색"}
              className="order-4 sm:hidden flex h-11 w-11 shrink-0 items-center justify-center rounded-md border border-gray-200 text-gray-600">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                {searchOpen ? <path d="M6 6l12 12M18 6L6 18" /> : <><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></>}
              </svg>
            </button>

            {/* 모바일 필터 토글 버튼 */}
            <button type="button" onClick={() => setFilterOpen(v => !v)} aria-expanded={filterOpen} aria-label="필터"
              className={`order-5 sm:hidden relative flex h-11 w-11 shrink-0 items-center justify-center rounded-md border ${filterOpen || activeFilterCount ? "bg-[#1a1a1a] border-[#1a1a1a] text-white" : "border-gray-200 text-gray-600"}`}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/><circle cx="9" cy="6" r="2" fill="currentColor"/><circle cx="15" cy="12" r="2" fill="currentColor"/><circle cx="8" cy="18" r="2" fill="currentColor"/></svg>
              {activeFilterCount > 0 && <span className="absolute -top-1.5 -right-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#e5541b] px-1 text-[10px] font-bold text-white">{activeFilterCount}</span>}
            </button>

            {/* 데스크탑 인라인 필터 (좁은 PC에서는 둘째 줄) */}
            <div className="hidden sm:flex flex-wrap sm:order-9 sm:basis-full xl:order-4 xl:basis-0 items-center gap-2 flex-1 min-w-0">
              {isPopup ? (
                <>
                {/* 1단계: 필터 종류 선택 → 2단계: 해당 값 선택. 선택된 필터는 칩으로 쌓이며 서로 AND 로 적용 */}
                <select value={filterKind} onChange={e => setFilterKind(e.target.value)}
                  aria-label="필터 종류"
                  className="h-10 w-[104px] shrink-0 border border-gray-200 px-1 text-[14px] rounded-md bg-white focus:outline-none focus:border-[#1a1a1a] text-gray-700">
                  <option value="">필터 선택</option>
                  {filterDefs.map(d => <option key={d.key} value={d.key}>{d.label}</option>)}
                </select>
                {activeFilterDef && (
                  <select value="" autoFocus
                    aria-label={`${activeFilterDef.label} 값`}
                    onChange={e => { if (e.target.value) { activeFilterDef.set(e.target.value); setFilterKind(""); } }}
                    className="h-10 w-[120px] shrink-0 border border-[#1a1a1a] px-1 text-[14px] rounded-md bg-white focus:outline-none text-gray-700">
                    <option value="">{activeFilterDef.label} 선택</option>
                    {activeFilterDef.options.map(o => <option key={o.v} value={o.v}>{o.l}</option>)}
                  </select>
                )}
                {filterDefs.filter(d => d.value !== "all").map(d => (
                  <button key={d.key} type="button" onClick={() => d.set("all")}
                    title="클릭하면 이 필터를 해제합니다"
                    className="flex items-center gap-1 min-w-0 max-w-[140px] whitespace-nowrap rounded-full bg-[#1a1a1a] text-white text-[13px] font-semibold px-2.5 py-1 hover:bg-gray-700">
                    <span className="truncate">{d.label}: {d.options.find(o => o.v === d.value)?.l ?? d.value}</span>
                    <span aria-hidden="true" className="text-[12px] opacity-70">×</span>
                  </button>
                ))}
                </>
              ) : (
                /* 일반 페이지: 필터를 펼쳐서 바로 선택 */
                filterDefs.map(d => (
                  <select key={d.key} value={d.value} onChange={e => d.set(e.target.value)} aria-label={d.label}
                    className="h-10 w-[108px] shrink-0 border border-[#ddd6cb] px-3 text-[14px] rounded-full bg-white focus:outline-none focus:border-[#1a1a1a] text-gray-700">
                    <option value="all">{d.label}</option>
                    {d.options.map(o => <option key={o.v} value={o.v}>{o.l}</option>)}
                  </select>
                ))
              )}
              {viewMode === "calendar" && (
                <button type="button" onClick={() => { setFilterThisWeek(v => !v); setPickedMonth(""); }} aria-pressed={filterThisWeek}
                  className={`h-10 shrink-0 whitespace-nowrap rounded-md border px-3 text-[13px] font-semibold transition-colors ${
                    filterThisWeek ? "bg-orange-500 border-orange-500 text-white" : "bg-white border-gray-200 text-gray-600 hover:border-gray-400"
                  }`}>
                  이번주 입고
                </button>
              )}
              {hasFilter && (
                <button onClick={resetFilters} className="text-[13px] text-gray-400 hover:text-[#1a1a1a] underline underline-offset-2 whitespace-nowrap shrink-0">초기화</button>
              )}
            </div>

            {/* 그룹 기준 + 보기 전환 */}
            <div className="order-7 ml-auto flex items-center gap-2 shrink-0 max-sm:w-full">
              {viewMode !== "gantt" && monthOptions.length > 0 && (
                <select value={shownMonth} onChange={e => selectMonth(e.target.value)} aria-label="월 선택"
                  className="order-3 h-11 w-[104px] shrink-0 cursor-pointer rounded-md border border-gray-200 bg-white px-2.5 text-[14px] font-bold text-[#1a1a1a] focus:outline-none focus:border-[#1a1a1a]">
                  <option value={ALL_MONTHS}>전체</option>
                  {monthOptions.map(key => <option key={key} value={key}>{monthLabel(key)}</option>)}
                </select>
              )}
              {isPopup ? (
                <div className={`${SEG_WRAP} max-sm:flex-1 max-sm:justify-between`}>
                  <span className="rounded bg-white px-3 py-2 text-[14px] font-semibold text-[#1a1a1a] shadow-sm whitespace-nowrap">캘린더</span>
                  <select value="" aria-label="뷰 변경 (새 창)"
                    onChange={e => {
                      const v = e.target.value;
                      if (!v) return;
                      // 새 창(탭 아님)으로 전체 페이지를 연다. popup 파라미터는 붙이지 않는다.
                      window.open(`${window.location.origin}/arrival${v === "timeline" ? "?view=timeline" : ""}`, "arrival_full", "width=1280,height=900,scrollbars=yes,resizable=yes");
                    }}
                    className="h-9 max-w-[110px] cursor-pointer rounded bg-transparent px-1 text-[13px] font-semibold text-gray-600 focus:outline-none">
                    <option value="" hidden>뷰 변경</option>
                    <option value="grid">이미지 (새 창)</option>
                    <option value="timeline">타임라인 (새 창)</option>
                  </select>
                </div>
              ) : (
                <div className={`order-1 ${SEG_WRAP} max-sm:flex-1`}>
                  <button onClick={() => setViewMode("grid")} className={segCls(viewMode === "grid")}>이미지</button>
                  <button onClick={() => setViewMode("timeline")} className={segCls(viewMode === "timeline")}>타임라인</button>
                  {/* 간트 버튼: 개선 예정, 임시 비노출 */}
                  <button onClick={() => setViewMode("calendar")} className={segCls(viewMode === "calendar")}>캘린더</button>
                </div>
              )}
            </div>
          </div>

          {/* ── Row 2: 관리자 정렬·도구 ── */}
          {isAdmin && canGroup && (
            <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-gray-100 pt-2">
              {([ ["sales","판매량순"], ["order","주문량순"] ] as ["sales" | "order", string][]).map(([key, label]) => (
                // 전체 누적 판매량/주문량순 (그룹 구분 없이 한 목록). 다시 누르면 해제
                <button key={key} onClick={() => { setSortKey(sortKey === key ? "" : key); setPickedMonth(""); }} aria-pressed={sortKey === key}
                  className={toolCls(sortKey === key)}>{label}</button>
              ))}
              <button onClick={() => setShowRank(true)} title="주문 순위" className={`flex items-center gap-1.5 ${toolCls(false)}`}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#c4430f" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 3v18h18"/><rect x="7" y="9" width="3" height="8"/><rect x="13" y="5" width="3" height="12"/></svg>
                주문 랭킹
              </button>
              <label className="ml-auto flex h-10 items-center gap-2 cursor-pointer select-none px-1">
                <input type="checkbox" checked={filterMarketing} onChange={e => setFilterMarketing(e.target.checked)}
                  className="w-4 h-4 accent-blue-500 cursor-pointer" />
                <span className={`text-[14px] font-semibold whitespace-nowrap ${filterMarketing ? "text-blue-500" : "text-gray-600"}`}>마케팅</span>
              </label>
              {/* 관리자 PC: 정렬 기준 버튼은 마케팅 옆에 둔다 */}
              <span className="max-sm:hidden flex items-center border-l border-[#d9d6cf] pl-3">{groupToggle}</span>
            </div>
          )}

          {/* ── Row 2: 모바일 펼침 필터 ── */}
          {filterOpen && (
            <div className="sm:hidden mt-2 pt-2 border-t border-gray-100 flex flex-wrap gap-2">
              <select value={filterBrand} onChange={e => setFilterBrand(e.target.value)}
                className="border border-gray-200 px-2.5 py-1.5 text-[14px] rounded-lg bg-white focus:outline-none focus:border-[#1a1a1a] text-gray-700 flex-1 min-w-[100px]">
                <option value="all">브랜드</option>
                {brands.map(b => <option key={b} value={b}>{b}</option>)}
              </select>
              <select value={filterCategory} onChange={e => setFilterCategory(e.target.value)}
                className="border border-gray-200 px-2.5 py-1.5 text-[14px] rounded-lg bg-white focus:outline-none focus:border-[#1a1a1a] text-gray-700 flex-1 min-w-[100px]">
                <option value="all">카테고리</option>
                {categories.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
              <select value={filterSize} onChange={e => setFilterSize(e.target.value)}
                className="border border-gray-200 px-2.5 py-1.5 text-[14px] rounded-lg bg-white focus:outline-none focus:border-[#1a1a1a] text-gray-700 flex-1 min-w-[100px]">
                <option value="all">사이즈</option>
                {sizes.map(z => <option key={z} value={z}>{z}</option>)}
              </select>
              <select value={filterStatus} onChange={e => setFilterStatus(e.target.value)}
                className="border border-gray-200 px-2.5 py-1.5 text-[14px] rounded-lg bg-white focus:outline-none focus:border-[#1a1a1a] text-gray-700 flex-1 min-w-[100px]">
                <option value="all">상태</option>
                <option value="입고예정">입고예정</option>
                <option value="입고완료">입고완료</option>
                <option value="일정미표기">일정미정</option>
              </select>
              <div className="flex items-center gap-2 w-full flex-wrap">
                {hasFilter && (
                  <button onClick={resetFilters} className="text-[14px] text-gray-400 hover:text-[#1a1a1a] underline underline-offset-2 font-medium">초기화</button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ── 본문 ── */}
      <div className={`${PAGE_X_PAD} pt-1 pb-4`}>
        {/* 모바일 캘린더: 이번주 체크박스 — 고정영역을 줄이려고 본문 맨 위에 두어 함께 스크롤된다 */}
        {viewMode === "calendar" && (
          <div className="sm:hidden flex items-center justify-between gap-3">
          <label className="flex min-h-[44px] items-center gap-2 cursor-pointer select-none">
            <input type="checkbox" checked={filterThisWeek} onChange={e => { setFilterThisWeek(e.target.checked); setPickedMonth(""); }}
              className="w-4 h-4 accent-orange-500 cursor-pointer" />
            <span className={`text-[14px] font-semibold ${filterThisWeek ? "text-orange-500" : "text-gray-500"}`}>
              이번주 입고 예정 품목
            </span>
          </label>
          {syncLabel && <span className="text-[12px] text-[#6b645c] tabular-nums">{syncLabel}</span>}
          </div>
        )}
        {canGroup && !toggleInWeekHeader && !isAdmin && (
          <div className="flex justify-end pt-3">{groupToggle}</div>
        )}
        {viewProducts.length === 0 ? (
          <div className="py-32 text-center">
            <p className="text-[15px] text-gray-400">조건에 맞는 상품이 없습니다.</p>
            <button onClick={resetFilters} className="mt-3 text-[14px] text-[#1a1a1a] underline underline-offset-2">필터 초기화</button>
          </div>
        ) : viewMode === "grid" ? (
          <GridView grouped={viewGroups} groupMode={groupMode} onSelect={setSelectedProduct} showMarketing={isAdmin && filterMarketing} showRates={isAdmin} ranks={isAdmin ? salesRanks : undefined} sortLabel={sortKey === "sales" ? "판매량순" : sortKey === "order" ? "주문량순" : ""} qtyMode={isAdmin && !!sortKey} headerAction={toggleInWeekHeader ? groupToggle : undefined} />
        ) : viewMode === "timeline" ? (
          <TimelineView products={viewProducts} onSelect={setSelectedProduct} showMarketing={false} showRates={isAdmin} />
        ) : viewMode === "gantt" ? (
          <GanttView products={viewProducts} onSelect={setSelectedProduct} showMarketing={isAdmin && filterMarketing} />
        ) : (
          <CalendarSection products={viewProducts} onSelect={setSelectedProduct} showMarketing={false} thisWeekRange={thisWeekRange} filterThisWeek={filterThisWeek} openOrderLink={openOrderLink} syncLabel={syncLabel} />
        )}

        {showLogin && (
          <div className="relative mt-8 flex justify-center border-t border-[#e7e2d9] pt-3">
            <button type="button"
              onClick={() => loggedIn ? doLogout() : setLoginOpen(v => !v)}
              className="min-h-[44px] px-4 text-[13px] text-gray-500 hover:text-[#1a1a1a] whitespace-nowrap transition-colors">
              {loggedIn ? "로그아웃" : "로그인"}
            </button>
            {loginOpen && !loggedIn && (
              <form onSubmit={submitLogin} className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1 w-56 bg-white border border-gray-200 rounded-lg shadow-lg p-2.5 flex flex-col gap-1.5 z-40">
                <input type="email" value={loginEmail} onChange={e => setLoginEmail(e.target.value)} placeholder="이메일" autoComplete="username"
                  className="border border-gray-200 rounded-md px-2 py-1.5 text-[16px] sm:text-[14px] focus:outline-none focus:border-[#1a1a1a]" />
                <input type="password" value={loginPw} onChange={e => setLoginPw(e.target.value)} placeholder="비밀번호" autoComplete="current-password"
                  className="border border-gray-200 rounded-md px-2 py-1.5 text-[16px] sm:text-[14px] focus:outline-none focus:border-[#1a1a1a]" />
                {loginError && <p className="text-[12px] text-red-500">{loginError}</p>}
                <button type="submit" disabled={loginBusy}
                  className="bg-[#1a1a1a] text-white text-[13px] font-semibold rounded-md py-1.5 disabled:opacity-50">
                  {loginBusy ? "확인 중…" : "로그인"}
                </button>
              </form>
            )}
          </div>
        )}
      </div>

      {isAdmin && showRank && (
        <OrderRankModal products={filtered} loadWjumun={isSuper} onClose={() => setShowRank(false)} onSelect={setSelectedProduct} />
      )}
      {selectedProduct && (
        <ProductModal product={selectedProduct} onClose={() => setSelectedProduct(null)} openOrderLink={openOrderLink} isAdmin={isAdmin} loggedIn={loggedIn} />
      )}
    </div>
  );
}
