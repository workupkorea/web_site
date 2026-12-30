import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase-server";
import { isSuperAdmin } from "@/lib/admin-auth";

// 댓글추첨기 "저장한 추첨 설정" — 이벤트 이름·게시물 주소·상품·조건을 미리 저장해 두고 추첨 당일 불러온다.
// 임시 저장(draft)과 달리 추첨을 확정해도 남는다. site_settings 의 "giveaway_presets" 섹션을 쓰므로 마이그레이션이 필요 없다.
const SECTION = "giveaway_presets";
const MAX_PRESETS = 30;

type Preset = { eventName: string; savedAt: string } & Record<string, unknown>;

async function readList(): Promise<Preset[]> {
  const { data, error } = await createAdminClient().from("site_settings").select("config").eq("section", SECTION).maybeSingle();
  if (error) throw new Error(error.message);
  const list = (data?.config as { list?: Preset[] } | null)?.list;
  return Array.isArray(list) ? list : [];
}

async function writeList(list: Preset[]) {
  const { error } = await createAdminClient()
    .from("site_settings")
    .upsert({ section: SECTION, config: { list }, updated_at: new Date().toISOString() }, { onConflict: "section" });
  if (error) throw new Error(error.message);
}

async function respond(work: () => Promise<Preset[]>) {
  if (!(await isSuperAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    return NextResponse.json({ list: await work() });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}

export async function GET() {
  return respond(readList);
}

/** 같은 이벤트 이름이면 덮어쓴다 */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { preset?: Preset } | null;
  const p = body?.preset;
  if (!p || typeof p.eventName !== "string" || !p.eventName.trim()) {
    return NextResponse.json({ error: "이벤트 이름이 필요합니다." }, { status: 400 });
  }
  return respond(async () => {
    const next = [p, ...(await readList()).filter((x) => x.eventName !== p.eventName)].slice(0, MAX_PRESETS);
    await writeList(next);
    return next;
  });
}

export async function DELETE(req: Request) {
  const name = new URL(req.url).searchParams.get("name") ?? "";
  return respond(async () => {
    const next = (await readList()).filter((x) => x.eventName !== name);
    await writeList(next);
    return next;
  });
}
