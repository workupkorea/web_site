// 안전화 가이드 수정 내역 조회·수정 요청 링크 만들기 (관리자 전용).
import { NextResponse } from "next/server";
import { getAdminMember } from "@/lib/admin-auth";
import { logAudit } from "@/lib/audit-server";
import { addRequest, readGuideLog } from "@/lib/shoe-guide-log";

const fail = (e: unknown) => NextResponse.json({ error: e instanceof Error ? e.message : "처리하지 못했습니다." }, { status: 500 });

export async function GET() {
  const member = await getAdminMember();
  if (!member) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try { return NextResponse.json({ ...(await readGuideLog()), me: member.name || String(member.id) }); } catch (e) { return fail(e); }
}

export async function POST(req: Request) {
  const member = await getAdminMember();
  if (!member) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await req.json().catch(() => null);
  const memo = typeof body?.memo === "string" ? body.memo.trim() : "";
  try {
    const request = await addRequest(member.name || String(member.id), memo);
    await logAudit({ action: "create", resource: "site-settings", resourceLabel: "사이트 설정", target: "shoe_guide_log", summary: "안전화 가이드 수정 요청 링크 생성" });
    return NextResponse.json({ request });
  } catch (e) { return fail(e); }
}
