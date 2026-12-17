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
    <div className="flex w-full items-center border border-gray-200 rounded-lg bg-white focus-within:border-[#303236]">
      <label className="flex items-center gap-2 pl-3 text-[13px] font-semibold text-gray-600 whitespace-nowrap">
        예약등록
        <input
          type="date"
          value={value}
          min={todayKST()}
          onChange={(e) => onChange(e.target.value)}
          className="min-h-[40px] min-w-0 border-0 border-l border-gray-200 px-3 text-[13px] font-medium text-gray-800 bg-transparent focus:outline-none"
        />
      </label>
      {value > todayKST() && (
        <span className="ml-auto self-stretch flex items-center border-l border-gray-200 px-3 text-[13px] font-semibold text-orange-600 whitespace-nowrap">자동 오픈</span>
      )}
    </div>
  );
}
