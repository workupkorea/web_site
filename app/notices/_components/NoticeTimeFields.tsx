"use client";

// 공지별 개별 오픈·마감 시각 입력 — 비워 두면 전체 시각(마감 관리에서 설정한 값)을 따른다.
export default function NoticeTimeFields({
  openTime,
  closeTime,
  onChange,
  disabled,
  compact,
}: {
  openTime: string;
  closeTime: string;
  onChange: (next: { openTime: string; closeTime: string }) => void;
  disabled?: boolean;
  // 작게 표시(썸네일 아래 등 좁은 영역용)
  compact?: boolean;
}) {
  if (compact) {
    const small =
      "h-8 w-full min-w-0 border border-gray-200 rounded-md px-1.5 text-xs bg-white focus:outline-none focus:border-[#303236] disabled:opacity-50";
    return (
      <div className="mt-3 text-xs text-gray-600">
        <div className="flex items-center gap-2">
          <label className="flex flex-col gap-1 flex-1 min-w-0">
            개별 오픈
            <input
              type="time"
              value={openTime}
              disabled={disabled}
              onChange={(e) => onChange({ openTime: e.target.value, closeTime })}
              className={small}
            />
          </label>
          <label className="flex flex-col gap-1 flex-1 min-w-0">
            개별 마감
            <input
              type="time"
              value={closeTime}
              disabled={disabled}
              onChange={(e) => onChange({ openTime, closeTime: e.target.value })}
              className={small}
            />
          </label>
        </div>
        <div className="mt-1 flex items-center justify-between gap-2">
          <p className="text-[11px] text-gray-400">* 비우면 전체 시간 사용</p>
          {(openTime || closeTime) && !disabled ? (
            <button
              type="button"
              onClick={() => onChange({ openTime: "", closeTime: "" })}
              className="text-[11px] font-semibold text-gray-500 underline flex-shrink-0"
            >
              전체 시각 따르기
            </button>
          ) : null}
        </div>
      </div>
    );
  }
  const input =
    "min-h-[44px] border border-gray-200 rounded-lg px-3 text-sm bg-white focus:outline-none focus:border-[#303236] disabled:opacity-50";
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-gray-600">
      <span>개별 시간</span>
      <label className="flex items-center gap-1.5 font-normal">
        오픈
        <input
          type="time"
          value={openTime}
          disabled={disabled}
          onChange={(e) => onChange({ openTime: e.target.value, closeTime })}
          className={input}
        />
      </label>
      <label className="flex items-center gap-1.5 font-normal">
        마감
        <input
          type="time"
          value={closeTime}
          disabled={disabled}
          onChange={(e) => onChange({ openTime, closeTime: e.target.value })}
          className={input}
        />
      </label>
      {(openTime || closeTime) && !disabled ? (
        <button
          type="button"
          onClick={() => onChange({ openTime: "", closeTime: "" })}
          className="min-h-[44px] px-3 text-[13px] font-semibold text-gray-500 border border-gray-200 rounded-lg bg-white hover:bg-gray-50"
        >
          전체 시각 따르기
        </button>
      ) : (
        <span className="text-[12px] font-normal text-gray-400">비우면 전체 시각 적용</span>
      )}
    </div>
  );
}
