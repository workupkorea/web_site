// 26FW 시트 `포스판매` 탭의 주 단위 판매 수량. 상품 DB는 건드리지 않고 조회할 때만 읽는다.
// 다음 시즌 시트를 연결하면 아래 시트 정보와 연도를 바꿔야 한다.
const POS_CSV_URL = "https://docs.google.com/spreadsheets/d/1-LTVNiZNSOXRra4SA0MTY1V7SCfvKtJP0QS-2HTAgVA/export?format=csv&gid=834586716";
const SEASON_YEAR = 2026;
const TIMEOUT_MS = 30_000;

export type PosSales = { sales: Record<string, number>; salesFrom: string; salesThrough: string };

// "1/4" 처럼 상반기 날짜는 시즌 다음 해
function toIso(monthDay: string) {
  const [m, d] = monthDay.split("/").map(Number);
  return `${m < 7 ? SEASON_YEAR + 1 : SEASON_YEAR}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/**
 * 품번별 판매 수량. 주 단위 자료라 기간에 하루라도 걸친 주는 통째로 합산하고,
 * 실제 합산한 첫날·마지막 날을 함께 돌려준다. from을 비우면 처음부터.
 */
export async function fetchPosSales(to: string, from?: string): Promise<PosSales> {
  const res = await fetch(POS_CSV_URL, { cache: "no-store", signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!res.ok) throw new Error(`판매 시트 요청 실패 (${res.status})`);
  // 사용하는 열(주차·판매수량·품번)에는 쉼표가 든 값이 없어, 따옴표만 처리해 나눈다
  const rows = (await res.text()).split(/\r?\n/).map((line) =>
    (line.match(/("(?:[^"]|"")*"|[^,]*)(,|$)/g) ?? []).map((c) => c.replace(/,$/, "").replace(/^"|"$/g, "")),
  );
  const [header = [], ...body] = rows;
  const weekCol = header.indexOf("주차");
  const qtyCol = header.indexOf("판매수량");
  const codeCol = header.indexOf("품번");
  if (weekCol < 0 || qtyCol < 0 || codeCol < 0) throw new Error("판매 시트 양식이 바뀌었습니다.");

  const sales: Record<string, number> = {};
  let salesFrom = "";
  let salesThrough = "";
  for (const row of body) {
    const week = /^(\d{1,2}\/\d{1,2})~(\d{1,2}\/\d{1,2})$/.exec(row[weekCol]?.trim() ?? "");
    const code = row[codeCol]?.trim();
    if (!week || !code) continue;
    const start = toIso(week[1]);
    const end = toIso(week[2]);
    if (start > to || (from && end < from)) continue;
    sales[code] = (sales[code] ?? 0) + (Number((row[qtyCol] ?? "").replace(/[^0-9.-]/g, "")) || 0);
    if (!salesFrom || start < salesFrom) salesFrom = start;
    if (end > salesThrough) salesThrough = end;
  }
  return { sales, salesFrom, salesThrough };
}
