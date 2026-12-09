"use client";

// 공지별 개별 오픈·마감 시각 입력 — 비워 두면 전체 시각(마감 관리에서 설정한 값)을 따른다.
export default function NoticeTimeFields({
  openTime,
  closeTime,
  onChange,
  disabled,
}: {
  openTime: string;
  closeTime: string;
  onChange: (next: { openTime: string; closeTime: string }) => void;
  disabled?: boolean;
}) {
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
