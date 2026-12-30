"use client";
import { useEffect, useState } from "react";
import NoticeTimeFields from "./NoticeTimeFields";
import NoticeStatusSelect, { type NoticeStatus } from "./NoticeStatusSelect";

function fmtTime(iso: string | null) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("ko-KR", { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });
}

// 공지 상태 표시 + 직접 변경 — 마감 관리(전체 일괄)와 별개로, 실수를 바로잡을 때 개별 공지 상태를 고칠 수 있다.
export default function NoticeStatusLine({
  noticeId,
  productName,
  status,
  openedAt,
  closedAt,
  openTime = null,
  closeTime = null,
  onChanged,
  pastCloseHint,
  hideTimes,
}: {
  noticeId: string;
  productName?: string;
  status: NoticeStatus;
  openedAt: string | null;
  closedAt: string | null;
  // 공지별 개별 오픈·마감 시각("HH:MM"). null이면 전체 시각을 따른다.
  openTime?: string | null;
  closeTime?: string | null;
  onChanged: (
    status: NoticeStatus,
    data: { opened_at: string | null; closed_at: string | null; open_time?: string | null; close_time?: string | null }
  ) => void;
  // 마감 관리에서 설정한 마감 시각을 브라우저 시계가 지났는지(자동 마감 크론과 별개, 화면 표시용)
  pastCloseHint?: boolean;
  // 왼쪽 목록에 시간이 이미 보이는 화면(PC)에서는 시간 줄을 숨긴다
  hideTimes?: boolean;
}) {
  const [times, setTimes] = useState({ openTime: openTime ?? "", closeTime: closeTime ?? "" });
  const [saving, setSaving] = useState(false);
  const [timeError, setTimeError] = useState("");
  useEffect(() => {
    setTimes({ openTime: openTime ?? "", closeTime: closeTime ?? "" });
  }, [noticeId, openTime, closeTime]);
  const dirty = times.openTime !== (openTime ?? "") || times.closeTime !== (closeTime ?? "");

  const saveTimes = async () => {
    setSaving(true);
    setTimeError("");
    try {
      const res = await fetch(`/api/admin/notices/${noticeId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ open_time: times.openTime, close_time: times.closeTime }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? "저장에 실패했습니다.");
      // 부모 목록의 값도 갱신해 dirty 표시를 해제한다(상태는 그대로).
      onChanged(status, { opened_at: openedAt, closed_at: closedAt, open_time: times.openTime || null, close_time: times.closeTime || null });
    } catch (e) {
      setTimeError(e instanceof Error ? e.message : "저장에 실패했습니다.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex items-center gap-3 flex-wrap">
      {/* 상품명이 제목, 상태는 오른쪽 끝 */}
      {productName && <span className="min-w-0 flex-1 break-words text-base font-bold leading-snug text-gray-900">{productName}</span>}
      <div className="order-last ml-auto"><NoticeStatusSelect noticeId={noticeId} status={status} onChanged={onChanged} /></div>
      {/* 오픈·마감 시간은 표시만 한다 — 변경은 목록의 "수정"에서 */}
      {!hideTimes && (
        <span className="text-sm text-gray-500">
          {status === "대기" ? (
            <>오픈 예정 {openTime ?? "—"} · 마감 {closeTime ?? "—"}</>
          ) : (
            <>
              오픈 {fmtTime(openedAt)} · 마감 {status === "마감" ? (closedAt ? fmtTime(closedAt) : "—") : (closeTime ?? "—")}
            </>
          )}
        </span>
      )}
      {status === "진행중" && pastCloseHint && (
        <span className="text-[12px] font-semibold text-amber-600" title="마감 시각이 지났습니다. 자동 마감 처리를 기다리는 중입니다.">
          마감 시각 경과
        </span>
      )}
    </div>
  );
}
