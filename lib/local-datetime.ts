// ISO(UTC) → datetime-local 입력값(브라우저 로컬=한국시간).
// ISO 문자열을 그대로 slice 하면 UTC 시각이 표시되어 선택할 때마다 9시간씩 밀린다.
export function toLocalInput(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}
