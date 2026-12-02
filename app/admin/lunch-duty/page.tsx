import { getLunchMonth, getShareToken } from "@/lib/lunch-duty-server";
import { addMonths, isMonthKey, monthKey } from "@/lib/lunch-duty";
import LunchDutyBoard from "./LunchDutyBoard";

export const metadata = { title: "매장 근무 스케쥴" };
export const dynamic = "force-dynamic";

// 한국 시간 기준 오늘 날짜
const todayKey = () => new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);

// 한국 시간 기준 현재 월
const currentMonthKey = () => {
  const kst = new Date(Date.now() + 9 * 60 * 60 * 1000);
  return monthKey(kst.getUTCFullYear(), kst.getUTCMonth() + 1);
};

export default async function LunchDutyPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const { month: raw } = await searchParams;
  const month = raw && isMonthKey(raw) ? raw : currentMonthKey();
  const [{ data, result, roster }, token] = await Promise.all([getLunchMonth(month), getShareToken(true)]);

  return (
    <LunchDutyBoard
      key={month}
      today={todayKey()}
      token={token ?? undefined}
      month={month}
      prevMonth={addMonths(month, -1)}
      nextMonth={addMonths(month, 1)}
      roster={roster}
      days={result.days}
      leaves={data.leaves}
      counts={result.counts}
      log={data.log.slice(-15).reverse()}
    />
  );
}
