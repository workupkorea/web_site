// 시안(Stitch)의 선 아이콘
const PATHS = {
  store: "M4 4h16l1 5a3 3 0 0 1-3 3 3 3 0 0 1-3-2 3 3 0 0 1-6 0 3 3 0 0 1-3 2 3 3 0 0 1-3-3l1-5Zm1 8v8h14v-8M9 20v-5h6v5",
  refresh: "M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7",
  clock: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 4v5l3 2",
  megaphone: "M3 10v4h4l8 5V5l-8 5H3Zm15-1a4 4 0 0 1 0 6M7 14l1 6h3",
  bell: "M6 9a6 6 0 0 1 12 0v5l2 3H4l2-3V9Zm4 11a2 2 0 0 0 4 0",
} as const;

export default function Icon({ name, className = "" }: { name: keyof typeof PATHS; className?: string }) {
  return (
    <svg className={`h-[18px] w-[18px] shrink-0 ${className}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}
