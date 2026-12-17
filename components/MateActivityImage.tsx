"use client";

import { useEffect, useState } from "react";

export default function MateActivityImage({ url, alt }: { url: string; alt: string }) {
  const [image, setImage] = useState<{ source: string; blob: string } | null>(null);

  useEffect(() => {
    const token = window.location.hash.slice(1);
    if (!token) return;
    const request = new AbortController();
    let blobUrl: string | undefined;
    async function load() {
      try {
        const response = await fetch(url, { headers: { Authorization: `Bearer ${token}` }, signal: request.signal });
        if (!response.ok) return;
        const blob = await response.blob();
        if (request.signal.aborted) return;
        blobUrl = URL.createObjectURL(blob);
        setImage({ source: url, blob: blobUrl });
      } catch {
        // Activity text and the response form remain usable if the image cannot load.
      }
    }
    void load();
    return () => {
      request.abort();
      if (blobUrl) URL.revokeObjectURL(blobUrl);
    };
  }, [url]);

  if (image?.source !== url) return null;
  return <div className="mt-3 space-y-1">
    <div className="flex justify-end">
      <a href={image.blob} target="_blank" rel="noopener noreferrer" aria-label={`${alt} 새창으로 크게보기`}
        className="inline-flex min-h-9 items-center gap-1 text-xs font-semibold text-[#645b51] underline underline-offset-2">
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
