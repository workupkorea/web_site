import { Readable } from "stream";
import { NextResponse } from "next/server";
import { ZipArchive } from "archiver";
import { createAdminClient } from "@/lib/supabase-server";
import { isAdmin } from "@/lib/admin-auth";
import { SUPPORT_BUCKET, SUPPORT_FILE_KINDS, type SupportFile } from "@/lib/branch-support";
import { kstDate } from "@/lib/kst";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

type Row = { id: number; created_at: string; files: SupportFile[] | null; stores: { name: string } | null };

const safe = (s: string) => s.replace(/[\\/:*?"<>|]/g, "_").trim() || "_";

// GET ?id=<신청ID> → 그 신청의 증빙 전체 / ?campaignId=<회차ID> → 회차 전체(지점별 폴더) ZIP.
// ZIP은 스트리밍으로 내려보낸다(Vercel 응답 본문 4.5MB 제한을 받지 않도록 버퍼링하지 않음).
export async function GET(req: Request) {
  if (!(await isAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const sp = new URL(req.url).searchParams;
  const id = Number(sp.get("id"));
  const campaignId = Number(sp.get("campaignId"));
  if (!id && !campaignId) return NextResponse.json({ error: "잘못된 요청입니다." }, { status: 400 });

  const sb = createAdminClient();
  const q = sb.from("branch_support_applications").select("id, created_at, files, stores(name)").order("created_at", { ascending: true });
  const { data, error } = await (id ? q.eq("id", id) : q.eq("campaign_id", campaignId));
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  const rows = (data ?? []) as unknown as Row[];
  if (!rows.some((r) => (r.files ?? []).length)) return NextResponse.json({ error: "내려받을 증빙 파일이 없습니다." }, { status: 404 });

  // 이름 충돌 방지: 지점 폴더는 신청 순번(관리자 목록 번호와 동일) 접두
  const archive = new ZipArchive({ zlib: { level: 1 } });
  archive.on("warning", () => {});
  (async () => {
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      const folder = id ? "" : `${String(i + 1).padStart(2, "0")}_${safe(r.stores?.name ?? `지점${r.id}`)}/`;
      const used = new Set<string>();
      for (const f of r.files ?? []) {
        const { data: blob } = await sb.storage.from(SUPPORT_BUCKET).download(f.path);
        if (!blob) continue; // 삭제됐거나 읽지 못한 파일은 건너뜀
        const short = SUPPORT_FILE_KINDS.find((k) => k.key === f.kind)?.short ?? "기타";
        let name = `${short}_${safe(f.name)}`;
        for (let n = 1; used.has(name); n++) name = `${short}_${n}_${safe(f.name)}`;
        used.add(name);
        archive.append(Buffer.from(await blob.arrayBuffer()), { name: folder + name });
      }
    }
    await archive.finalize();
  })().catch(() => archive.abort());

  const label = id ? `${safe(rows[0].stores?.name ?? "지점")}_증빙` : `지점마케팅지원_증빙_${kstDate()}`;
  return new Response(Readable.toWeb(archive) as unknown as ReadableStream, {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(label)}.zip`,
    },
  });
}
