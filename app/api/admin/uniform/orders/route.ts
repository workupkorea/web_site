// 지점 주문 현황과 처리 (관리자 전용)
import { NextResponse } from "next/server";
import { getAdminMember } from "@/lib/admin-auth";
import { logAudit } from "@/lib/audit-server";
import { createAdminClient } from "@/lib/supabase-server";
import { ORDER_TABLE_MISSING, fetchOrders, isMissingSchema } from "@/lib/uniform-order-server";

const fail = (error: string, status: number) => NextResponse.json({ error }, { status });
// 관리자와 S관리자 모두 사용할 수 있다.
const admin = () => getAdminMember();

export async function GET() {
  if (!(await admin())) return fail("Unauthorized", 401);
  const stores = await createAdminClient().from("stores").select("id, name, token:pass_link_token").eq("is_active", true).order("name");
  if (stores.error) return fail(stores.error.message, 500);
  try {
    return NextResponse.json({ ready: true, orders: await fetchOrders(), stores: stores.data });
  } catch (error) {
    const e = error as { code?: string; message?: string };
    if (isMissingSchema(e)) return NextResponse.json({ ready: false, orders: [], stores: stores.data });
    return fail(e.message ?? "주문을 불러오지 못했습니다.", 500);
  }
}

export async function PATCH(req: Request) {
  const member = await admin();
  if (!member) return fail("Unauthorized", 401);
  const body = await req.json().catch(() => null);
  const id = typeof body?.id === "string" && /^[0-9a-f-]{36}$/i.test(body.id) ? body.id : "";
  const action: string = body?.action;
  if (!id || !["approve", "reject", "cancel"].includes(action)) return fail("요청을 확인해 주세요.", 400);

  const client = createAdminClient();
  if (action === "approve") {
    const { error } = await client.rpc("uniform_approve_order", { p_order_id: id, p_approved: body.approved ?? {}, p_by: member.name });
    if (error) return fail(isMissingSchema(error) ? ORDER_TABLE_MISSING : error.message, error.code === "P0001" ? 409 : 500);
  } else {
    // 반려는 대기 주문, 취소는 승인 주문에만. 취소하면 점유 수량이 돌아온다.
    const { data, error } = await client
      .from("uniform_orders")
      .update({
        status: action === "reject" ? "rejected" : "canceled",
        reason: typeof body.reason === "string" ? body.reason.slice(0, 200) : "",
        decided_at: new Date().toISOString(), decided_by: member.name,
      })
      .eq("id", id).eq("status", action === "reject" ? "pending" : "approved")
      .select("id");
    if (error) return fail(error.message, 500);
    if (!data?.length) return fail("이미 처리했거나 없는 주문입니다.", 409);
  }
  const label = { approve: "승인", reject: "반려", cancel: "승인 취소" }[action as "approve" | "reject" | "cancel"];
  await logAudit({ action: "update", resource: "site-settings", resourceLabel: "지점 주문", target: id, summary: `지점 주문 ${label}` });
  return NextResponse.json({ ok: true });
}
