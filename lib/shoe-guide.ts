// 안전화 가이드(인쇄용 A3) 데이터 모델과 자동 배치 로직. 서버·클라이언트 공용(순수 함수만).
// 핵심 규칙: 제품 1개 = 칩 1개. 가격대·높이 구간·개수·페이지 수는 모두 칩 목록에서 계산하므로
// 칩을 추가·삭제·수정하면 표지 목차, 구간 제목의 "N개 제품", 페이지 나눔이 함께 바뀐다.
import { SEED_GLOSSARY, SEED_ITEMS, SEED_SPEC_BOXES, SEED_SPEC_DESC } from "./shoe-guide-seed";

export const SHOE_GUIDE_SECTION = "shoe_guide";

export type ShoeItem = {
  id: string;
  brand: string;
  model: string;
  price: number;
  sizes: string; // 예: 230~300
  grade: string; // 경작업용 · 보통작업용 · 중작업용
  inch: number; // 높이(인치). 구간 분류에 쓰며, 7 이상은 칩에 숫자를 표시하지 않는다(장화·부츠).
  closure: string; // 끈 · 다이얼 · 슬립온 …
  material: string; // 토캡 · 내답판. 예: 스틸캡 · 케블라
  tags: string[]; // "[SRC] 미끄럼방지" 처럼 "+" 없이 입력
  image: string;
  hidden?: boolean;
  memo?: string; // 검토 메모(미리보기에만 표시, 인쇄 제외). 체크하면 지워진다.
};

export type Tier = { key: string; name: string; sub: string; range: string; min: number; cols: number };
export type HeightGroup = { key: string; label: string; mark: string; line1: string; line2: string; minInch: number; maxInch: number };
export type GlossaryRow = { term: string; meaning: string; easy: string };
export type GlossarySection = { no: string; title: string; sub: string; rows: GlossaryRow[] };
export type SpecBox = { no: string; title: string; rows: { label: string; name: string; text: string }[] };

export type GuideConfig = {
  headLabel: string;
  mapLabel: string; // {total} 사용 가능
  coverTitle: string; // 줄바꿈 = 두 줄
  coverIntro: string; // {tiers} {tierCount} {total} 사용 가능
  footnote: string;
  textScale: number; // 제품 칩 글자 크기 배율(%) — 100 = 자동 맞춤 기준
  legend: { code: string; text: string }[];
  tiers: Tier[];
  groups: HeightGroup[];
  pageGroups: string[][]; // 한 페이지에 함께 놓을 가격대(tier.key) 묶음
  brandColors: Record<string, string>;
  glossaryTitle: string;
  glossary: GlossarySection[];
  specTitle: string;
  specDesc: string;
  specBoxes: SpecBox[];
  items: ShoeItem[];
};

export const DEFAULT_GUIDE: GuideConfig = {
  headLabel: "WORKUP 안전화 가이드 · SAFETY SHOE MAP",
  mapLabel: "SAFETY SHOE MAP / {total} MODELS",
  coverTitle: "안전화\n가이드",
  coverIntro:
    "WORKUP이 현장 기준으로 정리한, 가격대와 높이(인치)로 한눈에 고르는 안전화 가이드입니다. {tiers} {tierCount}개 가격대, 총 {total}개 모델을 소개합니다. 4인치 단화부터 7인치 이상 장화·부츠까지, 현장과 용도에 맞는 제품을 한 장에서 비교하고 뒷면의 용어 정의와 소재 스펙 가이드로 인증·소재 기준까지 확인할 수 있습니다.",
  footnote: "판매가(VAT 포함) 기준 · 매장 사정에 따라 변동될 수 있습니다",
  textScale: 90,
  legend: [
    { code: "SRC", text: "최상위 미끄럼" },
    { code: "WR", text: "생활방수" },
    { code: "ESD", text: "정전기" },
    { code: "EH", text: "절연" },
  ],
  tiers: [
    { key: "value", name: "VALUE", sub: "실속형", range: "3~5만원대", min: 0, cols: 7 },
    { key: "standard", name: "STANDARD", sub: "스탠다드", range: "6~8만원대", min: 60000, cols: 3 },
    { key: "premium", name: "PREMIUM", sub: "프리미엄", range: "9만원 이상", min: 90000, cols: 6 },
  ],
  groups: [
    { key: "g4", label: "단화", mark: "4", line1: "기동성 · 경량성", line2: "실내 · 물류 · 경작업", minInch: 0, maxInch: 4 },
    { key: "g56", label: "중단화", mark: "5–6", line1: "발목 보호 · 안정성", line2: "현장 · 제조 표준", minInch: 5, maxInch: 6 },
    { key: "g7", label: "장화 · 부츠", mark: "7+", line1: "완전방수 · 방한", line2: "침수 · 혹한기 현장", minInch: 7, maxInch: 99 },
  ],
  pageGroups: [["value"], ["standard", "premium"]],
  brandColors: {
    "SAFETY JOGGER": "#f2c200",
    VENTURA: "#e5432d",
    MUNDO: "#b88a5e",
    VOWZ: "#3f7a4a",
    GRBD: "#19b2ad",
    HESTY: "#ef7d1c",
    DEWALT: "#d4382c",
    UNIKHAN: "#e9742b",
  },
  glossaryTitle: "용어 정의",
  glossary: SEED_GLOSSARY,
  specTitle: "소재 스펙 가이드",
  specDesc: SEED_SPEC_DESC,
  specBoxes: SEED_SPEC_BOXES,
  items: SEED_ITEMS,
};

// ───────── 입력 정리 ─────────
const MAX_ITEMS = 400;
const str = (v: unknown, max: number, fallback = ""): string => (typeof v === "string" ? v.slice(0, max) : fallback);
const num = (v: unknown, fallback: number): number => (typeof v === "number" && Number.isFinite(v) ? v : fallback);
const arr = <T,>(v: unknown, fallback: T[]): T[] => (Array.isArray(v) ? (v as T[]) : fallback);
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" ? (v as Record<string, unknown>) : {});

export function normalizeGuide(raw: unknown): GuideConfig {
  const r = obj(raw);
  if (!Object.keys(r).length) return DEFAULT_GUIDE;
  const d = DEFAULT_GUIDE;

  const tiers = arr<unknown>(r.tiers, d.tiers).slice(0, 8).map((t, i) => {
    const o = obj(t);
    return {
      key: str(o.key, 30) || `tier${i + 1}`,
      name: str(o.name, 30),
      sub: str(o.sub, 30),
      range: str(o.range, 40),
      min: Math.max(0, num(o.min, 0)),
      cols: Math.min(12, Math.max(1, Math.round(num(o.cols, 6)))),
    };
  });
  const groups = arr<unknown>(r.groups, d.groups).slice(0, 8).map((g, i) => {
    const o = obj(g);
    return {
      key: str(o.key, 30) || `g${i + 1}`,
      label: str(o.label, 30),
      mark: str(o.mark, 12),
      line1: str(o.line1, 40),
      line2: str(o.line2, 40),
      minInch: num(o.minInch, 0),
      maxInch: num(o.maxInch, 99),
    };
  });
  const items = arr<unknown>(r.items, d.items).slice(0, MAX_ITEMS).map((it, i) => {
    const o = obj(it);
    return {
      id: str(o.id, 40) || `i${Date.now()}${i}`,
      brand: str(o.brand, 40),
      model: str(o.model, 60),
      price: Math.max(0, Math.round(num(o.price, 0))),
      sizes: str(o.sizes, 20),
      grade: str(o.grade, 20),
      inch: num(o.inch, 4),
      closure: str(o.closure, 30),
      material: str(o.material, 60),
      tags: arr<unknown>(o.tags, []).filter((t): t is string => typeof t === "string").map((t) => t.slice(0, 40)).slice(0, 8),
      image: typeof o.image === "string" && /^(https?:\/\/|\/)/.test(o.image) ? o.image.slice(0, 600) : "",
      hidden: o.hidden === true,
      memo: str(o.memo, 400),
    } satisfies ShoeItem;
  });
  const colors: Record<string, string> = {};
  for (const [k, v] of Object.entries(obj(r.brandColors))) if (typeof v === "string" && /^#[0-9a-fA-F]{3,8}$/.test(v)) colors[k.slice(0, 40)] = v;

  return {
    headLabel: str(r.headLabel, 80, d.headLabel),
    mapLabel: str(r.mapLabel, 80, d.mapLabel),
    coverTitle: str(r.coverTitle, 40, d.coverTitle),
    coverIntro: str(r.coverIntro, 800, d.coverIntro),
    footnote: str(r.footnote, 200, d.footnote),
    textScale: Math.min(130, Math.max(60, num(r.textScale, d.textScale))),
    legend: arr<unknown>(r.legend, d.legend).slice(0, 8).map((l) => ({ code: str(obj(l).code, 12), text: str(obj(l).text, 20) })),
    tiers: tiers.length ? tiers : d.tiers,
    groups: groups.length ? groups : d.groups,
    pageGroups: arr<unknown>(r.pageGroups, d.pageGroups).slice(0, 8).map((g) => arr<unknown>(g, []).filter((k): k is string => typeof k === "string")),
    brandColors: Object.keys(colors).length ? colors : d.brandColors,
    glossaryTitle: str(r.glossaryTitle, 40, d.glossaryTitle),
    glossary: arr<unknown>(r.glossary, d.glossary).slice(0, 20).map((s) => {
      const o = obj(s);
      return {
        no: str(o.no, 6),
        title: str(o.title, 40),
        sub: str(o.sub, 20),
        rows: arr<unknown>(o.rows, []).slice(0, 30).map((x) => ({ term: str(obj(x).term, 60), meaning: str(obj(x).meaning, 300), easy: str(obj(x).easy, 300) })),
      };
    }),
    specTitle: str(r.specTitle, 40, d.specTitle),
    specDesc: str(r.specDesc, 300, d.specDesc),
    specBoxes: arr<unknown>(r.specBoxes, d.specBoxes).slice(0, 8).map((b) => {
      const o = obj(b);
      return {
        no: str(o.no, 6),
        title: str(o.title, 60),
        rows: arr<unknown>(o.rows, []).slice(0, 12).map((x) => ({ label: str(obj(x).label, 40), name: str(obj(x).name, 60), text: str(obj(x).text, 400) })),
      };
    }),
    items,
  };
}

export function validateGuide(c: GuideConfig): string[] {
  const errors: string[] = [];
  const ids = new Set<string>();
  for (const it of c.items) {
    if (ids.has(it.id)) errors.push(`중복된 제품 ID: ${it.id}`);
    ids.add(it.id);
    if (!it.model.trim()) errors.push("모델명이 비어 있는 제품이 있습니다.");
  }
  const keys = new Set(c.tiers.map((t) => t.key));
  if (keys.size !== c.tiers.length) errors.push("가격대 키가 중복되었습니다.");
  return errors.slice(0, 5);
}

// ───────── 분류 ─────────
export function sortedTiers(c: GuideConfig): Tier[] {
  return [...c.tiers].sort((a, b) => a.min - b.min);
}
export function tierOf(c: GuideConfig, price: number): Tier {
  const t = sortedTiers(c);
  let hit = t[0];
  for (const x of t) if (price >= x.min) hit = x;
  return hit;
}
export function groupOf(c: GuideConfig, inch: number): HeightGroup {
  return c.groups.find((g) => inch >= g.minInch && inch <= g.maxInch) ?? c.groups.find((g) => g.maxInch >= inch) ?? c.groups[c.groups.length - 1];
}
export function visibleItems(c: GuideConfig): ShoeItem[] {
  return c.items.filter((i) => !i.hidden);
}
export function formatPrice(n: number): string {
  return `${String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ",")}원`;
}
export function chipLine1(i: ShoeItem): string {
  const head = `${i.grade}${i.inch < 7 && i.inch > 0 ? ` ${i.inch}인치` : ""}`.trim();
  return [head, i.closure].filter(Boolean).join(" · ");
}
export function splitTag(tag: string): { code: string; rest: string } {
  const m = tag.match(/^(\[[^\]]+\])\s*(.*)$/);
  return m ? { code: m[1], rest: m[2] } : { code: "", rest: tag };
}

export type Counts = { total: number; byTier: Record<string, number>; byGroup: Record<string, number> };
export function countGuide(c: GuideConfig): Counts {
  const byTier: Record<string, number> = {}, byGroup: Record<string, number> = {};
  const v = visibleItems(c);
  for (const t of c.tiers) byTier[t.key] = 0;
  for (const g of c.groups) byGroup[g.key] = 0;
  for (const it of v) {
    byTier[tierOf(c, it.price).key]++;
    byGroup[groupOf(c, it.inch).key]++;
  }
  return { total: v.length, byTier, byGroup };
}

export function fillTokens(text: string, c: GuideConfig, counts: Counts): string {
  const shown = sortedTiers(c).filter((t) => counts.byTier[t.key] > 0);
  return text
    .replaceAll("{total}", String(counts.total))
    .replaceAll("{tierCount}", String(shown.length))
    .replaceAll("{tiers}", shown.map((t) => t.name).join(" · "));
}

// ───────── 자동 배치 (mm) ─────────
// 원본 시안(A3) 실측값(mm): 구간 구분선 y=56.1, 칩 61.9×(가로 칸 피치 33.3), 행 간격 3.1
export const PAGE = { w: 297, h: 420, marginX: 14.1, bodyTop: 32, bodyBottom: 416.5 } as const;
export const BLEED = 3; // 인쇄소 제출용 도련(재단 여유) 사방 3mm
export const CHIP = { rowH: 61.9, rowGap: 0, padTop: 0, padBottom: 2.4 } as const;

// scale(k<1): 한 페이지에 다 안 들어가면 칩을 비례 축소(최소 MIN_SCALE)해서 한 페이지에 맞춘다.
export const MIN_SCALE = 0.72;
export const PHOTO_MM = 22.5, PHOTO_MIN_MM = 17, MAX_TEXT_ZOOM = 1.2; // 사진 기본/최소 높이, 글자 확대 상한
export const MAX_STRETCH = 30; // 칩 한 행당 최대로 늘릴 높이(mm)
export function sectionHeight(rows: number, k = 1, rowH: number = CHIP.rowH): number {
  return CHIP.padTop + rows * rowH * k + (rows - 1) * CHIP.rowGap + CHIP.padBottom * k;
}

// 칩 높이: 고정 영역(사진·이름·가격·스펙) + 태그 줄 수 × 줄높이 + 아래 여백. 태그가 가장 많은 칩에 맞춰 아래 빈 공간을 없앤다.
const CHIP_FIXED_MM = 46.3, CHIP_TAG_MM = 3.7, CHIP_BOTTOM_MM = 4.5; // 줄바꿈이 생길 때를 위한 여유 포함
export function chipRowH(c: GuideConfig): number {
  const maxTags = Math.max(0, ...visibleItems(c).map((it) => it.tags.length));
  return Math.min(CHIP.rowH + 6, CHIP_FIXED_MM + CHIP_TAG_MM * maxTags + CHIP_BOTTOM_MM);
}

export type LaidTier = { tier: Tier; count: number };
export type LaidSection = { group: HeightGroup; groupTotal: number; rows: number; cells: ShoeItem[][]; continued: boolean };
export type LaidPage = { tiers: LaidTier[]; sections: LaidSection[]; shared: boolean; scale: number; rowH: number; extra: number; ts: number; phH: number };

// 칩 목록 → 페이지별 배치. 구간이 남은 높이에 안 들어가면 행 단위로 다음 페이지로 넘긴다.
export function layoutProducts(c: GuideConfig): LaidPage[] {
  const counts = countGuide(c);
  const all = sortedTiers(c);
  const known = new Set(all.map((t) => t.key));
  const used = new Set<string>();
  const pageGroups: string[][] = [];
  for (const g of c.pageGroups) {
    const keys = g.filter((k) => known.has(k) && !used.has(k));
    keys.forEach((k) => used.add(k));
    if (keys.length) pageGroups.push(keys);
  }
  for (const t of all) if (!used.has(t.key)) pageGroups.push([t.key]); // 묶음에서 빠진 가격대도 누락 없이 출력

  const items = visibleItems(c); // 순서는 편집기의 목록 순서(수동 정렬)를 그대로 따른다
  const pages: LaidPage[] = [];
  const rowH = chipRowH(c);

  for (const keys of pageGroups) {
    const tiers = keys.map((k) => all.find((t) => t.key === k)!).filter((t) => counts.byTier[t.key] > 0);
    if (!tiers.length) continue;
    const laidTiers: LaidTier[] = tiers.map((t) => ({ tier: t, count: counts.byTier[t.key] }));
    const shared = tiers.length > 1;

    // 구간(높이 그룹)별로 가격대마다 칩을 모은다.
    const pending: LaidSection[] = [];
    for (const g of c.groups) {
      const cells = tiers.map((t) => items.filter((it) => tierOf(c, it.price).key === t.key && groupOf(c, it.inch).key === g.key));
      if (!cells.some((x) => x.length)) continue;
      const rows = Math.max(...cells.map((x, i) => Math.ceil(x.length / tiers[i].cols)));
      pending.push({ group: g, groupTotal: counts.byGroup[g.key], rows, cells, continued: false });
    }

    // 기본 크기로 한 페이지에 안 들어가면, 칩을 줄여서라도 한 페이지에 맞춘다(제품이 다음 페이지로 밀리지 않게).
    const room = PAGE.bodyBottom - PAGE.bodyTop;
    const needed = (k: number) => pending.reduce((sum, sec) => sum + sectionHeight(sec.rows, k, rowH), 0);
    if (needed(1) > room) {
      let k = 1;
      while (k > MIN_SCALE && needed(k) > room) k = Math.round((k - 0.01) * 100) / 100;
      if (needed(k) <= room) {
        pages.push({ tiers: laidTiers, sections: pending, shared, scale: k, rowH, extra: 0, ts: c.textScale / 100, phH: PHOTO_MM });
        continue;
      }
    }

    let page: LaidPage = { tiers: laidTiers, sections: [], shared, scale: 1, rowH, extra: 0, ts: c.textScale / 100, phH: PHOTO_MM };
    let remain = room;
    const flush = () => {
      pages.push(page);
      page = { tiers: laidTiers, sections: [], shared, scale: 1, rowH, extra: 0, ts: c.textScale / 100, phH: PHOTO_MM };
      remain = PAGE.bodyBottom - PAGE.bodyTop;
    };
    while (pending.length) {
      const sec = pending[0];
      let fit = sec.rows;
      while (fit > 0 && sectionHeight(fit, 1, rowH) > remain) fit--;
      if (fit === 0) {
        if (page.sections.length) { flush(); continue; }
        fit = 1; // 빈 페이지에서도 1행이 안 들어가는 비정상 설정은 1행씩 강제 배치
      }
      if (fit >= sec.rows) {
        page.sections.push(sec);
        remain -= sectionHeight(sec.rows, 1, rowH);
        pending.shift();
      } else {
        page.sections.push({ ...sec, rows: fit, cells: sec.cells.map((x, i) => x.slice(0, fit * tiers[i].cols)) });
        pending[0] = { ...sec, rows: sec.rows - fit, continued: true, cells: sec.cells.map((x, i) => x.slice(fit * tiers[i].cols)) };
        flush();
      }
    }
    if (page.sections.length) pages.push(page);
  }
  // 남는 세로 공간은 칩(사진 영역) 높이로 채워서 구간 박스가 페이지 아래까지 꽉 차게 한다.
  const room = PAGE.bodyBottom - PAGE.bodyTop;
  for (const pg of pages) {
    if (pg.scale < 1 || !pg.sections.length) continue;
    const rows = pg.sections.reduce((n, sec) => n + sec.rows, 0);
    const used = pg.sections.reduce((n, sec) => n + sectionHeight(sec.rows, 1, rowH), 0);
    pg.extra = Math.max(0, Math.min(MAX_STRETCH, (room - used) / rows));
    // 사진보다 글자가 중요하므로 늘어난 높이는 글자 영역(확대)에 먼저 쓰고, 남는 만큼만 사진에 준다.
    const R = rowH + pg.extra, tb = rowH - PHOTO_MM;
    pg.ts = Math.max(1, Math.min(MAX_TEXT_ZOOM, (R - PHOTO_MIN_MM) / tb)) * (c.textScale / 100);
    pg.phH = Math.min(R - PHOTO_MIN_MM / 2, R - pg.ts * tb);
  }
  return pages;
}

// 같은 가격대·높이 구간 안에서 가격 순서에 맞는 자리에 끼워 넣는다(새 칩·구간이 바뀐 칩). 이후엔 편집기에서 수동으로 순서를 바꿀 수 있다.
export function insertByPrice(c: GuideConfig, items: ShoeItem[], n: ShoeItem): ShoeItem[] {
  const tk = tierOf(c, n.price).key, gk = groupOf(c, n.inch).key;
  const same = (i: ShoeItem) => tierOf(c, i.price).key === tk && groupOf(c, i.inch).key === gk;
  const rest = items.filter((i) => i.id !== n.id);
  const next = rest.findIndex((i) => same(i) && i.price > n.price);
  if (next >= 0) return [...rest.slice(0, next), n, ...rest.slice(next)];
  let last = -1;
  rest.forEach((i, x) => { if (same(i)) last = x; });
  return last >= 0 ? [...rest.slice(0, last + 1), n, ...rest.slice(last + 1)] : [n, ...rest];
}

// 편집기에서 새 칩을 만들 때 쓰는 기본값
export function blankItem(): ShoeItem {
  return {
    id: `i${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    brand: "", model: "", price: 0, sizes: "230~300", grade: "보통작업용", inch: 4, closure: "끈", material: "스틸캡 · 케블라", tags: [], image: "",
  };
}

// ───────── 수정 내역(저장 전후 비교) ─────────
const ITEM_FIELD_LABEL: Record<string, string> = {
  brand: "브랜드", model: "모델명", price: "가격", sizes: "사이즈", grade: "작업 등급", inch: "인치", closure: "결속",
  material: "소재", tags: "특징", image: "사진", hidden: "숨김", memo: "메모",
};
const CONFIG_LABEL: Record<string, string> = {
  headLabel: "상단 라벨", mapLabel: "표지 문구", coverTitle: "표지 제목", coverIntro: "표지 소개문", footnote: "하단 안내문",
  legend: "KEY 범례", tiers: "가격대 설정", groups: "높이 구간 설정", pageGroups: "페이지 구성", brandColors: "브랜드 색상",
  glossaryTitle: "용어 정의 제목", glossary: "용어 정의 내용", specTitle: "소재 스펙 제목", specDesc: "소재 스펙 설명", specBoxes: "소재 스펙 내용",
};
const MAX_DIFF_LINES = 80;

function showValue(key: string, v: unknown): string {
  if (key === "price" && typeof v === "number") return `${v.toLocaleString("ko-KR")}원`;
  if (key === "inch") return `${v}인치`;
  if (key === "image") return v ? "변경됨" : "없음";
  if (key === "hidden") return v ? "숨김" : "표시";
  if (Array.isArray(v)) return v.join(", ") || "없음";
  return v === "" || v == null ? "없음" : String(v);
}

// 이전 저장본과 새 저장본을 비교해 사람이 읽을 수 있는 변경 목록을 만든다. 변경이 없으면 빈 배열.
export function diffGuide(prev: GuideConfig, next: GuideConfig): string[] {
  const lines: string[] = [];
  const name = (i: ShoeItem) => `${i.brand} ${i.model}`.trim();
  const prevById = new Map(prev.items.map((i) => [i.id, i]));
  const nextById = new Map(next.items.map((i) => [i.id, i]));
  for (const i of next.items) if (!prevById.has(i.id)) lines.push(`제품 추가: ${name(i)} (${formatPrice(i.price)})`);
  for (const i of prev.items) if (!nextById.has(i.id)) lines.push(`제품 삭제: ${name(i)}`);
  for (const n of next.items) {
    const p = prevById.get(n.id);
    if (!p) continue;
    for (const key of Object.keys(ITEM_FIELD_LABEL)) {
      const a = (p as Record<string, unknown>)[key], b = (n as Record<string, unknown>)[key];
      if (JSON.stringify(a ?? "") === JSON.stringify(b ?? "")) continue;
      lines.push(key === "image" ? `${name(n)}: 사진 변경` : `${name(n)}: ${ITEM_FIELD_LABEL[key]} ${showValue(key, a)} → ${showValue(key, b)}`);
    }
  }
  const common = next.items.filter((i) => prevById.has(i.id)).map((i) => i.id).join("|");
  const before = prev.items.filter((i) => nextById.has(i.id)).map((i) => i.id).join("|");
  if (common !== before) lines.push("제품 순서 변경");
  for (const key of Object.keys(CONFIG_LABEL)) {
    const a = (prev as Record<string, unknown>)[key], b = (next as Record<string, unknown>)[key];
    if (JSON.stringify(a) !== JSON.stringify(b)) lines.push(`${CONFIG_LABEL[key]} 수정`);
  }
  if (prev.textScale !== next.textScale) lines.push(`칩 글자 크기 ${prev.textScale}% → ${next.textScale}%`);
  return lines.length > MAX_DIFF_LINES ? [...lines.slice(0, MAX_DIFF_LINES), `외 ${lines.length - MAX_DIFF_LINES}건`] : lines;
}

// 제품별 변경 요약(제품 id → 변경 문구). 수정 요청 링크로 들어온 사람이 저장하면 칩 메모로 남기는 데 쓴다.
export function itemChangeNotes(prev: GuideConfig, next: GuideConfig): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  const prevById = new Map(prev.items.map((i) => [i.id, i]));
  for (const n of next.items) {
    const p = prevById.get(n.id);
    if (!p) { out[n.id] = ["새로 추가됨"]; continue; }
    const notes: string[] = [];
    for (const key of Object.keys(ITEM_FIELD_LABEL)) {
      if (key === "memo") continue;
      const a = (p as Record<string, unknown>)[key], b = (n as Record<string, unknown>)[key];
      if (JSON.stringify(a ?? "") === JSON.stringify(b ?? "")) continue;
      notes.push(key === "image" ? "사진 변경" : `${ITEM_FIELD_LABEL[key]} ${showValue(key, a)} → ${showValue(key, b)}`);
    }
    if (notes.length) out[n.id] = notes;
  }
  return out;
}
