// 날짜·시각은 항상 한국시간(KST) 기준으로 계산·표시한다.
// 서버(Vercel)와 DB는 UTC라서 toISOString().slice()를 그대로 쓰면 9시간 어긋난다.

const KST_OFFSET_MS = 9 * 60 * 60 * 1000;
const DAY_MS = 86_400_000;
// 시간대 표시(Z, +09:00, +0000)가 있는 시각만 변환한다. 날짜만 있거나 표시가 없는 값은 이미 한국 날짜로 본다.
const HAS_ZONE = /T.*(Z|[+-]\d{2}(:?\d{2})?)$|^\d{4}-\d{2}-\d{2} .*[+-]\d{2}(:?\d{2})?$/i;

type DateInput = string | number | Date;

/** "YYYY-MM-DD HH:mm" (KST) */
export function kstDateTime(value: DateInput = Date.now()): string {
  if (typeof value === "string" && !HAS_ZONE.test(value)) return value.slice(0, 16).replace("T", " ");
  const ms = new Date(value).getTime();
  if (Number.isNaN(ms)) return String(value).slice(0, 16).replace("T", " ");
  return new Date(ms + KST_OFFSET_MS).toISOString().slice(0, 16).replace("T", " ");
}

/** "YYYY-MM-DD" (KST). 인자가 없으면 오늘. */
export function kstDate(value: DateInput = Date.now()): string {
  return kstDateTime(value).slice(0, 10);
}

/** "YYYY-MM-DD"에 일수를 더한다. */
export function addDays(day: string, count: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + count * DAY_MS).toISOString().slice(0, 10);
}

/** "YYYY-MM-DD"가 속한 달에서 offset개월 떨어진 달의 1일. */
export function monthStart(day: string, offset = 0): string {
  const [y, m] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + offset, 1)).toISOString().slice(0, 10);
}

/** DB 시각(timestamptz) 조회용: 해당 한국 날짜의 시작·끝. */
export const kstDayStart = (day: string) => `${day}T00:00:00+09:00`;
export const kstDayEnd = (day: string) => `${day}T23:59:59.999+09:00`;
