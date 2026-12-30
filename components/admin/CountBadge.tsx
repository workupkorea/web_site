// 필터 이름 옆 건수. 글자와 섞여 보이지 않게 배지로 뗀다. (문의 관리 · 회원 관리 공용)
export default function CountBadge({ value, active }: { value: number; active?: boolean }) {
  return (
    <span className={`ml-1.5 inline-block min-w-5 rounded-full px-1.5 text-center text-[11px] font-bold leading-4 tabular-nums ${active ? "bg-blue-600 text-white" : "bg-slate-200 text-slate-700"}`}>
      {value.toLocaleString()}
    </span>
  );
}
