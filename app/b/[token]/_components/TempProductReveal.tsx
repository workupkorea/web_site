"use client";
import { useState } from "react";
import ImageZoom from "./ImageZoom";
import { NOTICE_COVER_ASPECT, noticeCoverAspect } from "@/lib/noticeImage";

// 대표 사진 한 장 + 상품명 + 설명만 보여준다 (여러 장을 모아보는 펼쳐보기 기능은 제거됨).
// 대표 사진은 가로형(640:451) 박스에 보여주고, 터치하면 큰 화면에서 스크롤하며 자세히 볼 수 있다.
// portrait(세로형)이면 잘라내지 않고 전체를 보여준다.
export default function TempProductReveal({
  images,
  name,
  tagline,
  portrait = false,
  overlay,
  dimmed = false,
}: {
  /** 사진 왼쪽 위에 올리는 상태 칩 */
  overlay?: React.ReactNode;
  /** 마감된 공지는 흑백으로 */
  dimmed?: boolean;
  images: string[];
  name: string;
  tagline?: React.ReactNode;
  portrait?: boolean;
}) {
  const cover = images[0];
  const [zoom, setZoom] = useState(false);

  return (
    <div>
      <div className="relative overflow-hidden rounded-[20px] bg-[#FFFDF9]">
        {overlay && <div className="pointer-events-none absolute left-3 top-3 z-10 flex flex-wrap items-center gap-1.5">{overlay}</div>}
        {cover ? (
          <button
            type="button"
            onClick={() => setZoom(true)}
            className={`relative block overflow-hidden bg-white ${portrait ? "w-3/5 mx-auto" : "w-full"} ${dimmed ? "grayscale opacity-60" : ""}`}
            style={{ aspectRatio: portrait ? noticeCoverAspect(portrait) : "4 / 3" }}
            aria-label={`${name} 사진 크게 보기`}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={cover} alt={name} className={`w-full h-full ${portrait ? "object-contain" : "object-cover"}`} />
          </button>
        ) : (
          <div
            className="relative w-full overflow-hidden bg-gray-50 flex items-center justify-center text-gray-300 text-xs"
            style={{ aspectRatio: NOTICE_COVER_ASPECT }}
          >
            이미지 없음
          </div>
        )}
      </div>

      <div className="min-w-0 px-2 pt-4">
        <h2 className={`break-keep text-[19px] font-[700] leading-snug ${dimmed ? "text-[#7A736C]" : "text-[#2D2A26]"}`}>{name}</h2>
        {tagline}
      </div>

      {zoom && cover && <ImageZoom src={cover} alt={name} portrait={portrait} onClose={() => setZoom(false)} />}
    </div>
  );
}
