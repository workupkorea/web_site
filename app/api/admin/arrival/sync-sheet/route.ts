import { NextResponse } from "next/server";
import type { ArrivalStatus, ArrivalProduct } from "@/lib/arrival";
import { replaceAllProducts, archiveSalesSnapshot, archiveWeeklySales, cleanupOrphanOverrides, getArrivalProducts, getSeasonSnapshotCodes, getSeasonConfig, saveSeasonConfig, saveSeasonSnapshot, listSnapshotSeasons } from "@/lib/arrival";
import { SEASON_NAME } from "@/lib/arrival-season";
import { getAdminMember, isSuperAdmin } from "@/lib/admin-auth";
import { kstDate } from "@/lib/kst";

export const dynamic = "force-dynamic";

// 구글 시트가 느리거나 일시적으로 응답이 없을 때 요청이 무한정 걸려있지 않도록 타임아웃을 두고,
// 일시적인 네트워크 오류는 몇 번 재시도한다 (점주님들이 보는 화면이라 동기화 실패로 인한 중단을 최소화).
async function fetchCSVWithRetry(url: string, retries = 2, timeoutMs = 15000): Promise<Response> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, { cache: "no-store", signal: controller.signal });
      clearTimeout(timer);
      return res;
    } catch (e) {
      clearTimeout(timer);
      lastErr = e;
      if (attempt < retries) await new Promise(r => setTimeout(r, 1000 * (attempt + 1)));
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
}

const YEAR = 2026;

// ─── CSV 파서 ─────────────────────────────────────────────────────────────────
function parseCSV(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; }
        else inQuotes = false;
      } else {
        field += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(field); field = "";
      } else if (ch === '\n') {
        row.push(field); rows.push(row); row = []; field = "";
      } else if (ch !== '\r') {
        field += ch;
      }
    }
  }
  if (row.length > 0 || field) { row.push(field); rows.push(row); }
  return rows;
}

// ─── 날짜 파싱 ────────────────────────────────────────────────────────────────
// H열 매장입고일(정렬 기준): "9/15" 단일 셀 형식 또는 구분 셀 형식 모두 처리
function parseArrivalDate(dateCell: string, _unused?: string): [string, ArrivalStatus] {
  const mc = dateCell.trim();

  if (!mc || mc === "-" || mc === "대기") {
    return mc === "대기" ? ["", "대기"] : ["", "일정미표기"];
  }

  try {
    let month = NaN;
    let day = NaN;

    if (mc.includes("/")) {
      // "9/15" 또는 "09/15" 형식
      const parts = mc.split("/").map(s => parseInt(s.trim(), 10));
      month = parts[0];
      day = parts[1];
    } else if (mc.includes(".")) {
      // "9.15" 형식
      const parts = mc.split(".").filter(Boolean).map(s => parseInt(s.trim(), 10));
      month = parts[0];
      day = parts[1] ?? NaN;
    } else {
      // 월만 있는 경우 ("9월") → 일정미표기
      month = parseInt(mc.replace("월", "").trim(), 10);
    }

    if (isNaN(month) || isNaN(day)) return ["", "일정미표기"];

    const d = `${YEAR}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    const status: ArrivalStatus = d <= kstDate() ? "입고완료" : "입고예정";
    return [d, status];
  } catch {
    return ["", "일정미표기"];
  }
}

// "58%" → 58, 빈 칸/비숫자 → null
function parseRate(s: string): number | null {
  const n = parseFloat((s ?? "").replace(/[%,\s]/g, ""));
  return isNaN(n) ? null : n;
}

function parsePrice(s: string): number {
  const n = parseInt(s.replace(/,/g, "").trim(), 10);
  return isNaN(n) ? 0 : n;
}

// ─── 주차별 주문·판매 열 ──────────────────────────────────────────────────────
// 시트 3행에 "8/10~8/16" 같은 주 라벨이 (주문 열, 판매 열) 한 쌍의 첫 칸에 있다. 주마다 오른쪽에 열이 추가된다.
// 값은 그 주의 증분이며, 최신 주는 수식 오류("#REF!")일 수 있어 숫자가 아니면 건너뛴다.
const WEEK_COL_START = 57;
const WEEK_LABEL = /^(\d{1,2})\/(\d{1,2})\s*~\s*(\d{1,2})\/(\d{1,2})$/;

interface WeekCol { orderIdx: number; salesIdx: number; startMD: [number, number]; endMD: [number, number] }

function findWeekCols(rows: string[][]): WeekCol[] {
  const labelRow = rows[2] ?? [];
  const headerRow = rows[3] ?? [];
  const cols: WeekCol[] = [];
  for (let c = WEEK_COL_START; c < labelRow.length; c++) {
    const m = WEEK_LABEL.exec((labelRow[c] ?? "").trim());
    if (!m) continue;
    // 헤더가 "주문/판매" 쌍인지 확인 — 열 구조가 바뀌었으면 잘못된 값을 읽지 않도록 건너뛴다
    if (!(headerRow[c] ?? "").includes("주문") || !(headerRow[c + 1] ?? "").includes("판매")) continue;
    cols.push({ orderIdx: c, salesIdx: c + 1, startMD: [+m[1], +m[2]], endMD: [+m[3], +m[4]] });
  }
  return cols;
}

// 월/일에 연도를 붙인다. 입고일(YYYY-MM-DD)과 가장 가까운 연도를 고른다 (FW는 연말~익년 초에 걸치므로)
function resolveWeekDate([m, d]: [number, number], refIso: string): string {
  const refYear = /^\d{4}/.test(refIso) ? +refIso.slice(0, 4) : +kstDate().slice(0, 4);
  const ref = /^\d{4}-\d{2}-\d{2}$/.test(refIso) ? Date.parse(refIso) : Date.now();
  let best = refYear, bestGap = Infinity;
  for (const y of [refYear - 1, refYear, refYear + 1]) {
    const gap = Math.abs(Date.UTC(y, m - 1, d) - ref);
    if (gap < bestGap) { best = y; bestGap = gap; }
  }
  return `${best}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

function parseCount(s: string): number | null {
  const t = (s ?? "").replace(/,/g, "").trim();
  if (!/^-?\d+(\.\d+)?$/.test(t)) return null; // 빈 칸·"#REF!" 등은 값 없음
  return Math.round(Number(t));
}

// 실제 데이터 파싱에 쓰이는 열들이 기대하는 헤더 텍스트를 담고 있는지 검증한다.
// 시트에서 열이 추가/삭제/이동되면 IDX 인덱스가 엉뚱한 열을 가리키게 되어
// 판매가/공급가가 뒤바뀌는 등 조용한 데이터 오염이 발생했던 전례가 있다 (2026-09-14).
// 헤더가 기대와 다르면 동기화 자체를 막아야 하므로, 데이터 교체 전에 반드시 호출한다.
const EXPECTED_HEADERS: Record<string, { idx: number; keywords: string[] }> = {
  "번호(NO)":        { idx: 1,  keywords: ["NO"] },
  "상품 구분":       { idx: 2,  keywords: ["상품", "구분"] },
  "신상 구분":       { idx: 3,  keywords: ["신상", "구분"] },
  "매장 입고일":     { idx: 7,  keywords: ["입고일"] },
  "브랜드명":        { idx: 8,  keywords: ["브랜드"] },
  "품명":            { idx: 17, keywords: ["품명"] },
  "품번":            { idx: 18, keywords: ["품번"] },
  "컬러 CO.":        { idx: 19, keywords: ["컬러"] },
  "품번컬러 CO.":    { idx: 20, keywords: ["품번컬러"] },
  "컬러명":          { idx: 23, keywords: ["컬러명"] },
  "사이즈런":        { idx: 25, keywords: ["사이즈"] },
  "비고":            { idx: 28, keywords: ["비고"] },
  "마케팅 활용여부": { idx: 29, keywords: ["마케팅"] },
  "원가":            { idx: 31, keywords: ["원가"] },
  "공급가":          { idx: 32, keywords: ["공급가"] },
  "판매가":          { idx: 33, keywords: ["판매가"] },
  "공급 수량":       { idx: 38, keywords: ["수량"] },
  "총입고 수량":     { idx: 41, keywords: ["수량"] },
  "총주문 수량":     { idx: 45, keywords: ["수량"] },
  "총판매 수량":     { idx: 49, keywords: ["수량"] },
  "총재고 수량":     { idx: 54, keywords: ["수량"] },
  "주문율":          { idx: 48, keywords: ["주문율"] },
  "판매율":          { idx: 52, keywords: ["판매율"] },
};

type HeaderMismatch = { label: string; idx: number; expected: string; actual: string };

function validateHeaders(rows: string[][]): HeaderMismatch[] {
  const header = rows[3] ?? [];
  const mismatches: HeaderMismatch[] = [];
  for (const [label, { idx, keywords }] of Object.entries(EXPECTED_HEADERS)) {
    const actual = String(header[idx] ?? "").replace(/\s/g, "");
    const ok = keywords.some(k => actual.includes(k.replace(/\s/g, "")));
    if (!ok) {
      mismatches.push({ label, idx, expected: keywords.join("/"), actual: (header[idx] ?? "").trim() || "(비어있음)" });
    }
  }
  return mismatches;
}

// "행최종수정일시"(또는 "…수정일시") 헤더 열 인덱스를 찾는다. 없으면 -1.
// 이 헤더는 상단 병합셀(1행)에 들어갈 수 있어 상위 몇 개 행을 함께 훑는다.
function findStampIdx(rows: string[][]): number {
  for (let r = 0; r < Math.min(5, rows.length); r++) {
    const i = (rows[r] ?? []).findIndex(h => String(h ?? "").replace(/\s/g, "").includes("수정일시"));
    if (i >= 0) return i;
  }
  return -1;
}

// Apps Script 가 기록한 시각 문자열 → ISO. 파싱 불가하면 빈 문자열
function parseSheetStamp(raw: string): string {
  const s = (raw ?? "").trim();
  if (!s) return "";
  const d = new Date(s);
  return isNaN(d.getTime()) ? "" : d.toISOString();
}

// ─── 시트 파싱 → 상품 배열 ───────────────────────────────────────────────────
function parseSheetRows(rows: string[][]): ArrivalProduct[] {
  // 컬럼 인덱스 (헤더 row[3] 기준)
  // 2026-09-14: name~stockQty 구간이 실제 헤더보다 1칸씩 밀려 있던 것을 재확인해 수정함
  // (판매가 자리에 지점마진율이, 공급가 자리에 판매가가 들어가는 등의 오류 원인).
  const IDX = {
    no: 1, productType: 2, newArrivalType: 3, cat: 4, arrivalDate: 7,
    brand: 8,            // 브랜드명 (I열). J열(9)은 브랜드코드(예: "KT")라 표시용으로 쓰지 않음
    name: 17, code: 18, colorCode: 19,
    fullCode: 20, colorName: 23, sizeRun: 25, note: 28, marketingUsage: 29,
    costPrice: 31, supplyPrice: 32, price: 33,
    quantity: 38,       // 공급 수량 (공급점 발주)
    totalArrival: 41,   // 총입고(사입) 수량
    orderQty: 45,       // 총주문 수량
    salesQty: 49,       // 총판매 수량
    stockQty: 54,       // 총재고 수량
    orderRate: 48,      // 주문율 (시트 값 그대로 — 수기 보정 포함)
    salesRate: 52,      // 판매율 (시트 값 그대로)
  } as const;

  // 입고 수량: 총입고(사입) 수량이 0이 아니면 그 값, 아니면 공급 수량으로 폴백
  function rowQty(row: string[]): number {
    const total = parsePrice(row[IDX.totalArrival] ?? "");
    return total !== 0 ? total : parsePrice(row[IDX.quantity] ?? "");
  }

  const stampIdx = findStampIdx(rows);
  const weekCols = findWeekCols(rows);
  // 그룹(상품) 단위 주차 합계 — 색상 행들을 합산. key: 주 시작 열 인덱스
  const groupWeekly = new Map<string, Map<number, { order: number | null; sales: number | null }>>();

  type GroupKey = string; // `${baseCode}::${arrDate}`
  const groups = new Map<GroupKey, ArrivalProduct>();
  const groupColors = new Map<GroupKey, string[]>();
  const groupStamps = new Map<GroupKey, string>(); // 그룹 내 행들의 최신 수정시각(ISO)
  // 시트 주문율/판매율은 색상(행) 단위 값이라, 상품 단위로는 입고수량 가중평균으로 합친다(행이 1개면 시트 값 그대로).
  const groupRates = new Map<GroupKey, { oSum: number; oW: number; sSum: number; sW: number }>();

  // 같은 상품코드의 다른 색상 행에 매장입고일이 있으면, 날짜가 빈 색상 행이 따로 "일정미정"으로 갈라지지 않게
  // 그 날짜를 따라간다. 날짜가 있는 행들의 값이 서로 다르면(색상별 일정이 다름) 추정하지 않고 비워 둔다.
  const siblingDate = new Map<string, string | null>(); // code → 공통 날짜(원문) / 불일치 시 null
  for (const row of rows.slice(4)) {
    if (!/^\d+$/.test((row[IDX.no] ?? "").trim())) continue;
    const code = (row[IDX.code] ?? "").trim();
    const raw = (row[IDX.arrivalDate] ?? "").trim();
    if (!code || !raw || raw === "-" || raw === "대기" || /취소|개별/.test(raw)) continue;
    if (!siblingDate.has(code)) siblingDate.set(code, raw);
    else if (siblingDate.get(code) !== raw) siblingDate.set(code, null);
  }

  for (const row of rows.slice(4)) {
    const noVal = (row[IDX.no] ?? "").trim();
    if (!/^\d+$/.test(noVal)) continue;

    const baseCode = (row[IDX.code] ?? "").trim();
    if (!baseCode) continue;

    // 매장 입고일이 "취소" 또는 "개별"인 품목은 수집하지 않고 제외 (물류 입고일은 보지 않음)
    if (/취소|개별/.test(row[IDX.arrivalDate] ?? "")) continue;

    let dateCell = row[IDX.arrivalDate] ?? "";
    if (!dateCell.trim() || dateCell.trim() === "-") dateCell = siblingDate.get(baseCode) ?? dateCell;
    const [arrDate, status] = parseArrivalDate(dateCell);

    const key: GroupKey = `${baseCode}::${arrDate}`;

    const colorName = (row[IDX.colorName] ?? "").trim();
    const colorCode = (row[IDX.colorCode] ?? "").trim();
    const color = colorName || colorCode;

    if (!groups.has(key)) {
      const marketingUsage = (row[IDX.marketingUsage] ?? "").trim() || undefined;
      groups.set(key, {
        productCode: baseCode,
        productName: (row[IDX.name] ?? "").trim(),
        brand: (row[IDX.brand] ?? "").trim(),
        category: (row[IDX.cat] ?? "").trim(),
        productType: (row[IDX.productType] ?? "").trim() || undefined,
        newArrivalType: (row[IDX.newArrivalType] ?? "").trim() || undefined,
        color: "",
        size: (row[IDX.sizeRun] ?? "").trim() || undefined,
        costPrice: parsePrice(row[IDX.costPrice] ?? ""),
        supplyPrice: parsePrice(row[IDX.supplyPrice] ?? ""),
        price: parsePrice(row[IDX.price] ?? ""),
        quantity: rowQty(row),
        orderQuantity: parsePrice(row[IDX.orderQty] ?? ""),
        salesQuantity: parsePrice(row[IDX.salesQty] ?? ""),
        stockQuantity: parsePrice(row[IDX.stockQty] ?? ""),
        arrivalDate: arrDate,
        status,
        description: "",
        note: (row[IDX.note] ?? "").trim(),
        marketingUsage,
        image: null,
        detailUrl: null,
        changeHistory: [],
      });
    } else {
      // 같은 그룹에 수량 합산
      const existing = groups.get(key)!;
      existing.quantity = (existing.quantity ?? 0) + rowQty(row);
      existing.orderQuantity = (existing.orderQuantity ?? 0) + parsePrice(row[IDX.orderQty] ?? "");
      existing.salesQuantity = (existing.salesQuantity ?? 0) + parsePrice(row[IDX.salesQty] ?? "");
      existing.stockQuantity = (existing.stockQuantity ?? 0) + parsePrice(row[IDX.stockQty] ?? "");
    }

    {
      const w = rowQty(row);
      const oRate = parseRate(row[IDX.orderRate] ?? "");
      const sRate = parseRate(row[IDX.salesRate] ?? "");
      const acc = groupRates.get(key) ?? { oSum: 0, oW: 0, sSum: 0, sW: 0 };
      if (oRate != null && w > 0) { acc.oSum += oRate * w; acc.oW += w; }
      if (sRate != null && w > 0) { acc.sSum += sRate * w; acc.sW += w; }
      groupRates.set(key, acc);
    }

    if (weekCols.length > 0) {
      const wmap = groupWeekly.get(key) ?? new Map<number, { order: number | null; sales: number | null }>();
      for (const wc of weekCols) {
        const o = parseCount(row[wc.orderIdx] ?? "");
        const s = parseCount(row[wc.salesIdx] ?? "");
        if (o == null && s == null) continue;
        const cur = wmap.get(wc.orderIdx) ?? { order: null, sales: null };
        if (o != null) cur.order = (cur.order ?? 0) + o;
        if (s != null) cur.sales = (cur.sales ?? 0) + s;
        wmap.set(wc.orderIdx, cur);
      }
      groupWeekly.set(key, wmap);
    }

    if (color) {
      const colors = groupColors.get(key) ?? [];
      if (!colors.includes(color)) colors.push(color);
      groupColors.set(key, colors);
    }

    if (stampIdx >= 0) {
      const stamp = parseSheetStamp(row[stampIdx] ?? "");
      const prev = groupStamps.get(key);
      if (stamp && (!prev || stamp > prev)) groupStamps.set(key, stamp);
    }
  }

  const products: ArrivalProduct[] = [];
  for (const [key, product] of groups) {
    product.color = (groupColors.get(key) ?? []).join(",");
    product.sheetEditedAt = groupStamps.get(key) || undefined;
    const rates = groupRates.get(key);
    if (rates?.oW) product.orderRate = Math.round(rates.oSum / rates.oW);
    if (rates?.sW) product.salesRate = Math.round(rates.sSum / rates.sW);

    // 주차별 주문·판매: 값이 하나라도 있는 주만 담는다 (한쪽만 숫자면 나머지는 0)
    const wmap = groupWeekly.get(key);
    if (wmap && wmap.size > 0) {
      const weekly: NonNullable<ArrivalProduct["weekly"]> = [];
      for (const wc of weekCols) {
        const v = wmap.get(wc.orderIdx);
        if (!v) continue;
        weekly.push({
          weekStart: resolveWeekDate(wc.startMD, product.arrivalDate),
          weekEnd: resolveWeekDate(wc.endMD, product.arrivalDate),
          order: v.order ?? 0,
          sales: v.sales ?? 0,
        });
      }
      if (weekly.length > 0) product.weekly = weekly;
    }
    products.push(product);
  }

  // 입고일 → 브랜드 → 상품명 순 정렬
  products.sort((a, b) =>
    (a.arrivalDate || "9999").localeCompare(b.arrivalDate || "9999") ||
    a.brand.localeCompare(b.brand) ||
    a.productName.localeCompare(b.productName)
  );

  return products;
}

// ─── POST /api/admin/arrival/sync-sheet ──────────────────────────────────────
// body가 없으면 연결된 시트를 동기화, { newSeason: { name, url } }이면 그 시트로 시즌을 추가하며 동기화한다.
// 시즌 설정은 시트 검사를 모두 통과한 뒤에만 바뀐다.
export async function POST(req: Request) {
  if (!(await getAdminMember())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    // 0. 어느 시트를 어느 시즌으로 읽을지 결정
    const config = await getSeasonConfig();
    const { newSeason } = await req.json().catch(() => ({}));
    let sheet = config.sheet;
    if (newSeason) {
      if (!(await isSuperAdmin())) return NextResponse.json({ error: "시즌 추가는 S관리자만 할 수 있습니다." }, { status: 403 });
      const name = String(newSeason.name ?? "").trim().toUpperCase();
      const url = String(newSeason.url ?? "").trim();
      const id = /docs\.google\.com\/spreadsheets\/d\/([\w-]+)/.exec(url)?.[1];
      if (!SEASON_NAME.test(name)) return NextResponse.json({ error: "시즌명은 27SS, 27FW 형식으로 입력해주세요." }, { status: 400 });
      if (!id) return NextResponse.json({ error: "구글 시트 주소를 확인해주세요." }, { status: 400 });
      if (name !== config.dataSeason && (await listSnapshotSeasons()).some(x => x.season === name)) {
        return NextResponse.json({ error: `${name}은 이미 보관된 시즌이라 다시 추가할 수 없습니다.` }, { status: 400 });
      }
      sheet = { season: name, id, gid: /[#?&]gid=(\d+)/.exec(url)?.[1] ?? "0" };
    }
    if (!sheet) {
      return NextResponse.json(
        { error: `${config.dataSeason} 시즌은 구글 동기화가 종료되었습니다.` },
        { status: 409 }
      );
    }
    const CSV_URL = `https://docs.google.com/spreadsheets/d/${sheet.id}/export?format=csv&gid=${sheet.gid}`;

    // 1. 구글 시트 CSV 가져오기 (타임아웃 + 재시도)
    let res: Response;
    try {
      res = await fetchCSVWithRetry(CSV_URL);
    } catch (e) {
      return NextResponse.json(
        { error: `구글 시트 요청 실패(네트워크/타임아웃): ${e instanceof Error ? e.message : String(e)}` },
        { status: 502 }
      );
    }
    if (!res.ok) {
      return NextResponse.json(
        { error: `구글 시트 요청 실패: ${res.status} ${res.statusText}` },
        { status: 502 }
      );
    }

    const csvText = await res.text();
    const rows = parseCSV(csvText);

    // 2. 시트 양식(헤더) 검증 — 열이 추가/삭제/이동되면 기존 데이터가 조용히 오염될 수 있으므로
    //    데이터를 교체하기 전에 먼저 막는다.
    const mismatches = validateHeaders(rows);
    if (mismatches.length > 0) {
      const detail = mismatches
        .map(m => `- ${m.label} (${m.idx}번째 열): 기대="${m.expected}" / 실제="${m.actual}"`)
        .join("\n");
      return NextResponse.json(
        {
          error: `구글 시트 양식이 변경되어 동기화를 중단했습니다. 열이 추가/삭제/이동되었을 수 있습니다.\n${detail}`,
          headerMismatch: true,
          mismatches,
        },
        { status: 422 }
      );
    }

    const products = parseSheetRows(rows);

    if (products.length === 0) {
      return NextResponse.json({ error: "파싱된 상품이 없습니다. 시트 구조를 확인해주세요." }, { status: 400 });
    }

    // 2-1. 시즌이 바뀌면 교체 전에 직전 시즌을 보관한다. 교체가 중간에 실패해 다시 실행할 때는
    //      섞인 데이터로 보관본을 덮지 않도록 처음 만든 보관본을 그대로 쓴다.
    const switching = sheet.season !== config.dataSeason;
    let archivedCodes = new Set<string>();
    if (switching) {
      if (!config.switching) await saveSeasonSnapshot(config.dataSeason);
      archivedCodes = (await getSeasonSnapshotCodes(config.dataSeason)) ?? archivedCodes;
    }

    // 2-2. 안전장치: 새로 파싱된 상품 수가 기존 대비 급감했다면(예: 시트 일부만 로드됐거나
    //      실수로 대량 삭제된 경우) 동기화를 중단한다. 점주님들이 보는 화면이 갑자기
    //      텅 비거나 크게 줄어드는 사고를 막기 위함.
    //      직전 시즌 보관본에 있는 상품은 사라지는 것이 정상이므로 비교에서 뺀다.
    const existing = (await getArrivalProducts()).filter(e => !archivedCodes.has(e.productCode));
    if (existing.length >= 20 && products.length < existing.length * 0.5) {
      return NextResponse.json(
        {
          error:
            `새로 읽은 상품 수(${products.length}개)가 기존(${existing.length}개)보다 급격히 줄어들어 동기화를 중단했습니다. ` +
            `시트가 일부만 로드되었거나 실수로 행이 삭제되었을 수 있으니 시트 상태를 확인 후 다시 시도해주세요.`,
          suspiciousDrop: true,
          existingCount: existing.length,
          newCount: products.length,
        },
        { status: 422 }
      );
    }

    // 3. DB에 상품 전체 교체 저장 (신규 삽입 성공 후에만 기존 데이터 삭제 — 실패 시 기존 데이터 보존)
    await saveSeasonConfig({ dataSeason: config.dataSeason, sheet, switching });
    await replaceAllProducts(products);
    await saveSeasonConfig({ dataSeason: sheet.season, sheet, switching: false });

    // 3-1. 시즌별 판매 비교용 영구 아카이브 (테이블 미생성 등 실패해도 동기화는 계속)
    const archive = await archiveSalesSnapshot(products, sheet.season);
    if (!archive.ok) console.warn("[arrival_sales_archive]", archive.error);
    const weekly = await archiveWeeklySales(products);
    if (!weekly.ok) console.warn("[arrival_weekly_sales]", weekly.error);

    // 4. 삭제된 상품 코드의 오버라이드 정리
    const newCodes = new Set(products.map(p => p.productCode));
    await cleanupOrphanOverrides(newCodes, archivedCodes);

    // 5. 통계 반환
    const byStatus = products.reduce<Record<string, number>>((acc, p) => {
      acc[p.status] = (acc[p.status] ?? 0) + 1;
      return acc;
    }, {});

    return NextResponse.json({
      ok: true,
      total: products.length,
      byStatus,
      syncedAt: new Date().toISOString(),
    });
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}
