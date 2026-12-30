"use client";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";

// 넓은 화면(1280px~)에서는 목록 오른쪽에 상세를 두고, 좁으면 행 아래에 펼친다.
const WIDE_QUERY = "(min-width: 1280px)";

export function useWide() {
  return useSyncExternalStore(
    (onChange) => {
      const m = window.matchMedia(WIDE_QUERY);
      m.addEventListener("change", onChange);
      return () => m.removeEventListener("change", onChange);
    },
    () => window.matchMedia(WIDE_QUERY).matches,
    () => false,
  );
}

// 목록·상세 높이를 화면 아래까지 맞춘다(관리자 영역은 폭에 따라 zoom이 달라 CSS vh로는 맞지 않는다).
export function useFillHeight() {
  const ref = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState<number>();
  useEffect(() => {
    const fit = () => {
      const el = ref.current;
      if (!el) return;
      const zoom = Number(getComputedStyle(el.closest(".admin-content") ?? el).zoom) || 1;
      setHeight(Math.round((window.innerHeight - (el.getBoundingClientRect().top + window.scrollY) - 16) / zoom));
    };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  });
  return [ref, height] as const;
}
