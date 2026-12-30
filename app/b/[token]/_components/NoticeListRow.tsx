"use client";
import { useState } from "react";
import CloseCountdown from "./CloseCountdown";
import ImageZoom from "./ImageZoom";
import { usePassStatus } from "./usePassStatus";
import { useIsPastClose } from "@/lib/hooks/useIsPastClose";
import type { NoticeItem } from "./NoticeViewToggle";

// 목록형 한 줄 — 사진·상품명·상태를 왼쪽에, 패스 버튼 하나를 오른쪽에 둔다(카드형과 같은 색·문구).
// 마감 크론이 아직 안 돌았어도 브라우저 시계로 마감 시각이 지났으면 즉시 마감 취급.
export default function NoticeListRow({ item, token, closeTime, showCountdown, onChange }: {
  item: NoticeItem;
  token: string;
  closeTime: string;
  showCountdown?: boolean;
  onChange?: (status: "출고" | "패스", updatedAt: string) => void;
}) {
  const { status, saving, error, toggle } = usePassStatus(token, item.noticeId, item.passStatus, item.updatedAt, onChange);
  const isPastClose = useIsPastClose(closeTime);
  const isClosed = item.status === "마감" || (item.status === "진행중" && isPastClose);
  const closed = item.status !== "진행중" || isPastClose;
  const [zoom, setZoom] = useState(false);
  const cover = item.images[0];

  return (
    <div className={`p-3 ${isClosed ? "bg-[#FAF7F2]" : ""}`}>
      <div className="flex items-center gap-3">
        {cover ? (
          <button type="button" onClick={() => setZoom(true)} aria-label={`${item.productName} 사진 크게 보기`}
            className={`h-16 w-16 shrink-0 overflow-hidden rounded-[16px] border border-[#F2ECE4] bg-white ${isClosed ? "grayscale opacity-60" : ""}`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={cover} alt="" className="h-full w-full object-cover" loading="lazy" />
          </button>
        ) : (
          <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-[16px] border border-[#F2ECE4] bg-gray-50 text-[11px] text-gray-400">사진 없음</div>
        )}

        <div className="min-w-0 flex-1">
          <p className={`line-clamp-2 break-keep text-[14px] font-[700] leading-snug ${isClosed ? "text-[#7A736C]" : "text-[#2D2A26]"}`}>{item.productName}</p>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <span className={`rounded-full px-2.5 py-1 text-[11px] font-[700] leading-none ${
              closed
                ? "bg-[#F2ECE4] text-[#7A736C]"
                : status === "패스"
                ? "bg-[#FF6B4A] text-white"
                : "bg-[#EBF7F1] text-[#4CA982]"
            }`}>
              {closed ? `${isClosed ? "마감" : "대기"} · ${status}` : status === "패스" ? "패스함" : "출고 예정"}
            </span>
            {!closed && showCountdown && <CloseCountdown closeTime={closeTime} compact />}
          </div>
        </div>

        {!closed && (
          <button
            type="button"
            onClick={toggle}
            disabled={saving}
            className={`min-h-[44px] w-[92px] shrink-0 rounded-full text-[13px] font-[700] text-white disabled:opacity-50 ${
              status === "출고" ? "bg-[#FF6B4A] shadow-[0_6px_16px_-4px_rgba(255,107,74,0.35)]" : "bg-[#2D2A26]"
            }`}
          >
            {saving ? "처리 중" : status === "출고" ? "패스 신청" : "패스 취소"}
          </button>
        )}
      </div>
      {error && <p className="mt-2 rounded border border-red-200 bg-red-50 px-3 py-2 text-[12px] text-red-600">{error}</p>}
      {zoom && cover && <ImageZoom src={cover} alt={item.productName} portrait={item.imagePortrait} onClose={() => setZoom(false)} />}
    </div>
  );
}
