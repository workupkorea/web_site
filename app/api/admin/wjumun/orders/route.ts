import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase-server";
import { isSuperAdmin } from "@/lib/admin-auth";
import { getArrivalProducts } from "@/lib/arrival";
import { fetchWjumunOrderTotals } from "@/lib/wjumun-sync";
import { kstDate } from "@/lib/kst";

// 입고 상품의 오늘까지 누적 주문량을 wjumun에서 읽는다. S관리자 전용, 저장하지 않는다.
export const maxDuration = 120;

export async function GET() {
  if (!(await isSuperAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const codes = (await getArrivalProducts()).map((p) => p.productCode).filter((c) => !c.startsWith("NC-"));
    const today = kstDate();
    return NextResponse.json({ through: today, totals: await fetchWjumunOrderTotals(createAdminClient(), codes, today) });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "조회에 실패했습니다." }, { status: 500 });
  }
}
