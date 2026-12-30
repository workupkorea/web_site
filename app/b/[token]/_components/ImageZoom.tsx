"use client";
import { useEffect } from "react";

// 상품 사진 확대 화면 (카드형·목록형 공용). 세로형은 너비에 맞춰 스크롤, 가로형은 더 크게 펼친다.
export default function ImageZoom({ src, alt, portrait = false, onClose }: {
  src: string;
  alt: string;
  portrait?: boolean;
  onClose: () => void;
}) {
  // 확대 화면이 열려 있는 동안 뒤 화면 스크롤을 막는다.
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  return (
    <div className="fixed inset-0 z-50 overflow-auto overscroll-contain bg-black/90" onClick={onClose}>
      <button
        type="button"
        onClick={onClose}
        className="fixed right-3 top-3 z-10 flex h-11 w-11 items-center justify-center rounded-full bg-black/60 text-2xl leading-none text-white"
        aria-label="닫기"
      >
        ×
      </button>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={alt}
        onClick={(e) => e.stopPropagation()}
        className={`block h-auto max-w-none ${portrait ? "w-full" : "w-[220%]"}`}
      />
    </div>
  );
}
