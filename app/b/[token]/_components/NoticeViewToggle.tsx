"use client";
import { useEffect, useState, type ReactNode } from "react";
import NoticeListRow from "./NoticeListRow";
import PushSubscribeButton from "./PushSubscribeButton";
import NoticeCard from "./NoticeCard";
import Icon from "./Icon";
import { isPastCloseNow } from "@/lib/hooks/useIsPastClose";

export type NoticeItem = {
  noticeId: string;
  status: "대기" | "진행중" | "마감";
  productName: string;
  badge?: string | null;
  images: string[];
  taglineHtml: string | null;
  descriptionHtml: string | null;
  extraImages: string[];
  imagePortrait?: boolean;
  passStatus: "출고" | "패스";
  updatedAt: string | null;
  // 공지별 개별 마감 시각("HH:MM") — null이면 전체 마감 시각을 따른다.
  closeTime?: string | null;
};

type ViewMode = "card" | "list";

// 상단에 붙는 요약 줄 — 남은 시간(가장 먼저 닫히는 공지 기준)과 출고·패스 건수
function SummaryStrip({ closeTime, outbound, pass }: { closeTime: string | null; outbound: number; pass: number }) {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const timer = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(timer);
  }, []);

  let label = "마감";
  if (closeTime && now) {
    const [h, m] = closeTime.split(":").map(Number);
    const remaining = h * 60 + m - (now.getHours() * 60 + now.getMinutes());
    if (remaining > 0) label = `마감까지 ${Math.floor(remaining / 60)}시간 ${remaining % 60}분`;
  }

  return (
    <div className="sticky top-0 z-30 -mx-5 mb-2 bg-[#FFFDF9]/90 px-5 py-2.5 tabular-nums backdrop-blur-sm">
      <div className="flex items-center justify-between gap-2 rounded-full border border-[#F2ECE4] bg-white px-4 py-2.5 shadow-[0_8px_24px_-6px_rgba(45,42,38,0.06),0_2px_8px_-2px_rgba(45,42,38,0.03)]">
      <span className="flex items-center gap-1.5">
        <Icon name="clock" className="text-[#FF6B4A]" />
        <span className="text-[14px] font-[600] text-[#2D2A26]">{now ? label : "\u00a0"}</span>
      </span>
      <span className="flex items-center gap-2 text-[12px]">
        <span className="rounded-full bg-[#EBF7F1] px-2.5 py-0.5 font-[600] text-[#4CA982]">출고 <b>{outbound}</b></span>
        <span className="rounded-full bg-[#FFF0EC] px-2.5 py-0.5 font-[600] text-[#FF6B4A]">패스 <b>{pass}</b></span>
      </span>
      </div>
    </div>
  );
}

export default function NoticeViewToggle({
  items,
  token,
  closeTime,
  emptyMessage = "오늘 등록된 공지가 없습니다.",
  isHistorical = false,
  children,
}: {
  /** 요약 줄과 공지 목록 사이에 놓는 내용(본사 공지·달력) */
  children?: ReactNode;
  items: NoticeItem[];
  token: string;
  closeTime: string;
  emptyMessage?: string;
  // 오늘이 아닌 지난 날짜 조회 화면 — 기본 보기를 목록형으로 강제한다(오늘 화면의 저장된 설정과 무관).
  isHistorical?: boolean;
}) {
  const [view, setView] = useState<ViewMode>("card");
  useEffect(() => {
    // 지난 날짜 조회는 목록형으로 강제, 오늘 화면은 항상 카드형으로 시작
    if (isHistorical) setView("list");
    else setView("card");
  }, [isHistorical]);

  const changeView = (next: ViewMode) => {
    setView(next);
  };

  // 패스/취소 결과를 여기에도 보관해 요약 건수에 바로 반영하고, 카드형·목록형을 바꿔도 유지한다
  const [changes, setChanges] = useState<Record<string, { passStatus: "출고" | "패스"; updatedAt: string }>>({});
  const current = items.map((item) => ({ ...item, ...changes[item.noticeId] }));
  const changeStatus = (id: string) => (passStatus: "출고" | "패스", updatedAt: string) =>
    setChanges((prev) => ({ ...prev, [id]: { passStatus, updatedAt } }));

  const stripClose = current
    .filter((item) => item.status === "진행중" && !isPastCloseNow(item.closeTime || closeTime))
    .map((item) => item.closeTime || closeTime)
    .sort()[0] ?? null;

  return (
    <div>
      {!isHistorical && items.length > 0 && (
        <SummaryStrip
          closeTime={stripClose}
          outbound={current.filter((item) => item.passStatus === "출고").length}
          pass={current.filter((item) => item.passStatus === "패스").length}
        />
      )}
      {children}
      <div className="flex items-center justify-between gap-2 mb-4">
        <PushSubscribeButton token={token} />
        <div className="inline-flex rounded-full border border-[#F2ECE4] bg-white shadow-[0_8px_24px_-6px_rgba(45,42,38,0.06),0_2px_8px_-2px_rgba(45,42,38,0.03)] p-1 flex-shrink-0">
          <button
            type="button"
            onClick={() => changeView("card")}
            className={`min-h-[40px] px-4 text-[13px] rounded-full transition-colors ${
              view === "card" ? "bg-[#FF6B4A] font-[700] text-white" : "text-[#7A736C]"
            }`}
          >
            카드형
          </button>
          <button
            type="button"
            onClick={() => changeView("list")}
            className={`min-h-[40px] px-4 text-[13px] rounded-full transition-colors ${
              view === "list" ? "bg-[#FF6B4A] font-[700] text-white" : "text-[#7A736C]"
            }`}
          >
            목록형
          </button>
        </div>
      </div>

      {items.length === 0 ? (
        <div className="rounded-[24px] border border-[#F2ECE4] bg-white shadow-[0_8px_24px_-6px_rgba(45,42,38,0.06),0_2px_8px_-2px_rgba(45,42,38,0.03)] p-6 py-16 text-center text-sm text-gray-400">
          {emptyMessage}
        </div>
      ) : view === "list" ? (
        <div className="overflow-hidden rounded-[24px] border border-[#F2ECE4] bg-white shadow-[0_8px_24px_-6px_rgba(45,42,38,0.06),0_2px_8px_-2px_rgba(45,42,38,0.03)] divide-y divide-[#F2ECE4]">
          {current.map((item) => (
            <NoticeListRow
              key={item.noticeId}
              item={item}
              token={token}
              closeTime={item.closeTime || closeTime}
              showCountdown={(item.closeTime || closeTime) !== stripClose}
              onChange={changeStatus(item.noticeId)}
            />
          ))}
        </div>
      ) : (
        <div className="space-y-5">
          {current.map((item) => (
            <NoticeCard
              key={item.noticeId}
              item={item}
              token={token}
              closeTime={item.closeTime || closeTime}
              showCountdown={(item.closeTime || closeTime) !== stripClose}
              onChange={changeStatus(item.noticeId)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
