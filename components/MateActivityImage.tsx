"use client";

import { useEffect, useState } from "react";
import MateImageViewer from "./MateImageViewer";

export default function MateActivityImage({ url, alt, enlarged = false }: { url: string; alt: string; enlarged?: boolean }) {
  const [image, setImage] = useState<{ source: string; blob: string; token: string } | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    const token = window.location.hash.slice(1);
    if (!token) return;
    const request = new AbortController();
    let blobUrl: string | undefined;
    async function load() {
      try {
        const response = await fetch(url, { headers: { Authorization: `Bearer ${token}` }, signal: request.signal });
        if (!response.ok) { setError(true); return; }
        const blob = await response.blob();
        if (request.signal.aborted) return;
        blobUrl = URL.createObjectURL(blob);
        setImage({ source: url, blob: blobUrl, token });
      } catch {
        if (!request.signal.aborted) setError(true);
      }
    }
    void load();
    return () => {
      request.abort();
      if (blobUrl) URL.revokeObjectURL(blobUrl);
    };
  }, [url]);

  if (image?.source !== url) return enlarged ? <p role="status" className="p-4 text-sm">{error ? "이미지를 불러오지 못했습니다. 개인 링크를 다시 열어 주세요." : "이미지를 불러오는 중…"}</p> : null;
  if (enlarged) return <MateImageViewer src={image.blob} alt={alt} />;
  const params = new URL(url, "https://workupkorea.com").searchParams;
  params.set("view", "image");
  const viewer = `/m?${params.toString()}#${image.token}`;
  return <div className="mt-3 space-y-1">
    <div className="flex justify-end">
      <a href={viewer} target="_blank" rel="noopener noreferrer" aria-label={`${alt} 새창으로 크게보기`}
        className="relative z-10 inline-flex min-h-11 items-center gap-1 px-2 text-xs font-semibold text-[#645b51] underline underline-offset-2">
        크게보기
        <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" className="size-3.5">
          <path d="M11 3h6v6M17 3l-8 8M8 3H3v14h14v-5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </a>
    </div>
    {/* eslint-disable-next-line @next/next/no-img-element -- The protected image is fetched as a browser blob. */}
    <img src={image.blob} alt={alt} className="max-h-[28rem] w-full rounded-lg bg-stone-50 object-contain" />
  </div>;
}
