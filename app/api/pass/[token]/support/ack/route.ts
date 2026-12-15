import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase-server";
import { getStoreByToken } from "@/lib/branch-support-server";

export const dynamic = "force-dynamic";

// 지점이 "지급완료 확인"을 누르면 확인 시각을 남긴다 → 이후 출고패스 배너가 사라진다.
// 이 지점의 지급완료 상태이면서 아직 확인하지 않은 신청만 갱신한다.
export async function POST(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const store = await getStoreByToken(token);
  if (!store) return NextResponse.json({ error: "유효하지 않은 링크입니다." }, { status: 404 });
  const { error } = await createAdminClient().from("branch_support_applications")
    .update({ acknowledged_at: new Date().toISOString() })
    .eq("store_id", store.id).eq("status", "지급완료").is("acknowledged_at", null);
  if (error) return NextResponse.json({ error: "확인 처리에 실패했습니다. 잠시 후 다시 시도해 주세요." }, { status: 500 });
  return NextResponse.json({ ok: true });
}
