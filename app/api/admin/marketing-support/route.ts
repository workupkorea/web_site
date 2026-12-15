import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase-server";
import { isAdmin } from "@/lib/admin-auth";
import { logAudit } from "@/lib/audit-server";

export const dynamic = "force-dynamic";

// GET → 회차 목록 + (선택 회차의) 신청 목록 + 활성 지점 목록(미신청 지점 계산용)
export async function GET(req: Request) {
  if (!(await isAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const sb = createAdminClient();
  const { data: campaigns, error } = await sb.from("branch_support_campaigns").select("*").order("start_date", { ascending: false });
  if (error) {
    // 마이그레이션 SQL 미실행 상태를 화면에서 안내할 수 있도록 구분해서 알려준다.
    return NextResponse.json({ error: error.message, needsMigration: true }, { status: 500 });
  }
  const want = Number(new URL(req.url).searchParams.get("campaignId"));
  const campaign = (campaigns ?? []).find((c) => c.id === want) ?? campaigns?.[0] ?? null;

  const [apps, stores] = await Promise.all([
    campaign
      ? sb.from("branch_support_applications").select("*, stores(name, store_code)").eq("campaign_id", campaign.id).order("created_at", { ascending: false })
      : Promise.resolve({ data: [] as unknown[] }),
    sb.from("stores").select("id, name").eq("is_active", true).order("name"),
  ]);
  return NextResponse.json({
    campaigns: campaigns ?? [],
    campaignId: campaign?.id ?? null,
    applications: apps.data ?? [],
    stores: stores.data ?? [],
  });
}

// POST → 회차 생성/수정 (id 있으면 수정)
export async function POST(req: Request) {
  if (!(await isAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const b = await req.json().catch(() => ({}));
  const title = String(b.title ?? "").trim();
  const start = String(b.start_date ?? "");
  const end = String(b.end_date ?? "");
  if (!title) return NextResponse.json({ error: "제목을 입력해 주세요." }, { status: 400 });
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(end) || start > end) {
    return NextResponse.json({ error: "운영 기간을 확인해 주세요." }, { status: 400 });
  }
  const int = (v: unknown, d: number) => (Number.isInteger(Number(v)) && Number(v) >= 0 ? Number(v) : d);
  const row = {
    title, start_date: start, end_date: end,
    support_amount: int(b.support_amount, 200000),
    min_cost: int(b.min_cost, 300000),
    min_followers: int(b.min_followers, 10000),
    intro_text: String(b.intro_text ?? ""), contact_text: String(b.contact_text ?? ""),
    is_active: b.is_active !== false,
    updated_at: new Date().toISOString(),
  };
  const sb = createAdminClient();
  const id = Number(b.id);
  const q = id ? sb.from("branch_support_campaigns").update(row).eq("id", id) : sb.from("branch_support_campaigns").insert(row);
  const { data, error } = await q.select("*").single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  await logAudit({ action: id ? "update" : "create", resource: "branch_support_campaigns", resourceLabel: "지점 마케팅 지원 회차", target: title, targetId: data.id });
  return NextResponse.json({ campaign: data });
}
