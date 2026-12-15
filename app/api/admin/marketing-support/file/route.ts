import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase-server";
import { isAdmin } from "@/lib/admin-auth";
import { SUPPORT_BUCKET } from "@/lib/branch-support";

export const dynamic = "force-dynamic";

// GET ?path=… → 증빙 파일을 60초짜리 서명 URL로 열기(비공개 버킷이라 관리자만 열람 가능)
// &download=1&name=… 이면 브라우저가 열지 않고 원본 파일명으로 저장한다.
export async function GET(req: Request) {
  if (!(await isAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { searchParams } = new URL(req.url);
  const path = searchParams.get("path") ?? "";
  if (!/^apply\/\d+\/[0-9a-f-]{36}\/\d+\.[a-z0-9]+$/.test(path)) return NextResponse.json({ error: "잘못된 경로입니다." }, { status: 400 });
  const download = searchParams.get("download") ? (searchParams.get("name") || true) : undefined;
  const { data, error } = await createAdminClient().storage.from(SUPPORT_BUCKET).createSignedUrl(path, 60, download ? { download } : undefined);
  if (error || !data) return NextResponse.json({ error: "파일을 찾을 수 없습니다." }, { status: 404 });
  return NextResponse.redirect(data.signedUrl);
}
