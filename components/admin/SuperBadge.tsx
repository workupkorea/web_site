// S관리자에게만 보이는 메뉴·탭 이름 끝에 붙이는 표시
export default function SuperBadge() {
  return (
    <span title="S관리자 전용"
      className="inline-grid h-4 w-4 flex-shrink-0 place-items-center rounded bg-amber-100 text-[10px] font-bold leading-none text-amber-700">
      <span aria-hidden="true">S</span>
      <span className="sr-only">S관리자 전용</span>
    </span>
  );
}
