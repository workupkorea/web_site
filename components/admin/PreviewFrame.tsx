"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

// 저장 전 화면을 실제 기기 폭으로 보여주는 미리보기 틀.
// iframe 안에 그려야 화면 폭 기준(md: 등) 스타일이 PC·모바일에 맞게 적용된다.
export default function PreviewFrame({ width, scrollKey, children }: { width: number; scrollKey?: string; children: ReactNode }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [body, setBody] = useState<HTMLElement | null>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });

  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => setBox({ w: entry.contentRect.width, h: entry.contentRect.height }));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const attach = (frame: HTMLIFrameElement) => {
    const doc = frame.contentDocument;
    if (!doc) return;
    document.head.querySelectorAll('style, link[rel="stylesheet"]').forEach((node) => doc.head.appendChild(node.cloneNode(true)));
    doc.documentElement.className = document.documentElement.className;
    doc.body.className = document.body.className;
    doc.body.style.background = "#fff";
    setBody(doc.body);
  };

  // 선택한 섹션이 보이도록 미리보기 안에서만 스크롤
  useEffect(() => {
    if (!body || !scrollKey) return;
    const target = body.querySelector<HTMLElement>(`[data-preview="${scrollKey}"]`);
    if (target) body.ownerDocument.defaultView?.scrollTo({ top: target.offsetTop });
  }, [body, scrollKey, width]);

  const scale = box.w ? Math.min(1, box.w / width) : 0;

  return (
    <div ref={boxRef} className="relative h-full w-full overflow-hidden">
      {scale > 0 && (
        <iframe title="미리보기" srcDoc="<!DOCTYPE html><html><head></head><body></body></html>"
          onLoad={(e) => attach(e.currentTarget)}
          className="absolute top-0 border-0 bg-white"
          style={{ width, height: box.h / scale, left: (box.w - width * scale) / 2, transform: `scale(${scale})`, transformOrigin: "top left" }} />
      )}
      {body && createPortal(children, body)}
    </div>
  );
}
