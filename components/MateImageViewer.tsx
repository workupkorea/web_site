"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";

export default function MateImageViewer({ src, alt }: { src: string; alt: string }) {
  const viewport = useRef<HTMLDivElement>(null);
  const picture = useRef<HTMLImageElement>(null);
  const [area, setArea] = useState({ width: 0, height: 0 });
  const [natural, setNatural] = useState({ width: 0, height: 0 });
  const [zoom, setZoom] = useState(1);
  const zoomValue = useRef(1);
  const anchor = useRef<{ x: number; y: number; clientX: number; clientY: number } | null>(null);

  useLayoutEffect(() => {
    const point = anchor.current;
    const element = viewport.current;
    const rect = picture.current?.getBoundingClientRect();
    if (point && element && rect) {
      element.scrollLeft += rect.left + point.x * rect.width - point.clientX;
      element.scrollTop += rect.top + point.y * rect.height - point.clientY;
    }
    anchor.current = null;
  }, [zoom]);

  useEffect(() => {
    const element = viewport.current;
    if (!element) return;
    let gesture: { distance: number; zoom: number; x: number; y: number } | null = null;
    let pan: { x: number; y: number } | null = null;
    const distance = (touches: TouchList) => Math.hypot(touches[0].clientX - touches[1].clientX, touches[0].clientY - touches[1].clientY);

    function start(event: TouchEvent) {
      if (event.touches.length === 2) {
        const rect = picture.current?.getBoundingClientRect();
        if (!rect?.width || !rect.height) return;
        const x = (event.touches[0].clientX + event.touches[1].clientX) / 2;
        const y = (event.touches[0].clientY + event.touches[1].clientY) / 2;
        gesture = { distance: distance(event.touches), zoom: zoomValue.current, x: (x - rect.left) / rect.width, y: (y - rect.top) / rect.height };
        pan = null;
      } else {
        gesture = null;
        pan = event.touches.length === 1 ? { x: event.touches[0].clientX, y: event.touches[0].clientY } : null;
      }
    }

    function move(event: TouchEvent) {
      event.preventDefault();
      event.stopPropagation();
      if (event.touches.length === 2 && gesture?.distance) {
        const next = Math.max(0.25, Math.min(8, gesture.zoom * distance(event.touches) / gesture.distance));
        anchor.current = { x: gesture.x, y: gesture.y, clientX: (event.touches[0].clientX + event.touches[1].clientX) / 2, clientY: (event.touches[0].clientY + event.touches[1].clientY) / 2 };
        zoomValue.current = next;
        setZoom(next);
      } else if (event.touches.length === 1 && pan) {
        element!.scrollLeft += pan.x - event.touches[0].clientX;
        element!.scrollTop += pan.y - event.touches[0].clientY;
        pan = { x: event.touches[0].clientX, y: event.touches[0].clientY };
      }
    }

    element.addEventListener("touchstart", start, { passive: true });
    element.addEventListener("touchmove", move, { passive: false });
    element.addEventListener("touchend", start, { passive: true });
    element.addEventListener("touchcancel", start, { passive: true });
    return () => {
      element.removeEventListener("touchstart", start);
      element.removeEventListener("touchmove", move);
      element.removeEventListener("touchend", start);
      element.removeEventListener("touchcancel", start);
    };
  }, []);

  useEffect(() => {
    const element = viewport.current;
    if (!element) return;
    const observer = new ResizeObserver(() => setArea({ width: element.clientWidth, height: element.clientHeight }));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const fit = natural.width && area.width
    ? Math.min(1, Math.max(1, area.width - 24) / natural.width, Math.max(1, area.height - 24) / natural.height) : 1;
  const width = natural.width * fit * zoom;
  const height = natural.height * fit * zoom;
  const button = "inline-flex min-h-11 items-center justify-center rounded-md border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-40";

  function reset() {
    zoomValue.current = 1;
    anchor.current = null;
    setZoom(1);
    viewport.current?.scrollTo({ top: 0, left: 0 });
  }

  return <div className="flex h-dvh flex-col bg-stone-100">
    <div role="toolbar" aria-label="이미지 보기" className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 py-2">
      <span className="text-xs text-slate-600">두 손가락으로 확대·축소</span>
      <button type="button" className={button} onClick={reset}>화면에 맞춤</button>
    </div>
    <div ref={viewport} className="min-h-0 flex-1 touch-none overflow-auto overscroll-contain" tabIndex={0} aria-label="제품 이미지 스크롤 영역">
      <div className="flex items-center justify-center" style={{ width: Math.max(area.width, width + 24), minHeight: Math.max(area.height, height + 24) }}>
        {/* eslint-disable-next-line @next/next/no-img-element -- Authenticated image already loaded as a blob. */}
        <img ref={picture} src={src} alt={alt} draggable={false} className="max-w-none shrink-0 bg-white object-contain select-none"
          style={{ width: width || undefined, height: height || undefined, opacity: natural.width ? 1 : 0 }}
          onLoad={(event) => setNatural({ width: event.currentTarget.naturalWidth, height: event.currentTarget.naturalHeight })}
          onDoubleClick={() => { if (zoom === 1) { zoomValue.current = 2; setZoom(2); } else reset(); }} />
      </div>
    </div>
  </div>;
}
