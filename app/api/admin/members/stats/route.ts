import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase-server";
import { isAdmin } from "@/lib/admin-auth";
import { kstDate, kstDayStart, monthStart } from "@/lib/kst";

export const dynamic = "force-dynamic";

const CHART_MONTHS = 6; // 가입 그래프에 보여주는 개월 수
const PAGE_SIZE = 1000; // Supabase 한 번 조회 상한

// 최근 가입일을 읽어 한국시간 월별로 센다.
async function monthlySignups(sb: ReturnType<typeof createAdminClient>) {
  const since = kstDayStart(monthStart(kstDate(), 1 - CHART_MONTHS));
  const counts = new Map<string, number>();
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await sb.from("members").select("created_at")
      .neq("status", "withdrawn").gte("created_at", since)
      .order("created_at").order("id").range(from, from + PAGE_SIZE - 1);
    if (error) throw new Error(error.message);
    for (const row of data) {
      const month = kstDate(row.created_at).slice(0, 7);
      counts.set(month, (counts.get(month) ?? 0) + 1);
    }
    if (data.length < PAGE_SIZE) break;
  }
  return [...counts].map(([month, count]) => ({ month, count }));
}

export async function GET() {
  if (!(await isAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const sb = createAdminClient();
  const thisMonth = kstDate().slice(0, 7);
  const thisMonthStart = `${thisMonth}-01T00:00:00+09:00`;

  const [
    { count: total },
    { count: active },
    { count: thisMonthCount },
    byMonth,
  ] = await Promise.all([
    sb.from("members").select("*", { count: "exact", head: true }).neq("status", "withdrawn"),
    sb.from("members").select("*", { count: "exact", head: true }).eq("status", "active"),
    sb.from("members").select("*", { count: "exact", head: true }).neq("status", "withdrawn").gte("created_at", thisMonthStart),
    monthlySignups(sb),
  ]);

  return NextResponse.json({
    total: total ?? 0,
    active: active ?? 0,
    thisMonth: thisMonthCount ?? 0,
    byMonth,
  });
}
