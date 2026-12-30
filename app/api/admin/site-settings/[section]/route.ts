import { NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { createAdminClient } from "@/lib/supabase-server";
import { isAdmin } from "@/lib/admin-auth";
import { logAudit } from "@/lib/audit-server";
import { PROMOTION_SETTINGS_PREFIX } from "@/app/admin/promotions/entries/events";

// 공개 GET이 막혀선 안 되는 섹션(팝업·기획전·카테고리 등은 클라이언트에서 조회)과 달리,
// 민감 정보가 담긴 섹션은 관리자만 읽을 수 있게 한다.
// admin_favorites: 관리자 UI 개인설정(즐겨찾기) — 관리자만 조회.
// store_status: 지점 현황(담당자 연락처·이메일 등 개인정보 포함) — 관리자만 조회.
// ih_mobile_viewer: 인플루언서 허브 모바일 뷰어의 "로그인 없이 접근" 토큰 — 유출되면 누구나 데이터를 볼 수 있어 관리자만 조회.
const SENSITIVE_SECTIONS = new Set(["notifications", "admin_favorites", "store_status", "ih_mobile_viewer", "giveaway_state", "home_magazine_versions"]);

// 감사로그를 남기지 않는 섹션(관리자 UI 개인설정 등 — 로그 노이즈 방지).
const NO_AUDIT_SECTIONS = new Set(["admin_favorites"]);

// wjumun 연동 전용 섹션 — 암호화된 계정·가맹점 스냅샷(개인정보)이 들어있어
// 이 범용 API로는 읽기/쓰기 모두 막고, /api/admin/wjumun/* 전용 라우트로만 다룬다.
const WJUMUN_PRIVATE_SECTIONS = new Set(["wjumun_credentials", "wjumun_snapshot"]);

// 유니폼 설정은 비공개 화면의 내용이라 전용 라우트(/api/admin/uniform)로만 다룬다.
const isPrivateSection = (section: string) =>
  WJUMUN_PRIVATE_SECTIONS.has(section) || section === "uniform_page" || section === "excluded_ips" || section.startsWith(PROMOTION_SETTINGS_PREFIX);

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ section: string }> }
) {
  const { section } = await params;
  if (isPrivateSection(section)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if ((SENSITIVE_SECTIONS.has(section) || section.startsWith("giveaway_")) && !(await isAdmin())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("site_settings")
    .select("config")
    .eq("section", section)
    .maybeSingle();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data?.config ?? null);
}

export async function PUT(
  req: Request,
  { params }: { params: Promise<{ section: string }> }
) {
  if (!(await isAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { section } = await params;
  if (isPrivateSection(section)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  let config = await req.json();
  const supabase = createAdminClient();
  // 매거진 챕터 "사진 모음"(gallery) 보호 — 오래 열어 둔 관리자 화면·예전 버전 화면에서 저장하면 gallery 가 빈 값으로
  // 덮어써져 올려 둔 사진이 사라진 적이 있다. 저장 요청에 gallery 가 없거나 비어 있으면 기존 값을 유지하고,
  // 관리자가 일부러 비운 챕터만(__clearGallery) 비운다.
  if (section === "home_magazine" && config && typeof config === "object") {
    const cleared = new Set<string>(Array.isArray(config.__clearGallery) ? config.__clearGallery : []);
    delete config.__clearGallery;
    if (Array.isArray(config.chapters)) {
      const { data: prev } = await supabase.from("site_settings").select("config").eq("section", section).maybeSingle();
      const old = new Map<string, unknown>(((prev?.config as { chapters?: { id: string; gallery?: unknown[] }[] } | null)?.chapters ?? []).map((c) => [c.id, c.gallery]));
      config = {
        ...config,
        chapters: config.chapters.map((c: { id: string; gallery?: unknown[] }) => {
          const have = Array.isArray(c.gallery) && c.gallery.length > 0;
          const prevG = old.get(c.id);
          if (have || cleared.has(c.id) || !Array.isArray(prevG) || prevG.length === 0) return c;
          return { ...c, gallery: prevG };
        }),
      };
    }
  }
  const { error } = await supabase
    .from("site_settings")
    .upsert({ section, config, updated_at: new Date().toISOString() }, { onConflict: "section" });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  // 캐시된 섹션(예: 탑바)을 즉시 갱신 — getTopbarConfig 가 tags:["topbar"]로 캐싱됨.
  // Next 16: 라우트 핸들러에서는 revalidateTag(tag, "max") 형태로 호출(updateTag 는 서버액션 전용).
  revalidateTag(section, "max");
  if (!NO_AUDIT_SECTIONS.has(section)) {
    await logAudit({
      action: "update",
      resource: "site-settings",
      resourceLabel: "사이트 설정",
      target: section,
      summary: `사이트 설정 '${section}' 수정`,
    });
  }
  return NextResponse.json({ ok: true });
}
