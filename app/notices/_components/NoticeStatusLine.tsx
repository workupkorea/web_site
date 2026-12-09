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
    <div className="bg-white border border-gray-200 rounded-xl shadow-sm p-4 flex items-center gap-3 flex-wrap">
      <NoticeStatusSelect noticeId={noticeId} status={status} onChanged={onChanged} />
      {productName && <span className="font-semibold text-gray-900 text-sm">{productName}</span>}
      <span className="text-sm text-gray-500">
        {status === "대기" ? (
          "아직 오픈되지 않았습니다."
        ) : (
          <>
            오픈 {fmtTime(openedAt)} · 마감 {closedAt ? fmtTime(closedAt) : "—"}
          </>
        )}
      </span>
      {status === "진행중" && pastCloseHint && (
        <span className="text-[12px] font-semibold text-amber-600" title="마감 시각이 지났습니다. 자동 마감 처리를 기다리는 중입니다.">
          마감 시각 경과
        </span>
      )}
      {status !== "마감" && (
        <div className="basis-full flex flex-wrap items-center gap-2 pt-3 border-t border-gray-100">
          <NoticeTimeFields openTime={times.openTime} closeTime={times.closeTime} onChange={setTimes} />
          {dirty && (
            <button
              type="button"
              onClick={saveTimes}
              disabled={saving}
              className="min-h-[44px] px-4 text-[13px] font-bold bg-[#303236] text-white rounded-lg disabled:opacity-50"
            >
              {saving ? "저장 중..." : "시간 저장"}
            </button>
          )}
          {timeError && <span className="text-[12px] text-red-600">{timeError}</span>}
        </div>
      )}
    </div>
  );
}
