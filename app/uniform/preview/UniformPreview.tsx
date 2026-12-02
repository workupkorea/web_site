"use client";

import { useEffect, useRef, useState } from "react";
import UniformPage from "../UniformPage";
import styles from "../uniform.module.css";
import { UNIFORM_PREVIEW, type UniformPreviewMessage } from "@/lib/uniform-preview";
import type { UniformSectionId } from "@/lib/uniform";

type Data = Extract<UniformPreviewMessage, { type: typeof UNIFORM_PREVIEW.data }>;

/** scrollIntoView 는 바깥의 관리자 화면까지 움직이므로, 틀 안의 스크롤 영역만 직접 옮긴다. */
function scrollInside(element: HTMLElement) {
  let box = element.parentElement;
  // 넘치는 내용이 실제로 있는 영역을 찾는다. 없으면 문서 전체가 스크롤한다.
  while (box && !(box.scrollHeight > box.clientHeight && /(auto|scroll)/.test(getComputedStyle(box).overflowY))) box = box.parentElement;
  const target = box ?? document.scrollingElement;
  if (!target) return;
  const top = element.getBoundingClientRect().top - (box ? box.getBoundingClientRect().top : 0) + target.scrollTop;
  target.scrollTo({ top: Math.max(0, top - 12), behavior: "smooth" });
}

export default function UniformPreview({ kakaoUrl }: { kakaoUrl?: string }) {
  const [data, setData] = useState<Data | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const scrolledRef = useRef<UniformSectionId | null>(null);

  useEffect(() => {
    const receive = (event: MessageEvent<UniformPreviewMessage>) => {
      if (event.origin !== window.location.origin || event.source !== window.parent) return;
      if (event.data?.type === UNIFORM_PREVIEW.data) setData(event.data);
    };
    window.addEventListener("message", receive);
    window.parent.postMessage({ type: UNIFORM_PREVIEW.ready }, window.location.origin);
    return () => window.removeEventListener("message", receive);
  }, []);

  // 고른 영역에 테두리를 표시하고, 새로 골랐을 때만 그 위치로 옮긴다.
  useEffect(() => {
    if (!data) return;
    for (const element of rootRef.current?.querySelectorAll<HTMLElement>("[data-uniform-section]") ?? []) {
      const selected = element.dataset.uniformSection === data.selected;
      element.dataset.selected = String(selected);
      if (selected && scrolledRef.current !== data.selected) scrollInside(element);
    }
    scrolledRef.current = data.selected;
  }, [data]);

  if (!data) return <p className={styles.empty}>미리보기를 준비하고 있습니다.</p>;

  return (
    <div
      ref={rootRef} className={styles.preview}
      // 미리보기에서는 링크·버튼이 동작하지 않고, 누른 영역의 편집 칸이 열린다.
      onClickCapture={(event) => {
        event.preventDefault();
        event.stopPropagation();
        const id = (event.target as HTMLElement).closest<HTMLElement>("[data-uniform-section]")?.dataset.uniformSection;
        if (id) window.parent.postMessage({ type: UNIFORM_PREVIEW.select, id }, window.location.origin);
      }}
    >
      <UniformPage config={data.config} products={data.products} kakaoUrl={kakaoUrl} />
    </div>
  );
}
