import { EXTERNAL_SLUG, getLunchMonth } from "@/lib/lunch-duty-server";
import { addMonths, isMonthKey, monthKey } from "@/lib/lunch-duty";
import LunchDutyBoard from "../../admin/lunch-duty/LunchDutyBoard";

export const metadata = { title: "매장 근무 스케쥴", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const todayKey = () => new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
const currentMonthKey = () => {
  const kst = new Date(Date.now() + 9 * 60 * 60 * 1000);
  return monthKey(kst.getUTCFullYear(), kst.getUTCMonth() + 1);
};

/** 단독 페이지 — 관리자 사이드바 없이 스케줄만 보여준다. /lunch-duty/pop 주소로 로그인 없이 접근. */
export default async function LunchDutyStandalonePage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const { month: raw } = await searchParams;
  const month = raw && isMonthKey(raw) ? raw : currentMonthKey();
  const { data, result, roster } = await getLunchMonth(month);

  return (
    <main className="admin-ui min-h-screen p-3 sm:p-6">
      <LunchDutyBoard
        key={month}
        basePath="/lunch-duty/pop"
        token={EXTERNAL_SLUG}
        today={todayKey()}
        month={month}
        prevMonth={addMonths(month, -1)}
        nextMonth={addMonths(month, 1)}
        roster={roster}
        days={result.days}
        extras={data.extras ?? {}}
        leaves={data.leaves}
        counts={result.counts}
        log={data.log.slice(-15).reverse()}
      />
    </main>
  );
}
