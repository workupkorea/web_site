"use client";
import { useState } from "react";

const WEEKDAYS = ["월", "화", "수", "목", "금", "토", "일"];

function toDateStr(y: number, m: number, d: number): string {
  return `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

export default function MiniCalendar({
  selectedDate,
  todayKst,
  onSelect,
  markedDates = {},
}: {
  selectedDate: string;
  todayKst: string;
  onSelect: (date: string) => void;
  markedDates?: Record<string, { outbound: number; pass: number }>;
}) {
  const [y0, m0, d0] = selectedDate.split("-").map(Number);
  // 평소에는 선택한 날이 있는 한 주만, "월 전체 보기"를 누르면 한 달
  const [expanded, setExpanded] = useState(false);
  const [viewMonth, setViewMonth] = useState(new Date(y0, m0 - 1, 1));

  const year = viewMonth.getFullYear();
  const month = viewMonth.getMonth();
  const startOffset = (new Date(year, month, 1).getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const [ty, tm] = todayKst.split("-").map(Number);
  const isCurrentViewMonth = year === ty && month === tm - 1;

  const cells: (string | null)[] = [];
  for (let i = 0; i < startOffset; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(toDateStr(year, month, d));

  const weekStart = new Date(y0, m0 - 1, d0);
  weekStart.setDate(weekStart.getDate() - ((weekStart.getDay() + 6) % 7));
  const weekCells = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(weekStart.getFullYear(), weekStart.getMonth(), weekStart.getDate() + i);
    return toDateStr(d.getFullYear(), d.getMonth(), d.getDate());
  });

  return (
    <div className="w-full">
      <div className="flex items-center justify-between gap-2">
        <span className="pl-1 text-[15px] font-[700] text-[#2D2A26]">{expanded ? `${year}년 ${month + 1}월` : `${y0}년 ${m0}월`}</span>
        <button
          type="button"
          onClick={() => {
            setViewMonth(new Date(y0, m0 - 1, 1));
            setExpanded((v) => !v);
          }}
          aria-expanded={expanded}
          className="min-h-[44px] rounded-full px-3 text-[12px] font-[600] text-[#7A736C]"
        >
          {expanded ? "주간 보기 ︿" : "월 전체 보기 ﹀"}
        </button>
      </div>
      {expanded && (
      <div className="flex items-center justify-between mb-1.5">
        <button
          type="button"
          onClick={() => setViewMonth(new Date(year, month - 1, 1))}
          className="w-11 h-9 flex items-center justify-center text-gray-500 hover:text-gray-700 rounded-md hover:bg-gray-100 text-xl"
        >
          ‹
        </button>
        <button
          type="button"
          onClick={() => setViewMonth(new Date(year, month + 1, 1))}
          disabled={isCurrentViewMonth}
          className="w-11 h-9 flex items-center justify-center text-gray-500 hover:text-gray-700 rounded-md hover:bg-gray-100 disabled:opacity-30 disabled:hover:bg-transparent text-xl"
        >
          ›
        </button>
      </div>
      )}
      <div className="grid grid-cols-7 gap-1 text-center">
        {expanded && WEEKDAYS.map((w) => (
          <div key={w} className={`pb-0.5 text-[11px] ${w === "일" ? "text-[#FF6B4A]" : "text-[#7A736C]"}`}>
            {w}
          </div>
        ))}
        {(expanded ? cells : weekCells).map((date, i) => {
          if (!date) return <div key={`empty-${i}`} className="h-12" />;
          const isFuture = date > todayKst;
          const isSelected = date === selectedDate;
          const isSunday = i % 7 === 6;
          const counts = markedDates[date];
          const outbound = counts?.outbound ?? 0;
          const pass = counts?.pass ?? 0;
          const total = outbound + pass;
          const tone = isSelected ? "text-white" : isSunday ? "text-[#FF6B4A]" : "text-[#2D2A26]";

          return (
            <button
              key={date}
              type="button"
              onClick={() => !isFuture && onSelect(date)}
              disabled={isFuture}
              aria-current={isSelected ? "date" : undefined}
              aria-label={`${Number(date.slice(5, 7))}월 ${Number(date.slice(-2))}일${total ? `, 출고 ${outbound} 패스 ${pass}` : ""}`}
              className={`flex min-h-[54px] flex-col items-center justify-center rounded-full py-1.5 ${isSelected ? "bg-[#FF6B4A] shadow-[0_6px_16px_-4px_rgba(255,107,74,0.35)]" : ""} ${isFuture ? "opacity-40" : ""}`}
            >
              {!expanded && <span className={`text-[11px] ${isSelected ? "text-white/90" : isSunday ? "text-[#FF6B4A]" : "text-[#7A736C]"}`}>{WEEKDAYS[i]}</span>}
              <span className={`mt-0.5 text-[13px] ${isSelected ? "font-bold" : ""} ${tone}`}>{Number(date.slice(-2))}</span>
              {expanded && total > 0 ? (
                // 펼친 달력: 범례대로 출고·패스 건수를 따로 표시
                <span className="mt-0.5 flex items-center gap-0.5">
                  {outbound > 0 && <span className={`flex h-[18px] min-w-[18px] items-center justify-center rounded-full ${isSelected ? "bg-white" : "bg-[#FFF0EC]"} px-1 text-[11px] font-[700] leading-none text-[#FF6B4A]`}>{outbound}</span>}
                  {pass > 0 && <span className="flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#F2ECE4] px-1 text-[11px] font-[700] leading-none text-[#2D2A26]">{pass}</span>}
                </span>
              ) : isSelected && total > 0 ? (
                <span className="mt-0.5 text-[10px] font-[700] leading-none text-white">{total}</span>
              ) : (
                <span className={`mt-1 h-1.5 w-1.5 rounded-full ${outbound > 0 ? "bg-[#FF6B4A]" : pass > 0 ? "bg-[#7A736C]/40" : "bg-transparent"}`} />
              )}
            </button>
          );
        })}
      </div>

      {expanded && (
        <div className="mt-2 flex items-center justify-center gap-4 border-t border-[#F2ECE4] pt-2.5">
          <span className="flex items-center gap-1.5 text-[11px] text-[#7A736C]"><span className="h-3 w-3 rounded-full bg-[#FF6B4A]" />출고</span>
          <span className="flex items-center gap-1.5 text-[11px] text-[#7A736C]"><span className="h-3 w-3 rounded-full bg-[#7A736C]" />패스</span>
        </div>
      )}

      {selectedDate !== todayKst && (
        <button
          type="button"
          onClick={() => onSelect(todayKst)}
          className="mt-2 min-h-[36px] w-full border-t border-[#F2ECE4] pt-2 text-[12px] font-[600] text-[#FF6B4A]"
        >
          오늘로 돌아가기
        </button>
      )}
    </div>
  );
}
