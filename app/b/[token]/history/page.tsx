import { notFound } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { getStorePassHistoryByToken } from "@/lib/notices";
import PassPageShell from "../_components/PassPageShell";
import MonthNavigator from "./_components/MonthNavigator";

type Props = {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ year?: string; month?: string }>;
};

export const revalidate = 0;

function kstNow() {
  const d = new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Seoul" }));
  return { year: d.getFullYear(), month: d.getMonth() + 1 };
}

export default async function PassHistoryPage({ params, searchParams }: Props) {
  const { token } = await params;
  const sp = await searchParams;
  const { year: todayYear, month: todayMonth } = kstNow();

  const year = sp.year ? Number(sp.year) : todayYear;
  const month = sp.month ? Number(sp.month) : todayMonth;

  const result = await getStorePassHistoryByToken(token, year, month);
  if (!result) notFound();

  const { storeName, items } = result;

  // 날짜별로 그룹핑
  const grouped = new Map<string, typeof items>();
  for (const item of items) {
    if (!grouped.has(item.noticeDate)) grouped.set(item.noticeDate, []);
    grouped.get(item.noticeDate)!.push(item);
  }
  const sortedDates = [...grouped.keys()].sort((a, b) => b.localeCompare(a));
  // 미응답은 자동 출고이므로 출고 건수에 포함한다
  const passCount = items.filter((item) => item.passStatus === "패스").length;
  const outboundCount = items.length - passCount;

  return (
    <PassPageShell>
      <div className="w-full max-w-sm">
        {/* 헤더 — 출고패스 화면과 같은 흰 띠 */}
        <header className="-mx-2 flex items-center gap-2 pt-1 pb-2">
          <Link
            href={`/b/${token}`}
            aria-label="출고패스로 돌아가기"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#F2ECE4] bg-white shadow-[0_8px_24px_-6px_rgba(45,42,38,0.06),0_2px_8px_-2px_rgba(45,42,38,0.03)] text-2xl leading-none text-[#2D2A26]"
          >
            ‹
          </Link>
          <div className="min-w-0">
            <h1 className="truncate text-[18px] font-[700] leading-snug text-[#2D2A26]">패스현황</h1>
            <p className="line-clamp-2 break-keep text-[13px] text-[#7A736C]">{storeName.replace(/^워크업\s*/, "")}</p>
          </div>
        </header>

        {/* 월 이동 + 건수: 스크롤해도 위에 남는다 */}
        <div className="sticky top-0 z-30 -mx-5 mb-2 bg-[#FFFDF9]/90 px-5 py-2.5 backdrop-blur-sm">
          <div className="rounded-[24px] border border-[#F2ECE4] bg-white shadow-[0_8px_24px_-6px_rgba(45,42,38,0.06),0_2px_8px_-2px_rgba(45,42,38,0.03)] px-2 pb-3">
          <MonthNavigator
            year={year}
            month={month}
            maxYear={todayYear}
            maxMonth={todayMonth}
          />
          <p className="flex items-center justify-center gap-2 text-[12px] tabular-nums">
            <span className="rounded-full bg-[#EBF7F1] px-2.5 py-0.5 font-[600] text-[#4CA982]">출고 <b>{outboundCount}</b></span>
            <span className="rounded-full bg-[#FFF0EC] px-2.5 py-0.5 font-[600] text-[#FF6B4A]">패스 <b>{passCount}</b></span>
          </p>
          </div>
        </div>

        {/* 리스트 */}
        {sortedDates.length === 0 ? (
          <div className="rounded-[24px] border border-[#F2ECE4] bg-white shadow-[0_8px_24px_-6px_rgba(45,42,38,0.06),0_2px_8px_-2px_rgba(45,42,38,0.03)] px-4 py-14 text-center text-[13px] text-[#7A736C]">
            {year}년 {month}월 패스 기록이 없습니다.
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            {sortedDates.map((date) => {
              const dayItems = grouped.get(date)!;
              const [y, m, d] = date.split("-").map(Number);
              const weekday = "일월화수목금토"[new Date(y, m - 1, d).getDay()];
              return (
                <section key={date} className="overflow-hidden rounded-[24px] border border-[#F2ECE4] bg-white shadow-[0_8px_24px_-6px_rgba(45,42,38,0.06),0_2px_8px_-2px_rgba(45,42,38,0.03)]">
                  {/* 날짜 헤더 */}
                  <div className="flex items-center justify-between border-b border-[#F2ECE4] px-4 py-3">
                    <h2 className="text-[15px] font-[700] text-[#2D2A26]">{m}월 {d}일 ({weekday})</h2>
                    <span className="text-[12px] text-[#7A736C]">{dayItems.length}건</span>
                  </div>
                  {/* 아이템 목록 */}
                  <ul className="divide-y divide-[#F2ECE4]">
                    {dayItems.map((item) => (
                      <li key={item.noticeId} className="flex items-center gap-3 p-3">
                        {item.productImage ? (
                          <Image
                            src={item.productImage}
                            alt=""
                            width={64}
                            height={64}
                            className="h-16 w-16 shrink-0 rounded-[16px] border border-[#F2ECE4] bg-white object-cover"
                          />
                        ) : (
                          <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-[16px] border border-[#F2ECE4] bg-gray-50 text-[11px] text-gray-400">사진 없음</div>
                        )}
                        <span className="line-clamp-2 min-w-0 flex-1 break-keep text-[14px] font-[700] leading-snug text-[#2D2A26]">
                          {item.productName}
                        </span>
                        <div className="flex shrink-0 flex-col items-end gap-1">
                          <span className={`rounded-full px-3 py-1.5 text-[12px] font-[700] leading-none ${
                            item.passStatus === "패스" ? "bg-[#FF6B4A] text-white" : "bg-[#EBF7F1] text-[#4CA982]"
                          }`}>
                            {item.passStatus ?? "출고"}
                          </span>
                          {!item.passStatus && <span className="text-[11px] text-[#7A736C]">미응답</span>}
                        </div>
                      </li>
                    ))}
                  </ul>
                </section>
              );
            })}
          </div>
        )}
      </div>
    </PassPageShell>
  );
}
