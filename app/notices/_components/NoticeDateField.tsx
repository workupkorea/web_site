"use client";
import { useEffect } from "react";
import { todayKST } from "@/lib/store-changes";

// 공지 오픈일 선택 — 마감 시각이 지난 뒤에는 다음 날이 기본값(예약 등록).
// 미래 날짜 공지는 "대기"로 저장되고, 그날 자동 오픈 크론이 연다.
export default function NoticeDateField({ value, onChange }: { value: string; onChange: (date: string) => void }) {
  useEffect(() => {
    fetch("/api/admin/site-settings/notice_schedule")
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null)
      .then((data) => {
        const closeAt = Date.parse(`${todayKST()}T${data?.closeTime || "14:00"}:00+09:00`);
        onChange(todayKST(Date.now() > closeAt ? -1 : 0));
      });
    // 처음 열 때 한 번만 기본값을 정한다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    // 예약등록 · 날짜 · 자동 오픈 안내를 한 줄 박스로 묶는다
    <div className="flex w-full items-stretch overflow-hidden rounded-lg border border-gray-200 bg-white divide-x divide-gray-200 focus-within:border-blue-600">
      <label className="flex min-w-0 flex-1 items-stretch divide-x divide-gray-200 cursor-pointer">
        <span className="flex flex-shrink-0 items-center bg-gray-50 px-3 text-sm font-semibold text-gray-700 whitespace-nowrap">예약등록</span>
        <input
          type="date"
          value={value}
          min={todayKST()}
          onChange={(e) => onChange(e.target.value)}
          // 아이콘이 아닌 곳을 눌러도 달력이 열리게 한다
          onClick={(e) => { try { e.currentTarget.showPicker?.(); } catch {} }}
          className="min-h-[44px] min-w-0 flex-1 cursor-pointer border-0 bg-transparent px-3 text-sm font-medium text-gray-800 focus:outline-none [&::-webkit-calendar-picker-indicator]:ml-auto [&::-webkit-calendar-picker-indicator]:cursor-pointer [&::-webkit-calendar-picker-indicator]:opacity-60"
        />
      </label>
      {value > todayKST() && (
        <span className="flex flex-shrink-0 items-center bg-orange-50 px-3 text-[13px] font-semibold text-orange-600 whitespace-nowrap">자동 오픈</span>
      )}
    </div>
  );
}
