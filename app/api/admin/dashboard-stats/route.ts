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

  const { data: inquiryRows } = await sb
    .from("inquiries")
    .select("id, type, created_at, payload")
    .order("created_at", { ascending: false })
    .limit(10);

  // 이름 컬럼이 따로 없어 접수 내용(payload)에서 이름만 뽑아 보낸다.
  const recentInquiries = (inquiryRows ?? []).map(({ payload, ...row }) => {
    const p = (payload ?? {}) as Record<string, unknown>;
    // 제목이 없는 접수는 문의 관리 화면과 같이 본문 첫 줄을 제목으로 쓴다.
    const firstLine = String(p.message ?? p.content ?? "").split("\n").map((l) => l.trim()).find(Boolean) ?? "";
    return {
      ...row,
      name: String(p.name || p.manager || p.organization_name || p.brand || "이름 없음"),
      title: String(p.title ?? "").trim() || firstLine.slice(0, 80) || "(제목 없음)",
    };
  });

  const { data: arrivalList } = await sb
    .from("arrival_products")
    .select("product_name, brand, arrival_date")
    .eq("status", "입고예정")
    .gte("arrival_date", todayStr)
    .lte("arrival_date", weekLaterStr)
    .order("arrival_date")
    .limit(6);

  return NextResponse.json({
    ok: true,
    fetchedAt: new Date().toISOString(),
    members:   { total: totalMembers ?? 0, week: weekMembers ?? 0 },
    inquiries: { total: totalInquiries ?? 0, week: weekInquiries ?? 0 },
    stores:    { active: activeStores ?? 0 },
    arrival:   { weekCount: weekArrival ?? 0, list: arrivalList ?? [] },
    recentInquiries,
  });
}
