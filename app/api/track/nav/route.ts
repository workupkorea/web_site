import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase-server";
import { isExcludedIp } from "@/lib/excluded-ip";
import { subExhibitionPath } from "@/lib/home-layout";

const ALLOWED = new Set(["nav_click", "dwell", "home_click", "store_search", "exhibition_product_click"]);
const DEVICES = new Set(["mobile", "tablet", "desktop"]);
const MAX_DWELL_SEC = 1800; // 30분 초과는 방치된 탭으로 보고 상한 처리

// POST /api/track/nav — 상단 메뉴 클릭·체류시간 1건 기록 (공개, 개인정보 없음)
export async function POST(req: Request) {
  if (await isExcludedIp(req.headers)) return new NextResponse(null, { status: 204 });

  let body: Record<string, unknown>;
  try {
    body = JSON.parse(await req.text());
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }

  const eventType = String(body?.event_type ?? "");
  const rawLabel = String(body?.nav_label ?? "");
  const label = (eventType === "store_search" ? rawLabel.trim().replace(/\s+/g, " ") : rawLabel).slice(0, 100);
  if (!ALLOWED.has(eventType) || !label) return NextResponse.json({ ok: false }, { status: 400 });
  const rawPath = String(body?.path ?? "").slice(0, 300);
  const path = eventType === "exhibition_product_click" ? subExhibitionPath(rawPath) : rawPath;
  if (path === undefined) return NextResponse.json({ ok: false }, { status: 400 });

  let duration: number | null = null;
  if (eventType === "dwell") {
    const n = Math.round(Number(body?.duration_sec));
    if (!Number.isFinite(n) || n < 1) return new NextResponse(null, { status: 204 });
    duration = Math.min(n, MAX_DWELL_SEC);
  }

  try {
    const supabase = createAdminClient();
    const row: Record<string, unknown> = {
      event_type: eventType,
      nav_label: label,
      href: String(body?.href ?? "").slice(0, 300),
      path,
      duration_sec: duration,
      visitor_id: String(body?.visitor_id ?? "").slice(0, 64),
    };
    const device = String(body?.device ?? "");
    // device 컬럼이 아직 없는 DB에서도 기록이 유실되지 않도록 실패 시 device 없이 재시도
    const { error } = await supabase.from("nav_events").insert(DEVICES.has(device) ? { ...row, device } : row);
    if (error && DEVICES.has(device)) await supabase.from("nav_events").insert(row);
  } catch {
    /* 기록 실패는 조용히 무시 */
  }
  return new NextResponse(null, { status: 204 });
}
