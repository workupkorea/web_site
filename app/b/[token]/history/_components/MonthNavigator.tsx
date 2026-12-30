"use client";
import { useRouter, usePathname } from "next/navigation";

export default function MonthNavigator({
  year,
  month,
  maxYear,
  maxMonth,
}: {
  year: number;
  month: number;
  maxYear: number;
  maxMonth: number;
}) {
  const router = useRouter();
  const pathname = usePathname();

  const go = (y: number, m: number) => {
    router.push(`${pathname}?year=${y}&month=${m}`);
  };

  const prevMonth = month === 1 ? { y: year - 1, m: 12 } : { y: year, m: month - 1 };
  const nextMonth = month === 12 ? { y: year + 1, m: 1 } : { y: year, m: month + 1 };
  const isMax = year === maxYear && month === maxMonth;

  return (
    <div className="flex items-center justify-between">
      <button
        type="button"
        onClick={() => go(prevMonth.y, prevMonth.m)}
        aria-label="이전 달"
        className="w-11 h-11 flex items-center justify-center text-[#7A736C] rounded-full hover:bg-[#FFF0EC] text-2xl leading-none"
      >
        ‹
      </button>
      <span className="text-[15px] font-[700] text-[#2D2A26]">
        {year}년 {month}월
      </span>
      <button
        type="button"
        onClick={() => go(nextMonth.y, nextMonth.m)}
        aria-label="다음 달"
        disabled={isMax}
        className="w-11 h-11 flex items-center justify-center text-[#7A736C] rounded-full hover:bg-[#FFF0EC] disabled:opacity-30 disabled:hover:bg-transparent text-2xl leading-none"
      >
        ›
      </button>
    </div>
  );
}
