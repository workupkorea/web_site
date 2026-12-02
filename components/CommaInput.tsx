"use client";

import { useLayoutEffect, useRef, type InputHTMLAttributes } from "react";

const withCommas = (digits: string) => digits.replace(/\B(?=(\d{3})+$)/g, ",");

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "type"> & {
  value: string; // 쉼표 없는 숫자. 빈 문자열은 미입력
  onChange: (digits: string) => void;
};

/** 천 단위 쉼표를 보여주는 0 이상의 정수 입력칸 */
export default function CommaInput({ value, onChange, ...props }: Props) {
  const ref = useRef<HTMLInputElement>(null);
  const caretRef = useRef<number | null>(null); // 커서 앞에 있던 숫자의 개수

  // 쉼표가 늘거나 줄어도 커서가 같은 숫자 뒤에 남게 한다.
  useLayoutEffect(() => {
    const input = ref.current;
    const digits = caretRef.current;
    caretRef.current = null;
    if (!input || digits === null || document.activeElement !== input) return;
    let position = 0;
    for (let seen = 0; position < input.value.length && seen < digits; position++) if (/\d/.test(input.value[position])) seen++;
    input.setSelectionRange(position, position);
  });

  return (
    <input
      {...props} ref={ref} type="text" inputMode="numeric" value={withCommas(value)}
      onChange={(event) => {
        const { value: typed, selectionStart } = event.target;
        caretRef.current = typed.slice(0, selectionStart ?? typed.length).replace(/\D/g, "").length;
        // 앞자리의 0 은 지운다(0 하나는 유지).
        onChange(typed.replace(/\D/g, "").replace(/^0+(?=\d)/, "").slice(0, 9));
      }}
    />
  );
}
