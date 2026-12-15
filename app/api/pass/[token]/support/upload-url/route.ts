import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { createAdminClient } from "@/lib/supabase-server";
import { ensureSupportBucket, getOpenCampaign, getStoreByToken } from "@/lib/branch-support-server";
import {
  SUPPORT_BUCKET, SUPPORT_FILE_KINDS, SUPPORT_MAX_FILES_PER_KIND, extOf, validateSupportFileMeta,
} from "@/lib/branch-support";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ token: string }> };

// 증빙 파일 직접 업로드용 서명 URL 발급 (Vercel 4.5MB 본문 제한 회피 — 브라우저 → Supabase Storage).
// 토큰으로 지점을 확인하고, 열린 회차가 있을 때만 발급한다. 경로는 지점별 폴더(apply/<storeId>/…)로 고정.
export async function POST(req: Request, { params }: Params) {
  const { token } = await params;
  const store = await getStoreByToken(token);
  if (!store) return NextResponse.json({ error: "유효하지 않은 링크입니다." }, { status: 404 });
  if (!(await getOpenCampaign())) return NextResponse.json({ error: "현재 진행 중인 지원 신청이 없습니다." }, { status: 400 });

  const body = await req.json().catch(() => ({}));
  const files: { name?: unknown; size?: unknown; kind?: unknown }[] = Array.isArray(body.files) ? body.files : [];
  if (!files.length) return NextResponse.json({ error: "파일이 없습니다." }, { status: 400 });
  if (files.length > SUPPORT_FILE_KINDS.length * SUPPORT_MAX_FILES_PER_KIND) {
    return NextResponse.json({ error: "첨부파일이 너무 많습니다." }, { status: 400 });
  }
  for (const f of files) {
    if (!SUPPORT_FILE_KINDS.some((k) => k.key === f.kind)) return NextResponse.json({ error: "잘못된 증빙 종류입니다." }, { status: 400 });
    const err = validateSupportFileMeta(String(f.name ?? ""), Number(f.size));
    if (err) return NextResponse.json({ error: err }, { status: 400 });
  }

  if (!(await ensureSupportBucket())) return NextResponse.json({ error: "업로드 준비에 실패했습니다." }, { status: 500 });
  const sb = createAdminClient();
  const uploadId = randomUUID();
  const out: { path: string; signedUrl: string }[] = [];
  for (let i = 0; i < files.length; i++) {
    // 한글 파일명 키 오류를 피하려고 저장 경로는 번호+확장자만 쓰고, 원본명은 신청 데이터에 보관한다.
    const path = `apply/${store.id}/${uploadId}/${i + 1}.${extOf(String(files[i].name))}`;
    const { data, error } = await sb.storage.from(SUPPORT_BUCKET).createSignedUploadUrl(path);
    if (error || !data) return NextResponse.json({ error: "업로드 준비에 실패했습니다." }, { status: 500 });
    out.push({ path, signedUrl: data.signedUrl });
  }
  return NextResponse.json({ files: out });
}
