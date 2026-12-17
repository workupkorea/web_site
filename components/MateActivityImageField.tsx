"use client";

import { useRef, useState, type ChangeEvent } from "react";
import { useRouter } from "next/navigation";
import { deleteMateActivityImage, uploadMateActivityImage } from "@/app/admin/mate/activities/actions";
import { MATE_IMAGE_MAX, mateActivityImageHref } from "@/lib/mate-activities";

const maxBytes = 640 * 1024;
const acceptedTypes = ["image/jpeg", "image/png", "image/webp"];
const button = "inline-flex min-h-9 shrink-0 items-center rounded-md border border-slate-300 bg-white px-3 text-sm font-bold hover:bg-slate-50 disabled:opacity-50";

async function prepareImage(file: File) {
  if (!acceptedTypes.includes(file.type) || file.size > 12 * 1024 * 1024) {
    throw new Error("12MB 이하의 JPG, PNG, WebP 사진을 선택해 주세요.");
  }
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, 1280 / Math.max(bitmap.width, bitmap.height));
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("이미지를 불러오지 못했습니다.");
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.84, 0.72, 0.6, 0.45]) {
      const result = canvas.toDataURL("image/webp", quality);
      if (result.startsWith("data:image/webp;base64,") && result.length < Math.ceil(maxBytes * 4 / 3)) return result.split(",")[1];
    }
    throw new Error("사진을 최적화하지 못했습니다. 더 작은 사진을 선택해 주세요.");
  } finally {
    bitmap.close();
  }
}

/** 회차 제품 사진. 여러 장을 한 번에 골라 한 장씩 바로 올리고, 각 사진은 버튼으로 삭제한다. */
export default function MateActivityImageField({ round, activity, versions, total, productId = null, label = "제품 이미지" }: {
  round: number; activity: number | null; versions: string[];
  /** 이 회차 전체 사진 수(한도 계산용) */
  total: number;
  /** 제품 사진이면 그 제품 id, 공통 사진이면 null */
  productId?: string | null;
  label?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const preview = useRef<HTMLDialogElement>(null);
  const [previewImage, setPreviewImage] = useState<{ src: string; alt: string } | null>(null);
  const router = useRouter();
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  if (activity === null) {
    return <p className="text-xs text-slate-500">제품 이미지 등록은 회차 등록 후 가능!</p>;
  }

  async function select(event: ChangeEvent<HTMLInputElement>) {
    const files = [...(event.currentTarget.files ?? [])];
    event.currentTarget.value = "";
    if (!files.length) return;
    if (total + files.length > MATE_IMAGE_MAX) {
      setError(`사진은 회차당 최대 ${MATE_IMAGE_MAX}장입니다. 현재 ${total}장이 있습니다.`);
      return;
    }
    setError("");
    for (const [index, file] of files.entries()) {
      setBusy(`사진 올리는 중 (${index + 1}/${files.length})`);
      try {
        const result = await uploadMateActivityImage(round, activity!, await prepareImage(file), productId);
        if (result.error) throw new Error(result.error);
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : "사진을 올리지 못했습니다.");
        break;
      }
    }
    setBusy("");
    router.refresh();
  }

  async function remove(version: string) {
    if (!window.confirm("이 사진을 삭제하시겠습니까?")) return;
    setBusy("삭제 중");
    const result = await deleteMateActivityImage(round, activity!, version);
    setBusy("");
    if (result.error) setError(result.error);
    else router.refresh();
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <span className={productId ? "sr-only" : "shrink-0 text-sm font-bold"}>{label}</span>
        <input ref={input} type="file" multiple accept="image/jpeg,image/png,image/webp" onChange={select} className="sr-only" aria-label="제품 이미지 파일 선택" />
        <button type="button" disabled={Boolean(busy) || total >= MATE_IMAGE_MAX} className="inline-flex min-h-10 shrink-0 items-center rounded-md border border-blue-800 bg-blue-800 px-3 text-sm font-bold text-white hover:bg-blue-900 disabled:opacity-50" onClick={() => input.current?.click()}>
          사진 추가 (여러 장 선택)
          <span className="ml-2 text-[11px] font-normal text-blue-100">{versions.length}장 · 전체 {total}/{MATE_IMAGE_MAX}</span>
        </button>
        {versions.length > 0 && <ul className="flex flex-wrap items-center gap-2">
        {versions.map((version, index) => <li key={version} className="flex items-center gap-1 rounded-md border border-slate-200 bg-white p-1">
          <button type="button" aria-label={`제품 사진 ${index + 1} 확대 보기`} className="cursor-zoom-in rounded focus-visible:outline-2 focus-visible:outline-blue-800"
            onClick={() => {
              setPreviewImage({ src: mateActivityImageHref(round, activity, version), alt: `제품 사진 ${index + 1}` });
              preview.current?.showModal();
            }}>
            {/* eslint-disable-next-line @next/next/no-img-element -- 관리자 전용 보호 이미지 */}
            <img src={mateActivityImageHref(round, activity, version)} alt={`제품 사진 ${index + 1}`} className="size-10 rounded bg-slate-50 object-cover" />
          </button>
          <button type="button" disabled={Boolean(busy)} aria-label="이미지 삭제" className={button + " !min-h-8 !px-2 text-xs"} onClick={() => void remove(version)}>삭제</button>
        </li>)}
        </ul>}
        {busy && <span role="status" className="text-sm">{busy}</span>}
      </div>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <dialog ref={preview} aria-label="제품 이미지 확대 보기"
        className="m-auto max-h-[95dvh] w-[min(64rem,calc(100vw-2rem))] rounded-lg bg-white p-3 shadow-xl backdrop:bg-black/70"
        onClick={(event) => { if (event.target === event.currentTarget) preview.current?.close(); }}>
        <div className="mb-2 flex justify-end">
          <button type="button" onClick={() => preview.current?.close()} className={button}>닫기</button>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element -- 관리자 전용 보호 이미지 확대 */}
        {previewImage && <img src={previewImage.src} alt={previewImage.alt} className="max-h-[80dvh] w-full object-contain" />}
      </dialog>
    </div>
  );
}
