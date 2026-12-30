"use client";
import TempProductReveal from "./TempProductReveal";
import VerticalImageStack from "./VerticalImageStack";
import CloseCountdown from "./CloseCountdown";
import { usePassStatus } from "./usePassStatus";
import { useIsPastClose } from "@/lib/hooks/useIsPastClose";
import type { NoticeItem } from "./NoticeViewToggle";

// 카드형 한 장 — 사진 위에 현재 상태를 올리고, 하단엔 단일 토글 버튼 하나로만 조작한다
// (두 버튼을 나란히 두면 헷갈린다는 피드백 반영). 전체 마감 카운트다운은 상단 요약 줄에 있다.
export default function NoticeCard({ item, token, closeTime, showCountdown, onChange }: {
  item: NoticeItem;
  token: string;
  closeTime: string;
  /** 상단 요약과 마감 시각이 다른 공지만 카드에 따로 표시 */
  showCountdown?: boolean;
  onChange?: (status: "출고" | "패스", updatedAt: string) => void;
}) {
  const { status, saving, error, toggle } = usePassStatus(token, item.noticeId, item.passStatus, item.updatedAt, onChange);
  // 마감 크론이 아직 안 돌아 item.status가 "진행중"으로 남아있어도, 브라우저 시계로 마감 시각이
  // 지났으면 화면에서 즉시 마감 처리한다(패스 버튼 자체를 숨김). 실제 저장은 서버가 다시 검증.
  const isPastClose = useIsPastClose(closeTime);
  const isClosed = item.status === "마감" || (item.status === "진행중" && isPastClose);
  const closed = item.status !== "진행중" || isPastClose;

  return (
    <article className={`overflow-hidden rounded-[28px] border border-[#F2ECE4] p-3 shadow-[0_8px_24px_-6px_rgba(45,42,38,0.06),0_2px_8px_-2px_rgba(45,42,38,0.03)] ${isClosed ? "bg-white/70 opacity-75" : "bg-white"}`}>
      <TempProductReveal
        images={item.images}
        name={item.productName}
        portrait={item.imagePortrait}
        dimmed={isClosed}
        overlay={
          <>
            <span className={`rounded-full px-3.5 py-2 text-[12px] font-[700] leading-none shadow-sm ${
              closed
                ? "bg-[#F2ECE4] text-[#7A736C]"
                : status === "패스"
                ? "bg-[#FF6B4A] text-white"
                : "bg-[#EBF7F1] text-[#4CA982]"
            }`}>
              {isClosed ? "마감" : closed ? "대기" : status === "패스" ? "패스함" : "출고 예정"}
            </span>
            {item.badge && (
              <span className="rounded-full bg-white/95 px-3 py-2 text-[11px] font-[700] leading-none text-[#FF6B4A] shadow-sm">{item.badge}</span>
            )}
          </>
        }
        tagline={
          item.taglineHtml ? (
            <div className="mt-1 text-[13px] font-medium text-[#7A736C] [&_p]:m-0" dangerouslySetInnerHTML={{ __html: item.taglineHtml }} />
          ) : undefined
        }
      />

      <div className="px-2 pb-2">
        <div className="mt-3 border-t border-[#F2ECE4] pt-3 text-[14px] font-medium text-[#2D2A26]">
          {closed ? (
            <p className="text-[#7A736C]">
              {isClosed ? "출고 마감 시간이 경과되었습니다" : "아직 시작 전인 공지입니다"} · 최종 {status}
            </p>
          ) : item.descriptionHtml ? (
            <div className="[&_p]:m-0" dangerouslySetInnerHTML={{ __html: item.descriptionHtml }} />
          ) : (
            <p className={status === "패스" ? "text-[#7A736C]" : ""}>{status === "패스" ? "이번 회차 매장 패스 처리됨" : "자동 출고 예정입니다"}</p>
          )}
          {item.extraImages.length > 0 && <div className="mt-3"><VerticalImageStack images={item.extraImages} alt="추가 사진" /></div>}
        </div>

        {!closed && (
          <div className="mt-4">
            {showCountdown && <div className="mb-2 text-center"><CloseCountdown closeTime={closeTime} compact /></div>}
            {error && (
              <div className="mb-3 rounded border border-red-200 bg-red-50 px-3 py-2 text-[12.5px] text-red-600">{error}</div>
            )}
            <button
              onClick={toggle}
              disabled={saving}
              className={`min-h-[54px] w-full rounded-full text-[16px] font-[700] text-white transition active:scale-[0.98] disabled:opacity-50 ${
                status === "출고" ? "bg-[#FF6B4A] shadow-[0_6px_16px_-4px_rgba(255,107,74,0.35)]" : "bg-[#2D2A26]"
              }`}
            >
              {saving ? "처리 중..." : status === "출고" ? "패스 신청하기" : "패스 취소하기"}
            </button>
            <p className="mt-2.5 text-center text-[12px] text-[#7A736C]">
              {status === "출고" ? "마감 전까지 패스 신청 가능" : "취소 시 자동 출고로 전환"}
            </p>
          </div>
        )}
      </div>
    </article>
  );
}
