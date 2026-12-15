import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase-server";
import { isAdmin } from "@/lib/admin-auth";
import { logAudit } from "@/lib/audit-server";
import { SUPPORT_STATUSES } from "@/lib/branch-support";

export const dynamic = "force-dynamic";

// PATCH → 신청 상태·안내 메모·지급 반영 월 수정
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const id = Number((await params).id);
  if (!id) return NextResponse.json({ error: "잘못된 요청입니다." }, { status: 400 });
  const b = await req.json().catch(() => ({}));

  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (b.status !== undefined) {
    if (!(SUPPORT_STATUSES as readonly string[]).includes(b.status)) return NextResponse.json({ error: "잘못된 상태입니다." }, { status: 400 });
    patch.status = b.status;
  }
  if (b.admin_memo !== undefined) patch.admin_memo = String(b.admin_memo).trim() || null;
  if (b.pay_month !== undefined) {
    const m = String(b.pay_month).trim();
    if (m && !/^\d{4}-\d{2}$/.test(m)) return NextResponse.json({ error: "지급 반영 월은 2027-02 형식으로 입력해 주세요." }, { status: 400 });
    patch.pay_month = m || null;
  }

  const sb = createAdminClient();
  const { data, error } = await sb.from("branch_support_applications").update(patch).eq("id", id).select("*, stores(name, store_code, pass_link_token)").single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  await logAudit({
    action: "update", resource: "branch_support_applications", resourceLabel: "지점 마케팅 지원 신청",
    target: data.stores?.name ?? null, targetId: id,
    summary: `지점 마케팅 지원 신청 '${data.stores?.name ?? id}' → ${data.status}`,
  });
  return NextResponse.json({ application: data });
}
