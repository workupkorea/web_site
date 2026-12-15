// 안전화 가이드 "이름 붙여 저장" 버전 목록·저장·불러오기·삭제 (관리자 전용).
// 공용 저장본(site_settings.shoe_guide)과 별개로, site_settings.shoe_guide_versions 한 행에 버전들을 모아 둔다(새 테이블 불필요).
import { NextResponse } from "next/server";
import { getAdminMember } from "@/lib/admin-auth";
import { logAudit } from "@/lib/audit-server";
import { createAdminClient } from "@/lib/supabase-server";
import { normalizeGuide, validateGuide, type GuideConfig } from "@/lib/shoe-guide";

const SECTION = "shoe_guide_versions";
const MAX_VERSIONS = 30;
const MAX_NAME = 40;

type Stored = { id: string; name: string; savedAt: string; savedBy: string; itemCount: number; config: GuideConfig };

async function readAll(): Promise<{ versions: Stored[]; updatedAt: string | null }> {
  const { data, error } = await createAdminClient().from("site_settings").select("config, updated_at").eq("section", SECTION).maybeSingle();
  if (error) throw new Error(error.message);
  const raw = (data?.config as { versions?: Stored[] } | null)?.versions;
  return { versions: Array.isArray(raw) ? raw : [], updatedAt: data?.updated_at ?? null };
}

// 읽은 시점 그대로일 때만 쓴다(동시에 두 사람이 저장해도 서로 덮어쓰지 않도록 재시도).
async function mutate(fn: (list: Stored[]) => Stored[]): Promise<void> {
  const table = createAdminClient().from("site_settings");
  for (let attempt = 0; attempt < 3; attempt++) {
    const { versions, updatedAt } = await readAll();
    const next = fn(versions);
    const now = new Date().toISOString();
    const res = updatedAt
      ? await table.update({ config: { versions: next }, updated_at: now }).eq("section", SECTION).eq("updated_at", updatedAt).select("updated_at")
      : await table.insert({ section: SECTION, config: { versions: next }, updated_at: now }).select("updated_at");
    if (res.error && res.error.code !== "23505") throw new Error(res.error.message);
    if (!res.error && res.data?.length) return;
  }
  throw new Error("다른 사람이 동시에 저장하고 있습니다. 잠시 뒤 다시 시도해 주세요.");
}

const fail = (e: unknown) => NextResponse.json({ error: e instanceof Error ? e.message : "처리하지 못했습니다." }, { status: 500 });

export async function GET(req: Request) {
  if (!(await getAdminMember())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const { versions } = await readAll();
    const id = new URL(req.url).searchParams.get("id");
    if (id) {
      const v = versions.find((x) => x.id === id);
      return v ? NextResponse.json({ config: normalizeGuide(v.config), name: v.name }) : NextResponse.json({ error: "버전을 찾을 수 없습니다." }, { status: 404 });
    }
    const list = versions.map(({ config: _c, ...meta }) => meta).sort((a, b) => b.savedAt.localeCompare(a.savedAt));
    return NextResponse.json({ versions: list });
  } catch (e) { return fail(e); }
}

export async function POST(req: Request) {
  const member = await getAdminMember();
  if (!member) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await req.json().catch(() => null);
  const name = typeof body?.name === "string" ? body.name.trim().slice(0, MAX_NAME) : "";
  if (!name) return NextResponse.json({ error: "이름을 입력해 주세요." }, { status: 400 });
  if (!body?.config || typeof body.config !== "object") return NextResponse.json({ error: "저장할 내용이 없습니다." }, { status: 400 });
  const config = normalizeGuide(body.config);
  const errors = validateGuide(config);
  if (errors.length) return NextResponse.json({ error: errors.join("\n") }, { status: 400 });
  try {
    const entry: Stored = {
      id: `v${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
      name, savedAt: new Date().toISOString(), savedBy: member.name || String(member.id),
      itemCount: config.items.filter((i) => !i.hidden).length, config,
    };
    // 같은 이름이면 그 버전을 갱신하고, 새 이름이면 추가한다(오래된 것부터 밀려난다).
    await mutate((list) => [entry, ...list.filter((v) => v.name !== name)].slice(0, MAX_VERSIONS));
    await logAudit({ action: "update", resource: "site-settings", resourceLabel: "사이트 설정", target: SECTION, summary: `안전화 가이드 버전 저장 (${name})` });
    const { config: _c, ...meta } = entry;
    return NextResponse.json({ version: meta });
  } catch (e) { return fail(e); }
}

export async function DELETE(req: Request) {
  if (!(await getAdminMember())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const id = new URL(req.url).searchParams.get("id");
  if (!id) return NextResponse.json({ error: "삭제할 버전이 없습니다." }, { status: 400 });
  try {
    await mutate((list) => list.filter((v) => v.id !== id));
    await logAudit({ action: "delete", resource: "site-settings", resourceLabel: "사이트 설정", target: SECTION, summary: "안전화 가이드 버전 삭제" });
    return NextResponse.json({ ok: true });
  } catch (e) { return fail(e); }
}
