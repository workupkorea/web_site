import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/admin-auth";
import { createAdminClient } from "@/lib/supabase-server";
import { logAudit } from "@/lib/audit-server";
import {
  EXCLUDED_IPS_SECTION,
  clearExcludedIpCache,
  clientIp,
  getExcludedIps,
  type ExcludedIp,
} from "@/lib/excluded-ip";

// IPv4(마지막 자리 * 허용) 또는 IPv6
const IP_RULE = /^((\d{1,3}\.){3}(\d{1,3}|\*)|[0-9a-fA-F:]*:[0-9a-fA-F:]+)$/;

export async function GET(req: Request) {
  if (!(await isAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return NextResponse.json({ list: await getExcludedIps(true), currentIp: clientIp(req.headers) });
}

export async function PUT(req: Request) {
  if (!(await isAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await req.json().catch(() => null);
  if (!Array.isArray(body?.list)) return NextResponse.json({ error: "잘못된 요청" }, { status: 400 });
  const list: ExcludedIp[] = body.list.map((r: Partial<ExcludedIp>) => ({
    ip: String(r?.ip ?? "").trim(),
    memo: String(r?.memo ?? "").trim().slice(0, 50),
  }));
  if (list.some((r) => !IP_RULE.test(r.ip))) {
    return NextResponse.json({ error: "IP 형식이 올바르지 않습니다." }, { status: 400 });
  }
  const { error } = await createAdminClient()
    .from("site_settings")
    .upsert(
      { section: EXCLUDED_IPS_SECTION, config: { list }, updated_at: new Date().toISOString() },
      { onConflict: "section" },
    );
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  clearExcludedIpCache();
  await logAudit({ action: "update", resource: "analytics", resourceLabel: "분석/픽셀", summary: "통계 제외 IP 수정" });
  return NextResponse.json({ list });
}
