"use client";

// 저장 전 설정을 실제 화면으로 보여주는 창. PC·모바일 폭의 틀을 칸 크기에 맞춰 줄인다.
import { useEffect, useRef, useState } from "react";
import styles from "./uniform-admin.module.css";
import { BUTTON } from "./ui";
import type { UniformConfig, UniformProduct, UniformSectionId } from "@/lib/uniform";
import { UNIFORM_PREVIEW, type UniformPreviewMessage } from "@/lib/uniform-preview";

const DEVICES = { pc: { label: "PC", width: 1280 }, mobile: { label: "모바일", width: 390 } } as const;

export default function LivePreview({ config, products, selected, onSelect }: {
  config: UniformConfig;
  products: UniformProduct[];
  selected: UniformSectionId | null;
  onSelect: (id: UniformSectionId) => void;
}) {
  const [device, setDevice] = useState<keyof typeof DEVICES>("pc");
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [ready, setReady] = useState(0); // 미리보기가 다시 열릴 때마다 늘어난다.
  const stageRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const observer = new ResizeObserver(([entry]) => setSize({ width: entry.contentRect.width, height: entry.contentRect.height }));
    observer.observe(stage);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const receive = (event: MessageEvent<UniformPreviewMessage>) => {
      if (event.origin !== window.location.origin || event.source !== frameRef.current?.contentWindow) return;
      if (event.data?.type === UNIFORM_PREVIEW.ready) setReady((count) => count + 1);
      if (event.data?.type === UNIFORM_PREVIEW.select) onSelect(event.data.id);
    };
    window.addEventListener("message", receive);
    return () => window.removeEventListener("message", receive);
  }, [onSelect]);

  useEffect(() => {
    if (!ready) return;
    const message: UniformPreviewMessage = { type: UNIFORM_PREVIEW.data, config, products, selected };
    frameRef.current?.contentWindow?.postMessage(message, window.location.origin);
  }, [ready, config, products, selected]);

  const width = DEVICES[device].width;
  const scale = size.width ? Math.min(1, size.width / width) : 0;

  return (
    <div className={styles.previewPane}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-slate-500">미리보기 · 저장 전 내용이 반영됩니다. 영역을 누르면 편집 칸이 열립니다.</p>
        <div className="flex gap-1" role="group" aria-label="미리보기 화면 크기">
          {(Object.keys(DEVICES) as (keyof typeof DEVICES)[]).map((key) => (
            <button
              type="button" key={key} aria-pressed={device === key} onClick={() => setDevice(key)}
              className={`${BUTTON} ${device === key ? "!border-slate-900 !bg-slate-900 !text-white" : ""}`}
            >
              {DEVICES[key].label}
            </button>
          ))}
        </div>
      </div>
      <div ref={stageRef} className={styles.previewStage}>
        <iframe
          ref={frameRef} src="/uniform/preview" title="단체주문 화면 미리보기"
          style={{ width, height: scale ? size.height / scale : 0, left: Math.max(0, (size.width - width * scale) / 2), transform: `scale(${scale})` }}
        />
      </div>
    </div>
  );
}
