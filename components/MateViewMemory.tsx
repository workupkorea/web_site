"use client";

import { useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { MATE_VIEW_COOKIE } from "@/lib/mate";

/** 마지막으로 본 메이트 관리 화면을 기억해, 다른 페이지에서 돌아오면 그대로 연다. */
export default function MateViewMemory() {
  const query = useSearchParams().toString();

  useEffect(() => {
    const params = new URLSearchParams(query);
    // 탭(stage)이 정해진 화면만 저장한다. 새 기수 등록 화면은 제외.
    if (!params.has("stage") || params.has("create")) return;
    document.cookie = `${MATE_VIEW_COOKIE}=${encodeURIComponent(query)}; path=/admin/mate; samesite=lax`;
  }, [query]);

  return null;
}
