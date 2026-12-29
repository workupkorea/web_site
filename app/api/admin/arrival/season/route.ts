import { NextRequest, NextResponse } from "next/server";
import { getAdminMember, isSuperAdmin } from "@/lib/admin-auth";
import { createAdminClient } from "@/lib/supabase-server";
import { getSeasonConfigOrDefault, getSeasonSnapshot, listSnapshotSeasons } from "@/lib/arrival";

export const dynamic = "force-dynamic";

// 입고 스케쥴의 시즌 선택: 현재 시즌(수정 가능) + 지난 시즌 보관본(조회만) + 기본으로 열 시즌
const SECTION = "arrival_default_season";
const unauthorized = () => NextResponse.json({ error: "Unauthorized" }, { status: 401 });
const failed = (e: unknown) => NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });

async function listSeasons() {
  // 보관 테이블을 아직 만들지 않았어도 현재 시즌 화면은 열려야 한다
  const archived = await listSnapshotSeasons().catch(() => []);
  const { dataSeason, sheet } = await getSeasonConfigOrDefault();
  return { current: dataSeason, syncClosed: !sheet, seasons: [...new Set([dataSeason, ...archived.map(a => a.season)])] };
}

export async function GET(req: NextRequest) {
  if (!(await getAdminMember())) return unauthorized();

  try {
    const season = req.nextUrl.searchParams.get("season");
    if (season) return NextResponse.json({ products: (await getSeasonSnapshot(season)) ?? [] });

    const [{ current, seasons, syncClosed }, { data }] = await Promise.all([
      listSeasons(),
      createAdminClient().from("site_settings").select("config").eq("section", SECTION).maybeSingle(),
    ]);
    const saved = (data?.config as { season?: string } | null)?.season;
    return NextResponse.json({
      current,
      seasons,
      syncClosed,
      canAddSeason: await isSuperAdmin(),
      defaultSeason: saved && seasons.includes(saved) ? saved : current,
    });
  } catch (e) {
    return failed(e);
  }
}

export async function PUT(req: NextRequest) {
  if (!(await getAdminMember())) return unauthorized();

  const { season } = await req.json().catch(() => ({}));
  if (typeof season !== "string" || !(await listSeasons()).seasons.includes(season)) {
    return NextResponse.json({ error: "선택할 수 없는 시즌입니다." }, { status: 400 });
  }
  const { error } = await createAdminClient()
    .from("site_settings")
    .upsert({ section: SECTION, config: { season } }, { onConflict: "section" });
  return error ? failed(error.message) : NextResponse.json({ ok: true });
}
