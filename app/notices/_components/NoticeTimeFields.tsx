"use client";

// 공지별 개별 오픈·마감 시각 입력.
// defaults(전체 공지 시간)를 주면 등록 화면용 — 전체 시간이 자동 입력되고, 다르게 쓸 공지는 직접 수정하도록 안내한다.
export default function NoticeTimeFields({
  openTime,
  closeTime,
  onChange,
  disabled,
  compact,
  defaults,
}: {
  openTime: string;
  closeTime: string;
  onChange: (next: { openTime: string; closeTime: string }) => void;
  disabled?: boolean;
  // 작게 표시(썸네일 아래 등 좁은 영역용)
  compact?: boolean;
  defaults?: { openTime: string; closeTime: string } | null;
}) {
  const reset = () => onChange(defaults ? { ...defaults } : { openTime: "", closeTime: "" });
  // 전체 시간과 같으면 "공식", 바꿨을 때만 "개별"로 표시한다.
  const openLabel = defaults && openTime === defaults.openTime ? "공식 오픈" : "개별 오픈";
  const closeLabel = defaults && closeTime === defaults.closeTime ? "공식 마감" : "개별 마감";
  const openCustom = !!defaults && openTime !== defaults.openTime;
  const closeCustom = !!defaults && closeTime !== defaults.closeTime;
  // 개별 시간으로 바뀐 칸은 라벨과 값을 파란 굵은 글씨로 강조
  const customCls = "text-blue-600 font-bold";
  const changed = !!defaults && (openTime !== defaults.openTime || closeTime !== defaults.closeTime);
  const hint = defaults
    ? `전체 시간(${defaults.openTime}~${defaults.closeTime}) 자동 입력 · 다르면 수정`
    : null;
  if (compact) {
    const small =
      "h-10 w-full min-w-0 border border-gray-200 rounded-lg px-2 text-[13px] font-medium text-gray-800 bg-white focus:outline-none focus:border-[#303236] disabled:opacity-50";
    return (
      <div className="mt-3 text-[13px] font-semibold text-gray-600">
        <div className="flex items-center gap-2">
          <label className={`flex flex-col gap-1 flex-1 min-w-0 ${openCustom ? customCls : ""}`}>
            {openLabel}
            <input
              type="time"
              value={openTime}
              disabled={disabled}
              onChange={(e) => onChange({ openTime: e.target.value, closeTime })}
              className={`${small} ${openCustom ? "!text-blue-600 !font-bold !border-blue-300" : ""}`}
            />
          </label>
          <label className={`flex flex-col gap-1 flex-1 min-w-0 ${closeCustom ? customCls : ""}`}>
            {closeLabel}
            <input
              type="time"
              value={closeTime}
              disabled={disabled}
              onChange={(e) => onChange({ openTime, closeTime: e.target.value })}
              className={`${small} ${closeCustom ? "!text-blue-600 !font-bold !border-blue-300" : ""}`}
            />
          </label>
        </div>
        <div className="mt-1 flex items-center justify-between gap-2">
          <p className={`w-full text-[14px] leading-tight whitespace-nowrap ${defaults ? "text-red-600 font-semibold animate-pulse" : "text-gray-400"}`}>
            {hint ?? "* 비우면 전체 시간 사용"}
          </p>
        </div>
      </div>
    );
  }
  const input =
    "min-h-[44px] w-full min-w-0 flex-1 border border-gray-200 rounded-lg px-3 text-sm bg-white focus:outline-none focus:border-[#303236] disabled:opacity-50";
  return (
    <div className="flex w-full flex-wrap items-center gap-2 text-sm font-semibold text-gray-600">
      <label className="flex flex-1 items-center gap-1.5 font-normal">
        오픈
        <input
          type="time"
          value={openTime}
          disabled={disabled}
          onChange={(e) => onChange({ openTime: e.target.value, closeTime })}
          className={input}
        />
      </label>
      <label className="flex flex-1 items-center gap-1.5 font-normal">
        마감
        <input
          type="time"
          value={closeTime}
          disabled={disabled}
          onChange={(e) => onChange({ openTime, closeTime: e.target.value })}
          className={input}
        />
      </label>
      {hint && <span className="text-[12px] text-red-600 font-semibold animate-pulse">{hint}</span>}
    </div>
  );
}
