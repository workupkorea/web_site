import { createAdminClient } from "@/lib/supabase-server";

// 통계·광고 픽셀 집계에서 제외할 IP(사무실 등). 관리자 > 분석 > 픽셀 설정에서 관리한다.
export const EXCLUDED_IPS_SECTION = "excluded_ips";
const CACHE_MS = 60_000; // 요청마다 DB를 읽지 않도록 1분 캐시

export type ExcludedIp = { ip: string; memo: string };

let cache: { at: number; list: ExcludedIp[] } | null = null;

export function clientIp(h: Headers): string {
  return (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "").trim();
}

export async function getExcludedIps(fresh = false): Promise<ExcludedIp[]> {
  if (!fresh && cache && Date.now() - cache.at < CACHE_MS) return cache.list;
  try {
    const { data, error } = await createAdminClient()
      .from("site_settings")
      .select("config")
      .eq("section", EXCLUDED_IPS_SECTION)
      .maybeSingle();
    if (error) throw error;
    const list = (data?.config as { list?: ExcludedIp[] } | null)?.list ?? [];
    cache = { at: Date.now(), list };
    return list;
  } catch {
    return cache?.list ?? [];
  }
}

export function clearExcludedIpCache() {
  cache = null;
}

// "1.2.3.4"는 정확히 일치, "1.2.3.*"는 앞자리 일치(유동 IP 대역용)
// IP와 무관하게, "이 기기 제외" 쿠키가 있는 브라우저(외부망 휴대폰 등)도 제외한다.
export const OPT_OUT_COOKIE = "wu_notrack";

export async function isExcludedIp(h: Headers): Promise<boolean> {
  if (h.get("cookie")?.split(/;\s*/).includes(`${OPT_OUT_COOKIE}=1`)) return true;
  const ip = clientIp(h);
  if (!ip) return false;
  const list = await getExcludedIps();
  return list.some(({ ip: rule }) => (rule.endsWith(".*") ? ip.startsWith(rule.slice(0, -1)) : ip === rule));
}
