"use server";

import { revalidatePath } from "next/cache";
import { getAdminMember } from "@/lib/admin-auth";
import { freezeMonths, getLunchMonth, getLunchRoster, liveCarry, isValidShareToken, mutateLunchMonth, saveLunchRoster } from "@/lib/lunch-duty-server";
import {
  JUNIOR_WEIGHT, MAX_SUPPORT_SLOTS, autoSupportCount, computeMonth, snapshotOf, pendingNewMembers, isDateKey, isExcluded, isMonthKey, staffOf, storeOf, type LunchMember, type LunchRole,
} from "@/lib/lunch-duty";

export type DutyResult = { ok: true; message?: string } | { ok: false; error: string };
export type CellRef = { date: string; idx: number };

const denied: DutyResult = { ok: false, error: "관리자 로그인이 필요합니다." };
const bad: DutyResult = { ok: false, error: "요청 값을 확인해 주세요." };

async function run(
  month: string,
  change: Parameters<typeof mutateLunchMonth>[2],
  logText: string,
  message: string,
  token?: string, // 단독(외부) 페이지 공유 링크 토큰 — 관리자 로그인 대신 허용
  freeze = false, // true: 변경 직전 배정을 고정해 두고, 변경으로 생긴 공백 칸만 근무 횟수가 적은 사람으로 채운다
): Promise<DutyResult> {
  const admin = await getAdminMember();
  if (!admin && !(await isValidShareToken(token))) return denied;
  if (!isMonthKey(month)) return bad;
  const roster = freeze ? await getLunchRoster() : [];
  const guarded: typeof change = freeze ? (d) => { d.frozen = snapshotOf(computeMonth(month, roster, d)); return change(d); } : change;
  const res = await mutateLunchMonth(month, admin ? admin.name : "외부 링크", guarded, logText);
  if (!res.ok) return res;
  revalidatePath("/admin/lunch-duty");
  revalidatePath("/lunch-duty");
  return { ok: true, message };
}

const inMonth = (month: string, date: string) => isDateKey(date) && date.startsWith(`${month}-`);
const isWeekday = (date: string) => {
  const w = new Date(`${date}T00:00:00Z`).getUTCDay();
  return w !== 0 && w !== 6;
};

/** 매장 매니저 연차·타매장 지원 등 부재 등록 — 선택한 매니저를 한 번에 등록한다(사무실 직원이 그만큼 더 투입된다). */
export async function addLeaves(month: string, date: string, names: string[], reason: string, token?: string): Promise<DutyResult> {
  if (!inMonth(month, date) || !isWeekday(date)) return { ok: false, error: "평일 날짜를 선택해 주세요." };
  if (!Array.isArray(names) || names.length === 0 || names.length > 30) return { ok: false, error: "매니저를 한 명 이상 선택해 주세요." };
  const roster = await getLunchRoster();
  const managers = new Set(storeOf(roster).map((m) => m.name));
  if (names.some((n) => !managers.has(n))) return { ok: false, error: "부재 등록은 매장 매니저만 할 수 있습니다." };
  const note = reason.trim().slice(0, 30);
  let added = 0;
  const res = await run(month, (d) => {
    for (const name of new Set(names)) {
      if (d.leaves.some((l) => l.date === date && l.name === name)) continue;
      d.leaves.push({ id: crypto.randomUUID(), date, name, reason: note || undefined });
      added++;
    }
    if (added === 0) return "이미 모두 등록되어 있습니다.";
    delete d.overrides[date]; // 인원이 바뀌므로 고정(교환)된 칸은 자동 배정으로 되돌린다
    return null;
  }, `${note || "연차"} 등록: ${names.join(", ")} ${date}`, "", token, true);
  if (!res.ok) return res;
  return { ok: true, message: `${names.join(", ")}님 ${date} ${note || "연차"} ${added}건을 등록했습니다. 사무실 직원이 자동으로 더 투입됩니다.` };
}

export async function removeLeave(month: string, id: string, token?: string): Promise<DutyResult> {
  if (typeof id !== "string" || id.length > 60) return bad;
  return run(month, (d) => {
    const found = d.leaves.find((l) => l.id === id);
    if (!found) return "이미 취소된 연차입니다.";
    d.leaves = d.leaves.filter((l) => l.id !== id);
    delete d.overrides[found.date];
    return null;
  }, "연차 취소", "연차를 취소했습니다.", token, true);
}

/** 인원 부족 시 매니저 추가 투입 — 근무 요일이 아닌 매니저를 그 날만 매장에 등록한다(사무실 지원이 그만큼 줄어든다). */
export async function addExtras(month: string, date: string, names: string[], token?: string): Promise<DutyResult> {
  if (!inMonth(month, date) || !isWeekday(date)) return { ok: false, error: "평일 날짜를 선택해 주세요." };
  if (!Array.isArray(names) || names.length === 0 || names.length > 30) return { ok: false, error: "매니저를 한 명 이상 선택해 주세요." };
  const managers = new Set(storeOf(await getLunchRoster()).map((m) => m.name));
  if (names.some((n) => !managers.has(n))) return { ok: false, error: "매장 매니저만 추가할 수 있습니다." };
  return run(month, (d) => {
    const onLeave = names.find((n) => d.leaves.some((l) => l.date === date && l.name === n));
    if (onLeave) return `${onLeave}님은 ${date} 부재 등록이 있습니다. 먼저 취소해 주세요.`;
    d.extras = d.extras ?? {};
    d.extras[date] = [...new Set([...(d.extras[date] ?? []), ...names])];
    delete d.slots[date]; // 인원이 바뀌므로 직접 지정한 지원 인원과 교환 칸은 자동 배정으로 되돌린다
    delete d.overrides[date];
    return null;
  }, `인원 추가: ${names.join(", ")} ${date}`, `${names.join(", ")}님을 ${date} 추가 근무로 등록했습니다.`, token, true);
}

export async function removeExtra(month: string, date: string, name: string, token?: string): Promise<DutyResult> {
  if (!inMonth(month, date) || typeof name !== "string" || name.length > 20) return bad;
  return run(month, (d) => {
    const list = d.extras?.[date] ?? [];
    if (!list.includes(name)) return "이미 취소된 추가 근무입니다.";
    d.extras![date] = list.filter((n) => n !== name);
    if (d.extras![date].length === 0) delete d.extras![date];
    delete d.slots[date];
    delete d.overrides[date];
    return null;
  }, `인원 추가 취소: ${name} ${date}`, `${name}님의 추가 근무를 취소했습니다.`, token, true);
}

/** 날짜별 사무실 지원 인원(0=매장 4명 확정일). 자동값(매장 매니저 출근 수 기준)과 같으면 설정을 지운다. */
export async function setSlots(month: string, date: string, count: number, token?: string): Promise<DutyResult> {
  if (!inMonth(month, date) || !isWeekday(date) || !Number.isInteger(count) || count < 0 || count > MAX_SUPPORT_SLOTS) return bad;
  const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
  const roster = await getLunchRoster();
  const { data: saved } = await getLunchMonth(month);
  const lowest = autoSupportCount(roster, weekday, new Set(saved.leaves.filter((l) => l.date === date).map((l) => l.name)), saved.extras?.[date]);
  if (count > 0 && count < lowest) return { ok: false, error: `${date}은 매장 4명을 맞추려면 사무실 지원이 최소 ${lowest}명 필요합니다.` };
  return run(month, (d) => {
    const onLeave = new Set(d.leaves.filter((l) => l.date === date).map((l) => l.name));
    if (count === autoSupportCount(roster, weekday, onLeave, d.extras?.[date])) delete d.slots[date]; else d.slots[date] = count;
    delete d.overrides[date];
    return null;
  }, `지원 인원 변경: ${date} → ${count}명`, count === 0 ? `${date}을 '매장 4명' 확정일로 지정했습니다.` : `${date} 사무실 지원을 ${count}명으로 변경했습니다.`, token, true);
}

/** 두 칸의 사무실 직원을 서로 교환한다. 교환한 날짜는 고정되며 다른 날짜 순번은 그대로다. */
export async function swapCells(month: string, a: CellRef, b: CellRef, token?: string): Promise<DutyResult> {
  if (!inMonth(month, a.date) || !inMonth(month, b.date)) return bad;
  if (a.date === b.date && a.idx === b.idx) return { ok: false, error: "서로 다른 두 칸을 선택해 주세요." };
  const { result } = await getLunchMonth(month);
  const da = result.days.find((d) => d.date === a.date);
  const db = result.days.find((d) => d.date === b.date);
  if (!da || !db || da.full || db.full) return { ok: false, error: "매장 4명 확정일은 교환할 수 없습니다." };
  const va = da.support[a.idx];
  const vb = db.support[b.idx];
  if (va === undefined || vb === undefined) return bad;

  const next = new Map<string, (string | null)[]>([[da.date, [...da.support]], [db.date, [...db.support]]]);
  next.get(a.date)![a.idx] = vb;
  next.get(b.date)![b.idx] = va;

  const roster = await getLunchRoster();
  const staffByName = new Map(staffOf(roster).map((m) => [m.name, m]));
  // 연차자를 연차일 칸으로 보내거나, 같은 날 중복 배정하는 교환은 막는다
  for (const [date, names] of next) {
    const day = date === da.date ? da : db;
    const hit = names.find((n) => n && day.leaves.includes(n));
    if (hit) return { ok: false, error: `${hit}님은 ${date} 연차라 배정할 수 없습니다.` };
    const out = names.find((n) => n && isExcluded(staffByName.get(n), date));
    if (out) return { ok: false, error: `${out}님은 ${date} 배제 기간이라 배정할 수 없습니다.` };
    const filled = names.filter(Boolean);
    if (new Set(filled).size !== filled.length) return { ok: false, error: "같은 날 같은 사람이 두 번 배정됩니다." };
  }

  return run(month, (d) => {
    for (const [date, s] of next) d.overrides[date] = { s };
    return null;
  }, `교환: ${a.date} ${va ?? "-"} ↔ ${b.date} ${vb ?? "-"}`, `${va ?? "빈칸"}님과 ${vb ?? "빈칸"}님의 근무를 교환했습니다.`, token);
}

/** 한 칸을 다른 사무실 직원으로 대체한다(교환과 달리 상대 칸은 바뀌지 않는다). */
export async function replaceCell(month: string, cell: CellRef, name: string, token?: string): Promise<DutyResult> {
  if (!inMonth(month, cell.date)) return bad;
  const roster = await getLunchRoster();
  if (!staffOf(roster).some((m) => m.name === name)) return { ok: false, error: "명단에 없는 직원입니다." };
  const { result } = await getLunchMonth(month);
  const day = result.days.find((d) => d.date === cell.date);
  if (!day || day.full || day.support[cell.idx] === undefined) return { ok: false, error: "대체할 수 없는 칸입니다." };
  if (day.leaves.includes(name)) return { ok: false, error: `${name}님은 ${cell.date} 연차라 배정할 수 없습니다.` };
  if (isExcluded(staffOf(roster).find((m) => m.name === name), cell.date)) return { ok: false, error: `${name}님은 ${cell.date} 배제 기간이라 배정할 수 없습니다.` };
  if (day.support.some((n, i) => n === name && i !== cell.idx)) return { ok: false, error: "같은 날 이미 배정된 사람입니다." };
  const before = day.support[cell.idx];
  const next = [...day.support];
  next[cell.idx] = name;
  return run(month, (d) => { d.overrides[cell.date] = { s: next }; return null; },
    `대체: ${cell.date} ${before ?? "-"} → ${name}`, `${cell.date} ${before ?? "빈칸"}님을 ${name}님으로 대체했습니다.`, token);
}

/** 휴일 지정/해제 — 기본 공휴일표와 다르게 직접 지정한다(null = 지정 삭제, 기본값으로 복귀). */
export async function setHoliday(month: string, date: string, holiday: boolean | null): Promise<DutyResult> {
  if (!inMonth(month, date) || !isWeekday(date)) return bad;
  return run(month, (d) => {
    d.holidays = d.holidays ?? {};
    if (holiday === null) delete d.holidays[date]; else d.holidays[date] = holiday;
    delete d.overrides[date];
    return null;
  }, `${holiday === false ? "근무일 지정" : holiday ? "휴일 지정" : "휴일 지정 삭제"}: ${date}`, holiday ? `${date}을(를) 휴일로 지정했습니다.` : `${date}을(를) 근무일로 되돌렸습니다.`, undefined, true);
}

export async function clearOverride(month: string, date: string, token?: string): Promise<DutyResult> {
  if (!inMonth(month, date)) return bad;
  return run(month, (d) => { delete d.overrides[date]; return null; }, `교환 해제: ${date}`, "교환을 해제하고 자동 배정으로 되돌렸습니다.", token);
}

/** 배정 초기화 — 교환·대체, 지원 인원 직접 지정, 랜덤 시드를 모두 지우고 기본 자동 배정으로 되돌린다(연차 기록은 유지). */
export async function resetAssignments(month: string): Promise<DutyResult> {
  const roster = await getLunchRoster();
  const carry = await liveCarry(month, roster); // 전월 근무 횟수를 이어받아 새로 배정
  return run(month, (d) => {
    d.overrides = {};
    d.slots = {};
    delete d.seed;
    delete d.frozen;
    d.carry = carry;
    d.assignedAt = new Date().toISOString();
    delete d.included;
    d.initial = { at: d.assignedAt, days: snapshotOf(computeMonth(month, roster, d)) };
    return null;
  }, "배정 초기화", "교환·대체와 직접 지정한 인원을 지우고 기본 배정으로 되돌렸습니다. 연차 기록은 그대로입니다.");
}

/** 현재 배정을 '초기 배정'으로 기록한다(초기 배정 기록이 없는 달에서 기준을 잡을 때). */
export async function recordInitial(month: string): Promise<DutyResult> {
  const admin = await getAdminMember();
  if (!admin) return denied;
  const roster = await getLunchRoster();
  return run(month, (d) => {
    d.initial = { at: new Date().toISOString(), days: snapshotOf(computeMonth(month, roster, d)) };
    return null;
  }, "초기 배정 기록", "현재 배정을 초기 배정으로 기록했습니다. 이후 변경 사항이 비교됩니다.");
}

/** 랜덤 배정 — 새 시드로 이 달 사무실 직원 배치를 다시 만든다(교환 기록은 초기화). */
export async function reshuffle(month: string): Promise<DutyResult> {
  const roster = await getLunchRoster();
  const carry = await liveCarry(month, roster); // 전월 근무 횟수를 이어받아 새로 배정
  return run(month, (d) => {
    d.seed = Math.floor(Math.random() * 2_000_000_000) + 1;
    delete d.frozen;
    d.carry = carry;
    d.assignedAt = new Date().toISOString();
    delete d.included;
    d.overrides = {};
    d.initial = { at: d.assignedAt, days: snapshotOf(computeMonth(month, roster, d)) };
    return null;
  }, "랜덤 배정", "인원별 근무 횟수가 비슷하도록 새로 배정했습니다.");
}

/** 새 인원 배정 — 기존 배정은 두고, 오늘 이후 칸 중 일부를 새 직원에게 넘겨 근무 횟수를 맞춘다. */
export async function assignNewMembers(month: string): Promise<DutyResult> {
  const admin = await getAdminMember();
  if (!admin) return denied;
  if (!isMonthKey(month)) return bad;
  const { data, result, roster } = await getLunchMonth(month);
  const today = new Date(Date.now() + 9 * 3_600_000).toISOString().slice(0, 10);
  const names = pendingNewMembers(roster, data, today); // 배제 기간이 남아 있는 직원은 제외
  if (names.length === 0) return { ok: false, error: "새 인원 배정 대상이 없습니다. (배제 기간이 설정된 직원은 제외됩니다)" };
  const staff = staffOf(roster);
  const weight = (n: string) => (staff.find((m) => m.name === n)?.junior ? JUNIOR_WEIGHT : 1);
  const absent = (n: string, date: string) => isExcluded(staff.find((m) => m.name === n), date);
  const supports = new Map(result.days.filter((d) => !d.holiday && !d.full).map((d) => [d.date, [...d.support]]));
  const counts = { ...result.counts };
  const changedDates = new Set<string>();
  const given: string[] = [];

  for (const name of names) {
    counts[name] ??= 0;
    let moved = 0;
    for (;;) {
      const best = { ratio: -1, date: "", idx: -1 };
      for (const day of result.days) {
        const s = supports.get(day.date);
        if (!s || day.date < today || s.includes(name) || day.leaves.includes(name) || absent(name, day.date)) continue;
        s.forEach((holder, idx) => {
          if (!holder) return;
          const ratio = counts[holder] / weight(holder);
          if (ratio > best.ratio) { best.ratio = ratio; best.date = day.date; best.idx = idx; }
        });
      }
      // 가장 많이 근무한 사람과 새 직원의 차이가 1회 미만이 되면 멈춘다
      if (best.idx < 0 || best.ratio - counts[name] / weight(name) < 1) break;
      const s = supports.get(best.date)!;
      counts[s[best.idx]!]--;
      s[best.idx] = name;
      counts[name]++;
      changedDates.add(best.date);
      moved++;
    }
    if (moved > 0) given.push(name);
  }
  if (changedDates.size === 0) return { ok: false, error: "넘겨줄 수 있는 남은 날짜가 없습니다. (오늘 이후 칸만 바뀝니다)" };
  const res = await run(month, (d) => {
    for (const date of changedDates) d.overrides[date] = { s: supports.get(date)! };
    d.included = [...new Set([...(d.included ?? []), ...names])];
    return null;
  }, `새 인원 배정: ${names.join(", ")} (${changedDates.size}일 변경)`, "");
  if (!res.ok) return res;
  return { ok: true, message: `${names.join(", ")}님을 배정했습니다. ${changedDates.size}일이 바뀌었고 나머지는 그대로입니다.` };
}

// ── 명단 관리 (이름은 연차·교환 기록의 키이므로 수정 불가 — 바꾸려면 삭제 후 다시 추가) ──
async function mutateRoster(change: (list: LunchMember[]) => string | null, message: string): Promise<DutyResult> {
  const admin = await getAdminMember();
  if (!admin) return denied;
  const list = await getLunchRoster();
  await freezeMonths(list); // 명단 변경 전 배정을 고정해 기존 스케줄이 바뀌지 않게 한다
  const err = change(list);
  if (err) return { ok: false, error: err };
  if (!(await saveLunchRoster(list))) return { ok: false, error: "저장하지 못했습니다. 잠시 후 다시 시도해 주세요." };
  revalidatePath("/admin/lunch-duty");
  revalidatePath("/admin/lunch-duty/roster");
  revalidatePath("/lunch-duty");
  return { ok: true, message };
}

/** 근무 요일 정리: 평일 5일 전부이거나 비어 있으면 undefined(=매일). */
const cleanDays = (v: number[]): number[] | undefined => {
  const days = [...new Set(v.filter((d) => Number.isInteger(d) && d >= 1 && d <= 5))].sort();
  return days.length === 0 || days.length === 5 ? undefined : days;
};
const cleanTitle = (v: string) => v.trim().slice(0, 10);
const isRole = (v: string): v is LunchRole => v === "staff" || v === "store";
const MIN_STAFF = 4; // 연차자를 건너뛰고도 1차·2차를 서로 다른 사람으로 채울 수 있어야 한다

export async function addMember(name: string, title: string, role: string, junior = false, workdays: number[] = []): Promise<DutyResult> {
  const n = name.trim();
  if (!n || n.length > 20 || /\s/.test(n) || !isRole(role)) return { ok: false, error: "이름(공백 없이 20자 이내)과 구분을 확인해 주세요." };
  return mutateRoster((list) => {
    if (list.some((m) => m.name === n)) return "이미 등록된 이름입니다.";
    if (list.length >= 60) return "최대 60명까지 등록할 수 있습니다.";
    const t = cleanTitle(title);
    list.push({ name: n, ...(t ? { title: t } : {}), role, ...(junior && role === "staff" ? { junior: true } : {}), ...(role === "store" && cleanDays(workdays) ? { workdays: cleanDays(workdays)! } : {}), ...(role === "staff" ? { joinedAt: new Date().toISOString() } : {}) });
    return null;
  }, role === "staff" ? `${n}님을 추가했습니다. 스케쥴 화면에서 '랜덤 배정'을 누르면 배정에 포함됩니다(기존 배정은 그대로).` : `${n}님을 추가했습니다.`);
}

export async function updateMember(name: string, title: string, role: string, junior = false, workdays: number[] = []): Promise<DutyResult> {
  if (!isRole(role)) return bad;
  return mutateRoster((list) => {
    const m = list.find((x) => x.name === name);
    if (!m) return "명단에 없는 사람입니다.";
    if (role === "store" && m.role !== "store" && staffOf(list).length <= MIN_STAFF) return `사무실 직원은 최소 ${MIN_STAFF}명이 필요합니다.`;
    const t = cleanTitle(title);
    if (t) m.title = t; else delete m.title;
    if (role === "staff" && m.role === "store") m.joinedAt = new Date().toISOString(); // 사무실 직원으로 이동 — 배정 버튼 전까지 기존 배정 유지
    m.role = role;
    if (junior && role === "staff") m.junior = true; else delete m.junior;
    const days = role === "store" ? cleanDays(workdays) : undefined;
    if (days) m.workdays = days; else delete m.workdays;
    return null;
  }, `${name}님 정보를 수정했습니다.`);
}

export async function removeMember(name: string): Promise<DutyResult> {
  return mutateRoster((list) => {
    const i = list.findIndex((x) => x.name === name);
    if (i < 0) return "이미 삭제된 사람입니다.";
    if (list[i].role !== "store" && staffOf(list).length <= MIN_STAFF) return `사무실 직원은 최소 ${MIN_STAFF}명이 필요합니다.`;
    list.splice(i, 1);
    return null;
  }, `${name}님을 삭제했습니다. 이미 입력된 연차 기록은 남아 있습니다.`);
}

/** 같은 구분 안에서 한 칸 위/아래로 이동 — 순서가 곧 로테이션 순번이다. */
export async function moveMember(name: string, dir: "up" | "down"): Promise<DutyResult> {
  if (dir !== "up" && dir !== "down") return bad;
  return mutateRoster((list) => {
    const i = list.findIndex((x) => x.name === name);
    if (i < 0) return "명단에 없는 사람입니다.";
    const sameRole = (m: LunchMember) => (m.role === "store") === (list[i].role === "store");
    const step = dir === "up" ? -1 : 1;
    let j = i + step;
    while (j >= 0 && j < list.length && !sameRole(list[j])) j += step;
    if (j < 0 || j >= list.length) return "더 이동할 수 없습니다.";
    [list[i], list[j]] = [list[j], list[i]];
    return null;
  }, "순서를 변경했습니다.");
}

/** 사무실 직원 배제 기간 등록 — 이 기간에는 그 직원을 배정에서 빼고, 빠진 칸만 다른 직원으로 채운다. */
export async function addAbsence(name: string, from: string, to: string, reason: string): Promise<DutyResult> {
  if (!isDateKey(from) || !isDateKey(to) || from > to) return { ok: false, error: "기간을 확인해 주세요." };
  const note = reason.trim().slice(0, 30);
  return mutateRoster((list) => {
    const m = list.find((x) => x.name === name);
    if (!m || m.role === "store") return "사무실 직원을 선택해 주세요.";
    if ((m.absences?.length ?? 0) >= 30) return "배제 기간은 직원당 최대 30건까지 등록할 수 있습니다.";
    const others = staffOf(list).filter((x) => x.name !== name && !x.absences?.some((a) => a.from <= to && from <= a.to));
    if (others.length < MAX_SUPPORT_SLOTS) return "같은 기간에 배정 가능한 직원이 너무 적어집니다.";
    m.absences = [...(m.absences ?? []), { id: crypto.randomUUID(), from, to, ...(note ? { reason: note } : {}) }];
    return null;
  }, `${name}님 ${from} ~ ${to} 배제 기간을 등록했습니다. 그 칸만 다른 직원으로 채워집니다.`);
}

export async function removeAbsence(name: string, id: string): Promise<DutyResult> {
  if (typeof id !== "string" || id.length > 60) return bad;
  return mutateRoster((list) => {
    const m = list.find((x) => x.name === name);
    if (!m?.absences?.some((a) => a.id === id)) return "이미 해제된 기간입니다.";
    m.absences = m.absences.filter((a) => a.id !== id);
    if (m.absences.length === 0) delete m.absences;
    return null;
  }, `${name}님 배제 기간을 해제했습니다.`);
}

// ── 매장 매니저 일괄 등록/취소 (타매장 지원 등 반복 부재를 기간·요일 단위로 한 번에 처리) ──
const MAX_BULK_DAYS = 366;

/** from~to 사이에서 지정한 요일(1=월 … 5=금)에 해당하는 날짜를 월별로 묶는다. */
function bulkDates(from: string, to: string, weekdays: number[]): Map<string, string[]> | string {
  if (!isDateKey(from) || !isDateKey(to) || from > to) return "기간을 확인해 주세요.";
  const days = Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000) + 1;
  if (days > MAX_BULK_DAYS) return "기간은 최대 1년까지 지정할 수 있습니다.";
  const set = new Set(weekdays.filter((w) => Number.isInteger(w) && w >= 1 && w <= 5));
  if (set.size === 0) return "요일을 한 개 이상 선택해 주세요.";
  const byMonth = new Map<string, string[]>();
  for (let t = Date.parse(`${from}T00:00:00Z`), i = 0; i < days; i++, t += 86_400_000) {
    const d = new Date(t);
    if (!set.has(d.getUTCDay())) continue;
    const date = d.toISOString().slice(0, 10);
    const key = date.slice(0, 7);
    byMonth.set(key, [...(byMonth.get(key) ?? []), date]);
  }
  return byMonth;
}

export async function bulkLeave(
  mode: "add" | "remove", name: string, from: string, to: string, weekdays: number[], reason: string,
): Promise<DutyResult> {
  if (mode !== "add" && mode !== "remove") return bad;
  const roster = await getLunchRoster();
  if (!storeOf(roster).some((m) => m.name === name)) return { ok: false, error: "매장 매니저를 선택해 주세요." };
  const byMonth = bulkDates(from, to, weekdays);
  if (typeof byMonth === "string") return { ok: false, error: byMonth };
  if (byMonth.size === 0) return { ok: false, error: "선택한 기간·요일에 해당하는 날짜가 없습니다." };
  const note = reason.trim().slice(0, 30);

  let changed = 0;
  for (const [month, dates] of byMonth) {
    const res = await run(month, (d) => {
      for (const date of dates) {
        const exists = d.leaves.some((l) => l.date === date && l.name === name);
        if (mode === "add" && !exists) {
          d.leaves.push({ id: crypto.randomUUID(), date, name, reason: note || undefined });
          delete d.overrides[date];
          changed++;
        } else if (mode === "remove" && exists) {
          d.leaves = d.leaves.filter((l) => !(l.date === date && l.name === name));
          delete d.overrides[date];
          changed++;
        }
      }
      return null;
    }, `${mode === "add" ? "일괄 등록" : "일괄 취소"}: ${name} ${from}~${to}${note ? ` (${note})` : ""}`, "", undefined, true);
    if (!res.ok) return res;
  }
  if (changed === 0) return { ok: false, error: mode === "add" ? "이미 모두 등록되어 있습니다." : "취소할 기록이 없습니다." };
  return { ok: true, message: `${name}님 ${changed}일을 ${mode === "add" ? "일괄 등록" : "일괄 취소"}했습니다.` };
}
