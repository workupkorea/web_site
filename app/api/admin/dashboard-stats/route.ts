import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase-server";
import { isAdmin } from "@/lib/admin-auth";
import { addDays, kstDate, kstDayStart } from "@/lib/kst";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!(await isAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const sb = createAdminClient();

  const now = new Date();

  const todayStr = kstDate(now);
  const weekAgoIso = kstDayStart(addDays(todayStr, -6));

  // 입고예정: 오늘 ~ 7일 후
  const weekLaterStr = addDays(todayStr, 7);

  const [
    { count: totalMembers },
    { count: weekMembers },
    { count: totalInquiries },
    { count: weekInquiries },
    { count: activeStores },
    { count: weekArrival },
  ] = await Promise.all([
    sb.from("members").select("*", { count: "exact", head: true }),
    sb.from("members").select("*", { count: "exact", head: true }).gte("created_at", weekAgoIso),
    sb.from("inquiries").select("*", { count: "exact", head: true }),
    sb.from("inquiries").select("*", { count: "exact", head: true }).gte("created_at", weekAgoIso),
    sb.from("stores").select("*", { count: "exact", head: true }).eq("is_active", true),
    sb.from("arrival_products")
      .select("*", { count: "exact", head: true })
      .eq("status", "입고예정")
      .gte("arrival_date", todayStr)
      .lte("arrival_date", weekLaterStr),
  ]);

  const { data: recentInquiries } = await sb
    .from("inquiries")
    .select("id, name, type, created_at, status")
    .order("created_at", { ascending: false })
    .limit(5);

  return NextResponse.json({
    ok: true,
    fetchedAt: new Date().toISOString(),
    members:   { total: totalMembers ?? 0, week: weekMembers ?? 0 },
    inquiries: { total: totalInquiries ?? 0, week: weekInquiries ?? 0 },
    stores:    { active: activeStores ?? 0 },
    arrival:   { weekCount: weekArrival ?? 0 },
    recentInquiries: recentInquiries ?? [],
  });
}
