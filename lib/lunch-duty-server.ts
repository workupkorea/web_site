import { unstable_noStore as noStore } from "next/cache";
import { createAdminClient } from "@/lib/supabase-server";
import {
  DEFAULT_ROSTER, addMonths, carryFrom, computeMonth, emptyMonth, snapshotOf,
  type LunchCarry,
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
    carry: c.carry && typeof c.carry === "object" && c.carry.offset && c.carry.since ? c.carry : undefined,
    frozen: c.frozen && typeof c.frozen === "object" ? c.frozen : undefined,
    initial: c.initial && typeof c.initial === "object" && typeof c.initial.at === "string" && c.initial.days && typeof c.initial.days === "object" ? c.initial : undefined,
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

/** 전월 배정에서 이어받을 값 — 전월에 저장된 데이터가 없으면 이어받을 것이 없다(undefined). */
export async function liveCarry(key: string, roster: LunchMember[]): Promise<LunchCarry | undefined> {
  const prevKey = addMonths(key, -1);
  const { data: row } = await createAdminClient().from("site_settings").select("config").eq("section", monthSection(prevKey)).maybeSingle();
  if (!row) return undefined;
  const prevData = normalizeMonth(row.config);
  // 전월도 자기 전월 값(prevData.carry)을 이미 기록해 두었으므로 한 단계만 계산하면 화면에 보이는 전월과 같은 결과다
  return carryFrom(computeMonth(prevKey, roster, prevData), roster);
}

/** 한 달 데이터 + 계산 결과. */
export async function getLunchMonth(key: string): Promise<{ data: LunchMonthData; result: LunchMonthResult; roster: LunchMember[] }> {
  noStore();
  const roster = await getLunchRoster();
  const { data: row } = await createAdminClient().from("site_settings").select("config").eq("section", monthSection(key)).maybeSingle();
  const data = row ? normalizeMonth(row.config) : emptyMonth();
  if (!row) data.carry = await liveCarry(key, roster); // 아직 저장 전인 달은 전월 근무 횟수를 이어받아 미리 계산
  return { data, result: computeMonth(key, roster, data), roster };
}

/**
 * 명단 변경 직전에 호출 — 저장된 모든 달(+이번 달)의 현재 배정을 날짜별로 고정한다.
 * 이후 사무실·매장 인원이 추가·삭제·수정되어도 기존 칸은 그대로 두고, 못 쓰게 된 칸만 새로 채운다.
 */
export async function freezeMonths(roster: LunchMember[]): Promise<void> {
  const db = createAdminClient();
  const kst = new Date(Date.now() + 9 * 3_600_000);
  const keys = new Set([`${kst.getUTCFullYear()}-${String(kst.getUTCMonth() + 1).padStart(2, "0")}`]);
  const { data: rows } = await db.from("site_settings").select("section").like("section", "lunch_duty_____-__");
  for (const r of rows ?? []) keys.add(String(r.section).slice("lunch_duty_".length));
  for (const key of keys) {
    const { data: row } = await db.from("site_settings").select("config").eq("section", monthSection(key)).maybeSingle();
    const data = normalizeMonth(row?.config);
    if (!row) data.carry = await liveCarry(key, roster);
    data.frozen = snapshotOf(computeMonth(key, roster, data));
    await db.from("site_settings").upsert({ section: monthSection(key), config: data, updated_at: new Date().toISOString() }, { onConflict: "section" });
  }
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
  if (!row) data.carry = await liveCarry(key, await getLunchRoster()); // 처음 저장되는 달은 전월 이어받기 값을 함께 기록해 고정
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
