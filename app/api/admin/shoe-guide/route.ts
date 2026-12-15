// 안전화 가이드 읽기·저장 (관리자 전용). 저장 전까지는 코드의 초기 데이터(기존 인쇄물 50개 모델)를 돌려준다.
import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/admin-auth";
import { logAudit } from "@/lib/audit-server";
import { createAdminClient } from "@/lib/supabase-server";
import { SHOE_GUIDE_SECTION, normalizeGuide, validateGuide } from "@/lib/shoe-guide";

const CONFLICT = "다른 곳에서 먼저 저장했습니다. 화면을 새로 연 뒤 다시 수정해 주세요.";

export async function GET() {
  if (!(await isAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { data, error } = await createAdminClient()
    .from("site_settings").select("config, updated_at").eq("section", SHOE_GUIDE_SECTION).maybeSingle();
  // 읽기에 실패했는데 기본값을 돌려주면 이어진 저장이 기존 내용을 덮어쓴다.
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ config: normalizeGuide(data?.config), updatedAt: data?.updated_at ?? null, saved: !!data });
}

export async function PUT(req: Request) {
  if (!(await isAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await req.json().catch(() => null);
  if (!body?.config || typeof body.config !== "object") return NextResponse.json({ error: "저장할 내용이 없습니다." }, { status: 400 });

  const config = normalizeGuide(body.config);
  const errors = validateGuide(config);
  if (errors.length) return NextResponse.json({ error: errors.join("\n") }, { status: 400 });

  const table = createAdminClient().from("site_settings");
  const updatedAt = new Date().toISOString();
  const base = typeof body.updatedAt === "string" ? body.updatedAt : null;
  // 화면을 연 시점의 저장본이 그대로일 때만 덮어쓴다. 첫 저장은 insert.
  const { data, error } = base
    ? await table.update({ config, updated_at: updatedAt }).eq("section", SHOE_GUIDE_SECTION).eq("updated_at", base).select("updated_at")
    : await table.insert({ section: SHOE_GUIDE_SECTION, config, updated_at: updatedAt }).select("updated_at");
  if (error) {
    const duplicated = error.code === "23505";
    return NextResponse.json({ error: duplicated ? CONFLICT : error.message }, { status: duplicated ? 409 : 500 });
  }
  if (!data?.length) return NextResponse.json({ error: CONFLICT }, { status: 409 });

  await logAudit({
    action: "update",
    resource: "site-settings",
    resourceLabel: "사이트 설정",
    target: SHOE_GUIDE_SECTION,
    summary: `안전화 가이드 저장 (제품 ${config.items.filter((i) => !i.hidden).length}개)`,
  });
  return NextResponse.json({ config, updatedAt: data[0].updated_at, saved: true });
}
