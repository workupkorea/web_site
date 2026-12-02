"use client";

// 단체주문 관리 화면의 공통 입력 요소.
import { useState, type ReactNode } from "react";
import CommaInput from "@/components/CommaInput";
import { ikSrc } from "@/lib/imageSrc";

export type CatalogItem = {
  id: string; name: string; sku: string; brand: string; keywords: string; price: number; image: string;
  colors: { name: string; hex: string }[]; sizes: string[]; visible: boolean;
};

/** 고객 화면에서 빠지는 이유 */
export const hiddenReason = (item: CatalogItem | undefined) =>
  !item ? "상품 관리에서 삭제된 상품입니다." : !item.visible ? "숨김 상태라 화면에 나오지 않습니다." : item.price <= 0 ? "가격이 없어 화면에 나오지 않습니다." : "";

export function Thumb({ url }: { url: string }) {
  return (
    <span className="block h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-slate-100">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {url && <img src={ikSrc(url, 160)} alt="" loading="lazy" className="h-full w-full object-cover" />}
    </span>
  );
}

export const INPUT = "min-h-11 md:min-h-9 min-w-0 w-full rounded-lg border border-slate-300 bg-white px-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-2 focus:outline-blue-600";
export const BUTTON = "inline-flex min-h-11 md:min-h-9 items-center justify-center whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-blue-600 disabled:opacity-40";
export const CARD = "min-w-0 rounded-xl border border-slate-200 bg-white p-3";

export function Section({ title, hint, action, children }: { title: string; hint?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className={`${CARD} space-y-2`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-slate-900">{title}</h2>
          {hint && <p className="mt-0.5 text-xs text-slate-500">{hint}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

export function Field({ label, children, className = "" }: { label: string; children: ReactNode; className?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1 block text-xs font-semibold text-slate-500">{label}</span>
      {children}
    </label>
  );
}

export function TextField({ label, value, onChange, className, placeholder }: { label: string; value: string; onChange: (value: string) => void; className?: string; placeholder?: string }) {
  return (
    <Field label={label} className={className}>
      <input className={INPUT} value={value} placeholder={placeholder} onChange={(event) => onChange(event.target.value)} />
    </Field>
  );
}

export { CommaInput };

export function NumberField({ label, value, onChange, className }: { label: string; value: number; onChange: (value: number) => void; className?: string }) {
  return (
    <Field label={label} className={className}>
      <CommaInput className={INPUT} value={String(value)} onFocus={(event) => event.target.select()} onChange={(digits) => onChange(Number(digits))} />
    </Field>
  );
}

export const move = <T,>(items: T[], index: number, delta: number) => {
  const next = [...items];
  const [item] = next.splice(index, 1);
  next.splice(index + delta, 0, item);
  return next;
};

/** 위·아래 이동과 삭제 */
export function RowActions({ index, count, name, onMove, onRemove }: { index: number; count: number; name: string; onMove: (delta: number) => void; onRemove: () => void }) {
  return (
    <div className="flex gap-1">
      <button type="button" className={`${BUTTON} w-11`} disabled={index === 0} onClick={() => onMove(-1)} aria-label={`${name} 위로`}>▲</button>
      <button type="button" className={`${BUTTON} w-11`} disabled={index === count - 1} onClick={() => onMove(1)} aria-label={`${name} 아래로`}>▼</button>
      <button type="button" className={`${BUTTON} text-red-600`} onClick={onRemove} aria-label={`${name} 삭제`}>삭제</button>
    </div>
  );
}

const MAX_EDGE = 1600;

/** 올리기 전에 긴 변 1600px 이하의 webp 로 줄인다. */
async function shrink(file: File): Promise<File> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", 0.85));
  if (!blob) throw new Error("사진을 변환하지 못했습니다.");
  const extension = blob.type === "image/webp" ? "webp" : "png";
  return new File([blob], `uniform.${extension}`, { type: blob.type });
}

export function ImageField({ label, value, onChange }: { label: string; value: string; onChange: (url: string) => void }) {
  const [state, setState] = useState<{ busy: boolean; error: string }>({ busy: false, error: "" });

  const upload = async (file: File) => {
    setState({ busy: true, error: "" });
    try {
      const form = new FormData();
      form.append("file", await shrink(file));
      const response = await fetch("/api/admin/upload", { method: "POST", body: form });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "업로드에 실패했습니다.");
      onChange(data.url);
      setState({ busy: false, error: "" });
    } catch (error) {
      setState({ busy: false, error: error instanceof Error ? error.message : "업로드에 실패했습니다." });
    }
  };

  return (
    <div className="w-40 shrink-0 space-y-1">
      <span className="block text-xs font-semibold text-slate-500">{label}</span>
      <div className="flex aspect-[4/3] items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-slate-100 text-xs text-slate-400">
        {value
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={value} alt="" className="h-full w-full object-cover" />
          : "사진 없음"}
      </div>
      <label className={`${BUTTON} w-full cursor-pointer focus-within:border-slate-900`}>
        {state.busy ? "올리는 중…" : value ? "사진 바꾸기" : "사진 올리기"}
        <input
          type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={state.busy}
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) upload(file);
          }}
        />
      </label>
      {state.error && <p className="text-xs text-red-600" role="alert">{state.error}</p>}
    </div>
  );
}
