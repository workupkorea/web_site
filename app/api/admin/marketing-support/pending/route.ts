import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase-server";
import { isAdmin } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

// GET → 아직 처리하지 않은('접수') 신청 건수 — 관리자 사이드바의 빨간 점 표시용(회차 무관)
export async function GET() {
  if (!(await isAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { count, error } = await createAdminClient()
    .from("branch_support_applications")
    .select("id", { count: "exact", head: true })
    .eq("status", "접수");
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ count: count ?? 0 });
}
