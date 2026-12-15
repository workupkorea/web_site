import { isSuperAdmin } from "@/lib/admin-auth";
import { getLunchMonth } from "@/lib/lunch-duty-server";
import { addMonths, isMonthKey, monthKey, pendingNewMembers } from "@/lib/lunch-duty";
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
  const { data, result, roster } = await getLunchMonth(month);
  const superAdmin = await isSuperAdmin();

  return (
    <LunchDutyBoard
      key={month}
      today={todayKey()}
      month={month}
      prevMonth={addMonths(month, -1)}
      nextMonth={addMonths(month, 1)}
      roster={roster}
      days={result.days}
      extras={data.extras ?? {}}
      leaves={data.leaves}
      counts={result.counts}
      newMembers={pendingNewMembers(roster, data, todayKey())}
      initial={data.initial}
      log={superAdmin ? data.log.slice(-15).reverse() : []} // 변경 이력은 S관리자만(비S관리자에게는 데이터도 내려보내지 않는다)
    />
  );
}
