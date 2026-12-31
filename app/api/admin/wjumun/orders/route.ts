import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase-server";
import { isSuperAdmin } from "@/lib/admin-auth";
import { getArrivalProducts } from "@/lib/arrival";
import { fetchWjumunOrderTotals } from "@/lib/wjumun-sync";
import { fetchPosSales } from "@/lib/arrival-sales";
import { kstDate } from "@/lib/kst";

// 입고 상품의 주문량(wjumun)과 판매량(시트 포스판매)을 읽는다. 기본은 오늘까지 누적, from·to를 주면 그 기간.
// S관리자 전용, 저장하지 않는다.
export const maxDuration = 120;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export async function GET(req: Request) {
  if (!(await isSuperAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const params = new URL(req.url).searchParams;
  const from = params.get("from") ?? "";
  const toParam = params.get("to") ?? "";
  if ((from && !DATE_RE.test(from)) || (toParam && !DATE_RE.test(toParam))) {
    return NextResponse.json({ error: "날짜 형식이 올바르지 않습니다." }, { status: 400 });
  }
  try {
    const codes = (await getArrivalProducts()).map((p) => p.productCode).filter((c) => !c.startsWith("NC-"));
    const today = kstDate();
    const to = toParam && toParam < today ? toParam : today;
    const [totals, pos] = await Promise.all([
      fetchWjumunOrderTotals(createAdminClient(), codes, to, from),
      fetchPosSales(to, from).catch(() => null), // 판매를 못 읽어도 주문량은 보여준다
    ]);
    return NextResponse.json({ from, through: to, totals, ...pos });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "조회에 실패했습니다." }, { status: 500 });
  }
}
