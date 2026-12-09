// 점심시간 매장 근무(순번) 스케줄 — 순수 계산 로직 (서버·클라이언트 공용, 외부 의존 없음).
//
// 구성원
//  - 매장 매니저(role "store"): 지정한 근무 요일(기본 매일)에 매장에 상주한다. 연차를 내면 그 날 매장 인원이 줄어든다.
//  - 사무실 직원(그 외): 점심 근무 로테이션. 부족한 매장 인원을 순번대로 채운다(1차, 2차, …).
//
// 규칙
//  - 평일(월~금)만 배정한다. 하루 총 인원은 4명: 지원 인원 = 4 - 출근한 매장 매니저 수.
//    (매장 매니저가 등록되지 않았다면 기본 패턴 월1/화~목2/금1명을 쓴다.)
//  - 날짜별로 지원 인원을 직접 지정할 수 있다(0 = "매장 4명" 확정일, 지원 없음).
//  - 사무실 직원은 한 달 동안 인원별 근무 횟수가 비슷하도록(차이 최대 1회) 랜덤으로 배정한다.
//    1년 미만 직원은 근무 횟수를 JUNIOR_WEIGHT 배로 계산해 조금 더 많이 투입한다.
//    같은 사람이 연속 평일에 몰리지 않게 하고, 연차자는 그 날 제외한다.
//  - 매니저가 연차를 내면 지원 인원이 늘어난다(최대 2명).
//  - 랜덤 결과는 seed 로 재현되며, seed 를 바꾸면 새로 배정된다.
//  - 직접 교환한 날은 overrides 로 고정한다.

export type LunchRole = "staff" | "store";

// 저장된 옛 값("manager"/"office")은 모두 사무실 직원으로 취급한다.
export type LunchAbsence = { id: string; from: string; to: string; reason?: string }; // 배정 제외 기간(양 끝 날짜 포함)
export type LunchMember = { name: string; title?: string; role?: LunchRole | "manager" | "office"; junior?: boolean; joinedAt?: string; workdays?: number[]; absences?: LunchAbsence[] }; // junior = 1년 미만, workdays = 매장 매니저 근무 요일(1=월~5=금, 없으면 매일)

export const isStoreManager = (m: LunchMember) => m.role === "store";
/** 매장 매니저가 그 요일에 근무하는지(근무 요일 미설정이면 평일 매일). */
export const worksOn = (m: LunchMember, weekday: number) => !m.workdays || m.workdays.includes(weekday);
/** 사무실 직원이 그 날짜에 배정 제외 기간인지. */
export const isExcluded = (m: LunchMember | undefined, date: string) => !!m?.absences?.some((a) => a.from <= date && date <= a.to);
/** 이 달 배정 대상 직원 — 명단 추가 뒤 배정 버튼을 누르기 전에는 새 직원을 넣지 않는다(기존 배정 유지). */
export const poolOf = (roster: LunchMember[], data: LunchMonthData) =>
  roster.filter((m) => !isStoreManager(m) && (!m.joinedAt || (!!data.assignedAt && data.assignedAt >= m.joinedAt)));
/** 명단에 추가됐지만 이 달 배정에 아직 반영되지 않은 사무실 직원(today를 주면 배제 기간이 남아 있는 직원은 뺀다). */
export const pendingNewMembers = (roster: LunchMember[], data: LunchMonthData, today?: string) => {
  const inPool = new Set(poolOf(roster, data).map((m) => m.name));
  return roster.filter((m) => !isStoreManager(m) && !inPool.has(m.name) && !data.included?.includes(m.name) && !(today && m.absences?.some((a) => a.to >= today))).map((m) => m.name);
};
export const storeOf = (roster: LunchMember[]) => roster.filter(isStoreManager);
export const staffOf = (roster: LunchMember[]) => roster.filter((m) => !isStoreManager(m));

export type LunchLeave = { id: string; date: string; name: string; reason?: string };

export type LunchMonthData = {
  included?: string[]; // '새 인원 배정'으로 기존 배정에 끼워 넣은 직원(교환 기록으로 반영)
  assignedAt?: string; // 마지막으로 '랜덤 배정'/'배정 초기화'를 누른 시각(ISO) — 이 시각 이후 추가된 직원은 다시 배정하기 전까지 제외
  seed?: number; // 랜덤 배정 시드(없으면 월 기준 고정값)
  slots: Record<string, number>; // 날짜별 지원 인원(기본값 덮어쓰기)
  leaves: LunchLeave[];
  overrides: Record<string, { s: (string | null)[] }>;
  holidays?: Record<string, boolean>; // 날짜별 휴일 지정(true=휴일, false=근무일). 없으면 기본 공휴일표를 따른다
  extras?: Record<string, string[]>; // 날짜별 추가 투입 매니저(인원 부족 시 근무 요일 외 등록)
  log: { at: string; by: string; text: string }[];
};

export type LunchDay = {
  date: string; // YYYY-MM-DD
  weekday: number; // 0=일 … 6=토
  holiday: boolean; // 휴일(배정 없음)
  full: boolean; // "매장 4명" 확정일(지원 없음)
  store: string[]; // 출근한 매장 매니저
  support: (string | null)[]; // 사무실 지원 1차, 2차 … (null = 배정 불가)
  base: (string | null)[]; // 교환·대체·배제 기간 반영 전 자동 배정자(변경 표시용)
  leaves: string[]; // 이 날 연차자
  overridden: boolean;
  warnings: string[];
};

export type LunchMonthResult = {
  days: LunchDay[];
  counts: Record<string, number>; // 사무실 직원별 이 달 근무 횟수
};

export const STORE_HEADCOUNT = 4;
// 1년 미만 직원의 목표 근무 횟수 배수(1.3 = 다른 직원보다 약 30% 더 투입)
export const JUNIOR_WEIGHT = 1.3;
export const MAX_SUPPORT_SLOTS = 2; // 사무실 지원은 최대 1차·2차까지

// 최초 로테이션 순서(전한구·김윤성 제외) — 모두 사무실 직원
export const DEFAULT_ROSTER: LunchMember[] = [
  { name: "장병훈", title: "과장" },
  { name: "염한나", title: "차장" },
  { name: "오현진", title: "과장" },
  { name: "추성하", title: "주임" },
  { name: "이소희", title: "대리" },
  { name: "송수진", title: "과장" },
  { name: "나희영", title: "차장" },
  { name: "이지혜", title: "차장" },
  { name: "임준혁", title: "주임" },
  { name: "김진경", title: "차장" },
  { name: "김성훈" },
  { name: "안효정" },
  { name: "박세빈" },
];

// 평일에 걸리는 법정 공휴일(대체공휴일 포함) 기본표 — 이 외의 휴일(임시공휴일·회사 휴무)은 화면에서 직접 지정한다.
export const KR_HOLIDAYS: ReadonlySet<string> = new Set([
  "2026-01-01", "2026-02-16", "2026-02-17", "2026-02-18", "2026-03-02", "2026-05-01", "2026-05-05", "2026-05-25",
  "2026-06-03", "2026-08-17", "2026-09-24", "2026-09-25", "2026-09-26", "2026-10-05", "2026-10-09", "2026-12-25",
  "2027-01-01", "2027-02-08", "2027-02-09", "2027-03-01", "2027-05-05", "2027-05-13", "2027-08-16", "2027-09-14",
  "2027-09-15", "2027-09-16", "2027-10-04", "2027-10-11", "2027-12-27",
]);

export const isHolidayDate = (date: string, holidays?: Record<string, boolean>) => holidays?.[date] ?? KR_HOLIDAYS.has(date);

export const emptyMonth = (): LunchMonthData => ({ slots: {}, leaves: [], overrides: {}, log: [] });

export const pad2 = (n: number) => String(n).padStart(2, "0");
export const monthKey = (year: number, month: number) => `${year}-${pad2(month)}`;
export const isMonthKey = (v: string) => /^\d{4}-(0[1-9]|1[0-2])$/.test(v);
export const isDateKey = (v: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(v) && new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) === v;

export function addMonths(key: string, delta: number): string {
  const [y, m] = key.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return monthKey(d.getUTCFullYear(), d.getUTCMonth() + 1);
}

/** 매장 매니저가 없을 때 쓰는 기본 지원 인원(월1/화~목2/금1) */
export function defaultSlots(weekday: number): number {
  if (weekday === 0 || weekday === 6) return 0;
  return weekday === 1 || weekday === 5 ? 1 : 2;
}

/** 그 날 출근하는 매장 매니저 — 근무 요일이거나 추가 투입으로 등록된 사람(연차자는 제외). */
export const presentManagers = (roster: LunchMember[], weekday: number, onLeave: ReadonlySet<string>, extras: readonly string[] = []) =>
  storeOf(roster).filter((m) => (worksOn(m, weekday) || extras.includes(m.name)) && !onLeave.has(m.name));

/** 그 날의 기본(자동) 지원 인원 — 출근한 매장 매니저 수에 따라 달라진다. */
export function autoSupportCount(roster: LunchMember[], weekday: number, onLeave: ReadonlySet<string>, extras: readonly string[] = []): number {
  if (storeOf(roster).length === 0) return defaultSlots(weekday);
  const present = presentManagers(roster, weekday, onLeave, extras).length;
  return Math.max(0, Math.min(MAX_SUPPORT_SLOTS, STORE_HEADCOUNT - present));
}

/** 해당 월의 평일 날짜 목록 */
export function weekdaysOf(key: string): { date: string; weekday: number }[] {
  const [y, m] = key.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const out: { date: string; weekday: number }[] = [];
  for (let d = 1; d <= last; d++) {
    const weekday = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    if (weekday !== 0 && weekday !== 6) out.push({ date: `${key}-${pad2(d)}`, weekday });
  }
  return out;
}

function hashString(v: string): number {
  let h = 2166136261;
  for (let i = 0; i < v.length; i++) h = Math.imul(h ^ v.charCodeAt(i), 16777619);
  return h >>> 0;
}

// 시드 기반 난수(mulberry32) — 같은 시드면 항상 같은 결과
function seededRandom(seed: number): () => number {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * 한 달 스케줄 계산.
 * 각 지원 칸마다 "이 달 근무 횟수가 가장 적은 사람"을 고르고, 동률이면 어제 근무하지 않은 사람 → 랜덤 순으로 뽑는다.
 */
function computeBase(key: string, roster: LunchMember[], data: LunchMonthData): LunchMonthResult {
  const pool = poolOf(roster, data);
  const staffNames = pool.map((r) => r.name);
  const counts: Record<string, number> = Object.fromEntries(staffNames.map((n) => [n, 0]));
  if (staffNames.length === 0) return { days: [], counts };
  const weightOf = new Map(pool.map((r) => [r.name, r.junior ? JUNIOR_WEIGHT : 1]));
  const storeNames = storeOf(roster).map((r) => r.name);
  const rand = seededRandom((data.seed ?? 0) ^ hashString(key));

  const leaveByDate = new Map<string, Set<string>>();
  for (const l of data.leaves) {
    if (!leaveByDate.has(l.date)) leaveByDate.set(l.date, new Set());
    leaveByDate.get(l.date)!.add(l.name);
  }

  const days: LunchDay[] = [];
  let prevWorked = new Set<string>();
  for (const { date, weekday } of weekdaysOf(key)) {
    if (isHolidayDate(date, data.holidays)) {
      days.push({ date, weekday, holiday: true, full: false, store: [], support: [], base: [], leaves: [], overridden: false, warnings: [] });
      prevWorked = new Set<string>();
      continue;
    }
    const onLeave = leaveByDate.get(date) ?? new Set<string>();
    const extras = data.extras?.[date] ?? [];
    const working = presentManagers(roster, weekday, onLeave, extras).map((m) => m.name);
    // 직접 지정한 지원 인원이 4명 기준 필요 인원보다 적으면 자동으로 부족분을 채운다(0 = "매장 4명" 확정일은 그대로).
    const auto = autoSupportCount(roster, weekday, onLeave, extras);
    const manual = data.slots[date];
    const need = Math.max(0, Math.min(MAX_SUPPORT_SLOTS, manual === undefined ? auto : manual === 0 ? 0 : Math.max(manual, auto)));
    const full = need === 0;
    const day: LunchDay = {
      date, weekday, holiday: false, full,
      store: working,
      support: [], base: [], leaves: [...onLeave], overridden: false, warnings: [],
    };

    const worked = new Set<string>();
    if (!full) {
      for (let i = 0; i < need; i++) {
        const pool = staffNames
          .filter((n) => !onLeave.has(n) && !worked.has(n))
          .map((n) => ({ n, c: counts[n], y: prevWorked.has(n) ? 1 : 0, r: rand() }))
          .sort((a, b) => a.c / weightOf.get(a.n)! - b.c / weightOf.get(b.n)! || a.y - b.y || a.r - b.r);
        const name = pool[0]?.n ?? null;
        day.support.push(name);
        if (name) { worked.add(name); counts[name]++; }
      }

      day.base = [...day.support];
      const ov = data.overrides[date]?.s;
      if (ov) {
        // 교환된 날은 고정값을 쓰고 횟수도 그에 맞춰 보정한다
        day.support.forEach((v, i) => { if (v) { counts[v]--; worked.delete(v); } if (ov[i] !== undefined) day.support[i] = ov[i]; });
        for (const v of day.support) if (v) { counts[v] = (counts[v] ?? 0) + 1; worked.add(v); }
        day.overridden = true;
      }

      const filled = day.support.filter(Boolean) as string[];
      const total = day.store.length + filled.length;
      if (storeNames.length > 0 && total < STORE_HEADCOUNT) day.warnings.push(`인원 부족(${total}/${STORE_HEADCOUNT})`);
      if (storeNames.length === 0 && filled.length < need) day.warnings.push(`지원 인원 부족(${filled.length}/${need})`);
      for (const n of filled) if (onLeave.has(n)) day.warnings.push(`${n} 연차일에 배정됨`);
      if (new Set(filled).size !== filled.length) day.warnings.push("같은 사람이 중복 배정됨");
    }
    prevWorked = worked;
    days.push(day);
  }

  return { days, counts };
}

/**
 * 한 달 스케줄 + 배제 기간 반영.
 * 배제 기간을 무시한 전체 배정을 먼저 만든 뒤, 배제된 직원의 칸만 근무 횟수가 가장 적은 다른 직원으로 채운다.
 * (다른 사람의 근무일은 바뀌지 않는다.)
 */
export function computeMonth(key: string, roster: LunchMember[], data: LunchMonthData): LunchMonthResult {
  const result = computeBase(key, roster, data);
  const all = staffOf(roster);
  if (!all.some((m) => m.absences?.length)) return result;
  const { counts } = result;
  const pool = new Set(poolOf(roster, data).map((m) => m.name));
  const staff = all.filter((m) => pool.has(m.name) || data.included?.includes(m.name));
  for (const m of staff) counts[m.name] ??= 0;
  const byName = new Map(all.map((m) => [m.name, m]));
  const weightOf = (n: string) => (byName.get(n)?.junior ? JUNIOR_WEIGHT : 1);
  let prev = new Set<string>();
  for (const day of result.days) {
    if (!day.holiday && !day.full) {
      day.support.forEach((name, idx) => {
        if (!name || !isExcluded(byName.get(name), day.date)) return;
        const taken = new Set(day.support.filter(Boolean) as string[]);
        const pick = staff
          .filter((m) => !taken.has(m.name) && !day.leaves.includes(m.name) && !isExcluded(m, day.date))
          .sort((a, b) => counts[a.name] / weightOf(a.name) - counts[b.name] / weightOf(b.name) || (prev.has(a.name) ? 1 : 0) - (prev.has(b.name) ? 1 : 0))[0];
        counts[name]--;
        day.support[idx] = pick?.name ?? null;
        if (pick) counts[pick.name]++;
      });
      const filled = day.support.filter(Boolean) as string[];
      const stale = day.warnings.filter((w) => w.startsWith("인원 부족") || w.startsWith("지원 인원 부족"));
      if (stale.length === 0 && filled.length < day.support.length) day.warnings.push(`배제 기간으로 지원 인원 부족(${filled.length}/${day.support.length})`);
    }
    prev = new Set(day.support.filter(Boolean) as string[]);
  }
  return result;
}
