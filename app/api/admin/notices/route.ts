import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase-server";
import { isAdmin } from "@/lib/admin-auth";
import { logAudit } from "@/lib/audit-server";
import { getBulkShipStoreIds } from "@/lib/wjumun-sync";
import { todayKST } from "@/lib/store-changes";
import { fetchPassEntries } from "@/lib/pass-entries";
import { getNoticeSchedule, normalizeNoticeTime, syncScheduledNotices } from "@/lib/notices";

export async function GET() {
  if (!(await isAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  await syncScheduledNotices();
  const sb = createAdminClient();
  const base = "id, product_id, notice_date, status, opened_at, closed_at, created_at, description, extra_images, temp_name, temp_image_url, temp_tagline, badge, products(id, name, image_url, registration_status)";
  const run = (cols: string) =>
    sb.from("notices").select(cols).order("notice_date", { ascending: false }).order("created_at", { ascending: false });
  // temp_image_portrait 컬럼이 아직 없는 DB에서도 목록이 열리도록 실패 시 기존 컬럼만으로 재조회한다.
  let { data, error } = await run(`${base}, temp_image_portrait, open_time, close_time, open_mode, close_mode`);
  if (error) ({ data, error } = await run(`${base}, temp_image_portrait, open_time, close_time`));
  if (error) ({ data, error } = await run(`${base}, temp_image_portrait`));
  if (error) ({ data, error } = await run(base));
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  // 공지별 패스율 계산용 — 패스 건수와 활성 지점 수(미응답 지점은 출고로 친다).
  const rows = (data ?? []) as unknown as { id: string }[];
  const ids = rows.map((r) => r.id);
  // 일괄출고금지점은 패스율 분모·분자 모두에서 제외한다.
  const [{ data: activeStores }, passEntries, bulkIds] = await Promise.all([
    sb.from("stores").select("id").is("closed_at", null),
    fetchPassEntries(sb, ids),
    getBulkShipStoreIds(sb),
  ]);
  const storeTotal = (activeStores ?? []).filter((s) => !bulkIds.has(s.id)).length;
  const passCount = new Map<string, number>();
  for (const p of passEntries) {
    if (p.status !== "패스" || bulkIds.has(p.store_id)) continue;
    passCount.set(p.notice_id, (passCount.get(p.notice_id) ?? 0) + 1);
  }

  return NextResponse.json(rows.map((r) => ({ ...r, pass_count: passCount.get(r.id) ?? 0, store_total: storeTotal })));
}

export async function POST(req: Request) {
  if (!(await isAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await req.json();
  // 정식 상품(product_id) 또는 마감패스 전용(temp_name) 둘 중 하나는 반드시 있어야 한다.
  if (!body?.product_id && !body?.temp_name) {
    return NextResponse.json({ error: "product_id 또는 temp_name이 필요합니다." }, { status: 400 });
  }
  // 오픈일 — 비우면 오늘. 미래 날짜는 예약 등록, 지난 날짜는 열릴 기회가 없으므로 거부한다.
  const noticeDate: string = body.notice_date || todayKST();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(noticeDate) || noticeDate < todayKST()) {
    return NextResponse.json({ error: "오픈일은 오늘 이후 날짜여야 합니다." }, { status: 400 });
  }
  const sb = createAdminClient();
  // 마감 시각은 항상 공지에 직접 저장한다 — 비워 보내면 전체 마감 시각(마감 관리)을 기본값으로 채운다.
  // 이후 전체 시각을 바꿔도 이미 등록된 공지에는 영향이 없다.
  const schedule = await getNoticeSchedule();
  const closeTime = normalizeNoticeTime(body.close_time) ?? schedule.closeTime;
  const openTime = normalizeNoticeTime(body.open_time) ?? schedule.openTime;
  const { data, error } = await sb
    .from("notices")
    .insert({
      product_id: body.product_id ?? null,
      temp_name: body.product_id ? null : body.temp_name,
      temp_image_url: body.product_id ? null : body.temp_image_url ?? null,
      temp_tagline: body.product_id ? null : body.temp_tagline ?? null,
      notice_date: noticeDate,
      status: "대기",
      description: body.description ?? null,
      extra_images: Array.isArray(body.extra_images) ? body.extra_images : [],
      badge: body.badge ?? null,
      // 컬럼 미적용 DB에서 등록이 깨지지 않도록 true일 때만 보낸다.
      ...(body.product_id || !body.temp_image_portrait ? {} : { temp_image_portrait: true }),
      // 오픈·마감 시각은 항상 공지에 직접 저장한다(비우면 전체 시각으로 채움).
      open_time: openTime,
      close_time: closeTime,
    })
    .select()
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  await logAudit({
    action: "create",
    resource: "notices",
    resourceLabel: "공지",
    target: body.product_name ?? body.temp_name ?? data?.product_id,
    targetId: data?.id,
  });
  return NextResponse.json(data);
}
