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
//    같은 사람의 근무 사이에 MIN_GAP_DAYS 평일 이상 간격을 두고, 같은 요일 반복·1차/2차 쏠림을 피한다.
//    연차자와 배제 기간 직원은 그 날 제외하며, 배제가 끝난 직원은 부족한 횟수만큼 먼저 투입된다.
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
/**
 * 이 직원이 자동 배정에 들어오는 시점. "" = 처음부터, "YYYY-MM-DD" = 그 날짜 '이후'부터, null = 자동 배정 제외.
 * 명단 추가 뒤 배정 버튼을 누르기 전에는 새 직원을 넣지 않는다(기존 배정 유지).
 * 단, 배제 기간이 등록된 신규 직원은 마지막 배제 기간이 끝난 다음 날부터 자동으로 배정에 합류한다.
 */
export function availableFrom(m: LunchMember, data: LunchMonthData): string | null {
  if (isStoreManager(m)) return null;
  if (!m.joinedAt || (!!data.assignedAt && data.assignedAt >= m.joinedAt)) return "";
  if (data.included?.includes(m.name)) return null; // '새 인원 배정'으로 이미 끼워 넣음(교환 기록으로 반영)
  const lastEnd = (m.absences ?? []).reduce((mx, a) => (a.to > mx ? a.to : mx), "");
  return lastEnd || null;
}
/** 이 달 자동 배정 대상 직원 */
export const poolOf = (roster: LunchMember[], data: LunchMonthData) => roster.filter((m) => availableFrom(m, data) !== null);
/** 명단에 추가됐지만 이 달 배정에 아직 반영되지 않은 사무실 직원(today를 주면 배제 기간이 남아 있는 직원은 뺀다). */
export const pendingNewMembers = (roster: LunchMember[], data: LunchMonthData, today?: string) =>
  roster
    .filter((m) => {
      if (isStoreManager(m) || data.included?.includes(m.name)) return false;
      const inBase = !m.joinedAt || (!!data.assignedAt && data.assignedAt >= m.joinedAt); // 이 달 최초 배정에 포함된 직원
      return !inBase && !(today && m.absences?.some((a) => a.to >= today));
    })
    .map((m) => m.name);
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
  carry?: LunchCarry; // 전월에서 이어받은 근무 횟수 편차·마지막 근무 후 경과일(이 달을 처음 저장·배정할 때 기록되어 이후 고정)
  frozen?: Record<string, (string | null)[]>; // 명단 변경 직전 배정을 날짜별로 고정한 값 — 사무실·매장 인원이 바뀌어도 기존 칸은 유지(랜덤 배정·배정 초기화 시 해제)
  initial?: { at: string; days: Record<string, (string | null)[]> }; // 초기 배정 현황(랜덤 배정·배정 초기화 시점의 날짜별 1차·2차) — 이후 변경 비교용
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

/** 전월에서 이어받는 값: offset = 전월 근무 횟수(가중 반영)의 평균 대비 편차(+면 많이 근무), since = 전월 마지막 근무 이후 지난 평일 수 */
export type LunchCarry = { offset: Record<string, number>; since: Record<string, number> };

export type LunchMonthResult = {
  days: LunchDay[];
  counts: Record<string, number>; // 사무실 직원별 이 달 근무 횟수
};

/** 계산 결과에서 날짜별 사무실 지원자(휴일·매장 4명 확정일 제외)만 뽑아 초기 배정으로 저장할 형태로 만든다. */
export const snapshotOf = (result: LunchMonthResult): Record<string, (string | null)[]> =>
  Object.fromEntries(result.days.filter((d) => !d.holiday && !d.full).map((d) => [d.date, [...d.support]]));

const CARRY_LIMIT = 1.5; // 전월 편차가 이번 달 배정을 지나치게 좌우하지 않도록 제한

/** 전월 결과에서 이번 달로 이어받을 값을 만든다 — 전월에 적게 근무한 직원이 이번 달에 먼저 배정된다. */
export function carryFrom(prev: LunchMonthResult, roster: LunchMember[]): LunchCarry {
  const byName = new Map(staffOf(roster).map((m) => [m.name, m]));
  const ratios = Object.entries(prev.counts)
    .filter(([n]) => byName.has(n))
    .map(([n, c]) => [n, c / (byName.get(n)!.junior ? JUNIOR_WEIGHT : 1)] as const);
  const mean = ratios.length ? ratios.reduce((s, [, r]) => s + r, 0) / ratios.length : 0;
  const offset: Record<string, number> = {};
  for (const [n, r] of ratios) offset[n] = Math.max(-CARRY_LIMIT, Math.min(CARRY_LIMIT, r - mean));
  const since: Record<string, number> = {};
  prev.days.forEach((d, idx) => {
    for (const n of d.support) if (n) since[n] = prev.days.length - 1 - idx;
  });
  return { offset, since };
}

export const STORE_HEADCOUNT = 4;
// 같은 직원의 근무 사이에 두려는 최소 평일 간격(가능한 한 이보다 가깝게 배정하지 않는다)
export const MIN_GAP_DAYS = 5;
// 한 직원의 월 근무 횟수 상한(이 횟수를 넘기지 않도록 배정하되, 인원이 모자라 불가피하면 넘길 수 있다)
export const MAX_MONTHLY = 3;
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
  const memberOf = new Map(pool.map((r) => [r.name, r]));
  const allStaff = new Map(staffOf(roster).map((r) => [r.name, r])); // 고정된 칸 검증용(현재 명단의 사무실 직원)
  const fromOf = new Map(pool.map((r) => [r.name, availableFrom(r, data) ?? ""])); // 이 날짜 '이후'부터 배정 가능
  // 직원별 마지막 근무 평일 순번(간격 계산용) — 전월 마지막 근무는 이번 달 1일 이전 순번으로 이어받는다
  const lastDayNo = new Map<string, number>(Object.entries(data.carry?.since ?? {}).filter(([n]) => weightOf.has(n)).map(([n, s]) => [n, -s]));
  const offsetOf = (n: string) => data.carry?.offset[n] ?? 0;
  // 고정된 배정에서 직원별 근무 날짜 — 공백을 채울 때 '이 달 전체 횟수'(앞으로 예정된 근무 포함)를 비교하기 위함
  const frozenDates = new Map<string, string[]>();
  for (const [d, names] of Object.entries(data.frozen ?? {})) for (const n of names) if (n) frozenDates.set(n, [...(frozenDates.get(n) ?? []), d]);
  const upcoming = (n: string, date: string) => (frozenDates.get(n) ?? []).filter((d) => d > date).length;
  const dayIdx = new Map(weekdaysOf(key).map((w, i) => [w.date, i + 1])); // 날짜 → 평일 순번(예정된 근무와의 간격 계산용)
  /** 그날 이후로 예정된(고정된) 가장 가까운 근무까지의 평일 수 — 없으면 99 */
  const nextGap = (n: string, date: string, no: number) =>
    Math.min(99, ...(frozenDates.get(n) ?? []).filter((d) => d > date).map((d) => (dayIdx.get(d) ?? 99) - no));
  const slotCnt = new Map(staffNames.map((n) => [n, [0, 0]])); // 직원별 1차·2차 횟수
  const weekdayCnt = new Map(staffNames.map((n) => [n, [0, 0, 0, 0, 0, 0, 0]])); // 직원별 요일별 횟수
  const storeNames = storeOf(roster).map((r) => r.name);
  const rand = seededRandom((data.seed ?? 0) ^ hashString(key));

  const leaveByDate = new Map<string, Set<string>>();
  for (const l of data.leaves) {
    if (!leaveByDate.has(l.date)) leaveByDate.set(l.date, new Set());
    leaveByDate.get(l.date)!.add(l.name);
  }

  const days: LunchDay[] = [];
  let dayNo = 0;
  for (const { date, weekday } of weekdaysOf(key)) {
    dayNo++;
    if (isHolidayDate(date, data.holidays)) {
      days.push({ date, weekday, holiday: true, full: false, store: [], support: [], base: [], leaves: [], overridden: false, warnings: [] });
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
        // 명단 변경 전에 고정된 칸은 그대로 유지한다(연차·배제·삭제 등으로 못 쓰게 된 칸만 새로 채운다)
        const fz = data.frozen?.[date]?.[i];
        const keep = !!fz && allStaff.has(fz) && !onLeave.has(fz) && !worked.has(fz) && !isExcluded(allStaff.get(fz), date);
        // 후보: 연차·배제 기간·배정 합류 전·오늘 이미 배정된 사람을 뺀 직원
        const rows = keep ? [] : staffNames
          .filter((n) => !onLeave.has(n) && !worked.has(n) && !isExcluded(memberOf.get(n), date) && date > fromOf.get(n)!)
          .map((n) => ({
            n,
            ratio: counts[n] / weightOf.get(n)! + offsetOf(n), // 전월 누적 편차 반영
            total: (counts[n] + upcoming(n, date)) / weightOf.get(n)! + offsetOf(n), // 이 달 전체(예정 포함) 횟수
            near: Math.min(lastDayNo.has(n) ? dayNo - lastDayNo.get(n)! : 99, nextGap(n, date, dayNo)), // 앞뒤 가장 가까운 근무까지의 평일 수
            gap: lastDayNo.has(n) ? dayNo - lastDayNo.get(n)! : 99, // 마지막 근무 이후 지난 평일 수
            sameDay: weekdayCnt.get(n)![weekday], // 이 달 같은 요일 근무 횟수
            tilt: slotCnt.get(n)![i % 2] - slotCnt.get(n)![1 - (i % 2)], // 이 차수를 더 많이 맡았을수록 +
            r: rand(),
          }));
        let name: string | null = keep ? fz! : null;
        // 연차·인원 변경 등으로 생긴 공백(고정된 배정이 있는 날의 빈 칸)은 이 달 전체 근무 횟수가 가장 적은 사람을 우선한다
        const gapFill = !keep && !!data.frozen?.[date];
        if (gapFill && rows.length > 0) {
          const taken = new Set(data.frozen![date]);
          const pickRows = rows.filter((r) => !taken.has(r.n));
          const all = pickRows.length > 0 ? pickRows : rows;
          // 횟수가 최우선: 월 상한(MAX_MONTHLY)에 닿지 않은 사람 중 이 달 총 횟수가 가장 적은 사람. 간격·요일·1/2차는 횟수가 같을 때만 따진다.
          const under = all.filter((r) => counts[r.n] + upcoming(r.n, date) < MAX_MONTHLY);
          name = (under.length > 0 ? under : all)
            .sort((a, b) => a.total - b.total || b.near - a.near || a.sameDay - b.sameDay || a.tilt - b.tilt || a.r - b.r)[0].n;
        } else if (rows.length > 0) {
          const capped = rows.filter((r) => counts[r.n] < MAX_MONTHLY); // 월 상한에 닿지 않은 사람만(없으면 전체)
          if (capped.length > 0 && capped.length < rows.length) rows.splice(0, rows.length, ...capped);
          const min = Math.min(...rows.map((r) => r.ratio));
          // 횟수 균형(최소 대비 1회 이내)을 지키면서 간격이 충분한 사람 → 부족하면 허용 폭을 넓힌다
          let chosen: (typeof rows)[number] | undefined;
          for (const w of [1, 2, 3]) {
            const ok = rows.filter((r) => r.ratio < min + w && r.gap >= MIN_GAP_DAYS);
            if (ok.length > 0) { chosen = ok.sort((a, b) => a.sameDay - b.sameDay || a.tilt - b.tilt || a.ratio - b.ratio || a.r - b.r)[0]; break; }
          }
          // 간격을 지킬 수 없으면 가장 오래 쉰 사람
          chosen ??= rows.filter((r) => r.ratio < min + 1).sort((a, b) => b.gap - a.gap || a.sameDay - b.sameDay || a.tilt - b.tilt || a.ratio - b.ratio || a.r - b.r)[0];
          name = chosen.n;
        }
        day.support.push(name);
        if (name) {
          worked.add(name); counts[name] = (counts[name] ?? 0) + 1;
          lastDayNo.set(name, dayNo);
          const sc = slotCnt.get(name); if (sc) sc[i % 2]++;
          const wc = weekdayCnt.get(name); if (wc) wc[weekday]++;
        }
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
