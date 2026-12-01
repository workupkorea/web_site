// 유니폼 설정 읽기·저장 (S관리자 전용). 비공개 내용이 담겨 범용 site-settings API 에서는 막아 둔다.
import { NextResponse } from "next/server";
import { isSuperAdmin } from "@/lib/admin-auth";
import { logAudit } from "@/lib/audit-server";
import { createAdminClient } from "@/lib/supabase-server";
import { UNIFORM_SECTION } from "@/lib/uniform";
import { normalizeUniformConfig, validateUniformConfig } from "@/lib/uniform-config";

const CONFLICT = "다른 곳에서 먼저 저장했습니다. 화면을 새로 연 뒤 다시 수정해 주세요.";

export async function GET() {
  if (!(await isSuperAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { data, error } = await createAdminClient()
    .from("site_settings").select("config, updated_at").eq("section", UNIFORM_SECTION).maybeSingle();
  // 읽기에 실패했는데 기본값을 돌려주면, 이어진 저장이 기존 설정을 덮어쓴다.
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ config: normalizeUniformConfig(data?.config), updatedAt: data?.updated_at ?? null });
}

export async function PUT(req: Request) {
  if (!(await isSuperAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await req.json().catch(() => null);
  if (!body?.config || typeof body.config !== "object") return NextResponse.json({ error: "저장할 내용이 없습니다." }, { status: 400 });

  const config = normalizeUniformConfig(body.config);
  const errors = validateUniformConfig(config);
  if (errors.length) return NextResponse.json({ error: errors.join("\n") }, { status: 400 });

  const table = createAdminClient().from("site_settings");
  const updatedAt = new Date().toISOString();
  const base = typeof body.updatedAt === "string" ? body.updatedAt : null;
  // 화면을 연 시점의 저장본이 그대로일 때만 덮어쓴다.
  const { data, error } = base
    ? await table.update({ config, updated_at: updatedAt }).eq("section", UNIFORM_SECTION).eq("updated_at", base).select("updated_at")
    : await table.insert({ section: UNIFORM_SECTION, config, updated_at: updatedAt }).select("updated_at");
  if (error) {
    const duplicated = error.code === "23505";
    return NextResponse.json({ error: duplicated ? CONFLICT : error.message }, { status: duplicated ? 409 : 500 });
  }
  if (!data?.length) return NextResponse.json({ error: CONFLICT }, { status: 409 });

  await logAudit({
    action: "update",
    resource: "site-settings",
    resourceLabel: "사이트 설정",
    target: UNIFORM_SECTION,
    summary: `유니폼 설정 저장 (${config.published ? "공개" : "비공개"})`,
  });
  return NextResponse.json({ config, updatedAt: data[0].updated_at });
}
