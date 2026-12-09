import { unstable_noStore as noStore } from "next/cache";
import { createAdminClient } from "@/lib/supabase-server";
import {
  DEFAULT_ROSTER, computeMonth, emptyMonth,
  type LunchMember, type LunchMonthData, type LunchMonthResult,
} from "@/lib/lunch-duty";

// 점심 매장 근무 스케줄 저장소 — 새 테이블 없이 site_settings(section+config) 재사용.
//  · lunch_duty_roster      : 로테이션 명단(순서가 곧 순번)
//  · lunch_duty_YYYY-MM     : 월별 연차·칸 수·교환(overrides)·변경 이력
const ROSTER_SECTION = "lunch_duty_roster";
const monthSection = (key: string) => `lunch_duty_${key}`;
const MAX_LOG = 100;

function normalizeMonth(raw: unknown): LunchMonthData {
  const c = (raw && typeof raw === "object" ? raw : {}) as Partial<LunchMonthData>;
  return {
    included: Array.isArray(c.included) ? c.included.filter((v) => typeof v === "string") : undefined,
    assignedAt: typeof c.assignedAt === "string" ? c.assignedAt : undefined,
    seed: typeof c.seed === "number" ? c.seed : undefined,
    slots: c.slots && typeof c.slots === "object" ? c.slots : {},
    leaves: Array.isArray(c.leaves) ? c.leaves : [],
    overrides: c.overrides && typeof c.overrides === "object" ? c.overrides : {},
    holidays: c.holidays && typeof c.holidays === "object" ? c.holidays : {},
    extras: c.extras && typeof c.extras === "object" ? c.extras : {},
    log: Array.isArray(c.log) ? c.log.slice(-MAX_LOG) : [],
  };
}

export async function getLunchRoster(): Promise<LunchMember[]> {
  noStore();
  try {
    const { data } = await createAdminClient().from("site_settings").select("config").eq("section", ROSTER_SECTION).maybeSingle();
    const members = (data?.config as { members?: LunchMember[] } | null)?.members;
    if (Array.isArray(members) && members.length > 0) return members.filter((m) => m && typeof m.name === "string");
  } catch { /* 폴백 */ }
  return DEFAULT_ROSTER;
}

export async function saveLunchRoster(members: LunchMember[]): Promise<boolean> {
  const { error } = await createAdminClient().from("site_settings")
    .upsert({ section: ROSTER_SECTION, config: { members }, updated_at: new Date().toISOString() }, { onConflict: "section" });
  return !error;
}

/** 한 달 데이터 + 계산 결과. */
export async function getLunchMonth(key: string): Promise<{ data: LunchMonthData; result: LunchMonthResult; roster: LunchMember[] }> {
  noStore();
  const roster = await getLunchRoster();
  const { data: row } = await createAdminClient().from("site_settings").select("config").eq("section", monthSection(key)).maybeSingle();
  const data = row ? normalizeMonth(row.config) : emptyMonth();
  return { data, result: computeMonth(key, roster, data), roster };
}

/** 최신 저장본을 읽어 변경을 적용하고 저장한다(동시 편집 시 마지막 작업 기준으로 병합). */
export async function mutateLunchMonth(
  key: string,
  by: string,
  change: (data: LunchMonthData) => string | null, // 오류 문구 또는 null(성공). data 를 직접 수정한다.
  logText: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const db = createAdminClient();
  const { data: row } = await db.from("site_settings").select("config").eq("section", monthSection(key)).maybeSingle();
  const data = normalizeMonth(row?.config);
  const err = change(data);
  if (err) return { ok: false, error: err };
  data.log = [...data.log, { at: new Date().toISOString(), by, text: logText }].slice(-MAX_LOG);
  const { error } = await db.from("site_settings")
    .upsert({ section: monthSection(key), config: data, updated_at: new Date().toISOString() }, { onConflict: "section" });
  return error ? { ok: false, error: "저장하지 못했습니다. 잠시 후 다시 시도해 주세요." } : { ok: true };
}

// 단독(외부) 페이지 — /lunch-duty/pop. 로그인 없이 주소만 알면 열리고, 이 값으로 서버 동작을 허용한다.
export const EXTERNAL_SLUG = "pop";

export async function isValidShareToken(token: unknown): Promise<boolean> {
  return token === EXTERNAL_SLUG;
}
