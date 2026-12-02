import { notFound } from "next/navigation";
import { getLunchMonth, isValidShareToken } from "@/lib/lunch-duty-server";
import { addMonths, isMonthKey, monthKey } from "@/lib/lunch-duty";
import LunchDutyBoard from "../../admin/lunch-duty/LunchDutyBoard";

export const metadata = { title: "매장 근무 스케쥴", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const todayKey = () => new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
const currentMonthKey = () => {
  const kst = new Date(Date.now() + 9 * 60 * 60 * 1000);
  return monthKey(kst.getUTCFullYear(), kst.getUTCMonth() + 1);
};

/** 단독 페이지 — 관리자 사이드바 없이 스케줄만 보여준다. 공유 링크(토큰)를 아는 사람만 접근, 토큰이 다르면 404. */
export default async function LunchDutyStandalonePage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ month?: string }> }) {
  const { token } = await params;
  if (!(await isValidShareToken(token))) notFound();
  const { month: raw } = await searchParams;
  const month = raw && isMonthKey(raw) ? raw : currentMonthKey();
  const { data, result, roster } = await getLunchMonth(month);

  return (
    <main className="admin-ui min-h-screen p-3 sm:p-6">
      <LunchDutyBoard
        key={month}
        basePath={`/lunch-duty/${token}`}
        token={token}
        today={todayKey()}
        month={month}
        prevMonth={addMonths(month, -1)}
        nextMonth={addMonths(month, 1)}
        roster={roster}
        days={result.days}
        leaves={data.leaves}
        counts={result.counts}
        log={data.log.slice(-15).reverse()}
      />
    </main>
  );
}
