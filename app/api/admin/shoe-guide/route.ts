// 안전화 가이드 읽기·저장 (관리자 전용). 저장 전까지는 코드의 초기 데이터(기존 인쇄물 50개 모델)를 돌려준다.
import { NextResponse } from "next/server";
import { getAdminMember, isAdmin } from "@/lib/admin-auth";
import { logAudit } from "@/lib/audit-server";
import { createAdminClient } from "@/lib/supabase-server";
import { SHOE_GUIDE_SECTION, diffGuide, itemChangeNotes, normalizeGuide, validateGuide } from "@/lib/shoe-guide";
import { appendHistory, readGuideLog } from "@/lib/shoe-guide-log";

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
  const member = await getAdminMember();
  if (!member) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await req.json().catch(() => null);
  if (!body?.config || typeof body.config !== "object") return NextResponse.json({ error: "저장할 내용이 없습니다." }, { status: 400 });

  const config = normalizeGuide(body.config);
  const errors = validateGuide(config);
  if (errors.length) return NextResponse.json({ error: errors.join("\n") }, { status: 400 });

  const table = createAdminClient().from("site_settings");
  // 수정 내역을 만들기 위해 저장 직전 본을 읽어 둔다(읽기 실패해도 저장은 진행).
  const { data: before } = await table.select("config").eq("section", SHOE_GUIDE_SECTION).maybeSingle();
  // 메모 확인(지우기)은 수정 요청 링크를 보낸 사람만 할 수 있다. 링크로 들어온 사람의 저장이거나 보낸 사람이 아니면 기존 메모를 되살린다.
  const beforeMemo = new Map(normalizeGuide(before?.config).items.filter((i) => i.memo).map((i) => [i.id, i.memo as string]));
  if (beforeMemo.size) {
    let canApprove = body.trackChanges !== true;
    if (canApprove) {
      const reqs = (await readGuideLog().catch(() => ({ requests: [] as { createdBy: string }[] }))).requests;
      canApprove = reqs.length === 0 || reqs.some((r) => r.createdBy === (member.name || String(member.id)));
    }
    if (!canApprove) for (const it of config.items) { const m = beforeMemo.get(it.id); if (m && !(it.memo ?? "").startsWith(m)) it.memo = m; }
  }
  // 수정 요청 링크로 들어온 사람의 저장이면, 바뀐 제품마다 "누가 무엇을 바꿨는지"를 칩 메모로 남긴다(확인하면 지워짐).
  if (body.trackChanges === true) {
    const notes = itemChangeNotes(normalizeGuide(before?.config), config);
    const who = member.name || String(member.id);
    for (const it of config.items) {
      const n = notes[it.id];
      if (n) it.memo = [it.memo, `${who}: ${n.join(" / ")}`].filter(Boolean).join("\n").slice(-400);
    }
  }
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

  try {
    await appendHistory(member.name || String(member.id), diffGuide(normalizeGuide(before?.config), config));
  } catch { /* 내역 기록 실패가 저장을 막지 않는다 */ }
  await logAudit({
    action: "update",
    resource: "site-settings",
    resourceLabel: "사이트 설정",
    target: SHOE_GUIDE_SECTION,
    summary: `안전화 가이드 저장 (제품 ${config.items.filter((i) => !i.hidden).length}개)`,
  });
  return NextResponse.json({ config, updatedAt: data[0].updated_at, saved: true });
}
