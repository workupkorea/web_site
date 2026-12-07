"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { EPISODES_BY_VOL, volLabel, type RegionEpisode } from "@/data/people-preview";

export default function RegionStory({ episode }: { episode: RegionEpisode }) {
  const [active, setActive] = useState(episode.workers[0].id);
  const cards = useRef(new Map<string, HTMLElement>());
  const index = EPISODES_BY_VOL.findIndex((e) => e.slug === episode.slug);
  const neighbors = [
    { label: "이전 편", ep: EPISODES_BY_VOL[index - 1] },
    { label: "다음 편", ep: EPISODES_BY_VOL[index + 1] },
  ];

  // 스크롤 중 화면 아래쪽 읽는 위치에 온 사진의 핀을 강조한다.
  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) => {
        const hit = entries.find((e) => e.isIntersecting);
        if (hit) setActive((hit.target as HTMLElement).dataset.id!);
      },
      { rootMargin: "-60% 0px -35% 0px" },
    );
    cards.current.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);

  const goTo = (id: string) => {
    setActive(id);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    cards.current.get(id)?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "end" });
  };

  return (
    <div>
      {/* 제목·편 이동: 사진을 가리지 않게 위에 따로 둔다. PC는 헤더 아래 한 줄로 고정 */}
      <div className="px-[15px] py-4 md:sticky md:top-[calc(var(--wu-topbar-h,36px)+var(--wu-header-h,64px))] md:z-30 md:flex md:h-16 md:items-center md:gap-5 md:border-b md:border-gray-200 md:bg-[#FAFAF8] md:px-6 md:py-0">
        <Link href="/people-preview" className="inline-flex min-h-[44px] shrink-0 items-center text-[13px] text-gray-500">일하는 사람들</Link>
        <div className="min-w-0 md:flex-1">
          <p className="text-[12px] font-bold text-[#E5541B] md:text-[11px]">우리 동네 워커 {volLabel(episode.vol)} · {episode.area}</p>
          <h1 className="mt-1 text-[24px] font-bold leading-tight md:mt-0 md:truncate md:text-[18px]">{episode.title}</h1>
          <p className="mt-2 text-[13px] leading-relaxed text-gray-600 md:hidden">{episode.intro}</p>
        </div>
        {EPISODES_BY_VOL.length > 1 && (
          <nav aria-label="우리 동네 워커 다른 편" className="mt-3 flex gap-2 overflow-x-auto md:mt-0 md:max-w-[50%]">
            {EPISODES_BY_VOL.map((e) => {
              const on = e.slug === episode.slug;
              return (
                <Link
                  key={e.slug}
                  href={`/people-preview/region/${e.slug}`}
                  aria-current={on ? "page" : undefined}
                  className={`flex min-h-[44px] shrink-0 items-center border px-3 text-[13px] font-semibold ${on ? "border-[#303236] bg-[#303236] text-white" : "border-gray-200 bg-white"}`}
                >
                  {volLabel(e.vol)} {e.area}
                </Link>
              );
            })}
          </nav>
        )}
      </div>

      {/* 첫 화면: PC는 좌 지도 · 우 사진이 남은 높이를 꽉 채운다 */}
      <div className="[--view-h:calc(100dvh-var(--wu-topbar-h,36px)-var(--wu-header-h,64px)-4rem)] md:grid md:grid-cols-2 md:items-start">
        {/* 지도: 영역을 꽉 채우도록 정사각 그림을 잘라 보여준다. 핀은 그림과 함께 움직인다. */}
        <div className="sticky top-0 z-20 h-[38dvh] overflow-hidden bg-[#EFEBE2] [container-type:size] md:top-[calc(var(--wu-topbar-h,36px)+var(--wu-header-h,64px)+4rem)] md:col-start-1 md:row-start-1 md:h-[var(--view-h)]">
          <div className="absolute left-1/2 top-1/2 h-[max(100cqw,100cqh)] w-[max(100cqw,100cqh)] -translate-x-1/2 -translate-y-1/2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={episode.mapImage} alt={`${episode.area} 일러스트 지도`} className="absolute inset-0 h-full w-full" />
            {episode.workers.map((w, i) => {
              const on = w.id === active;
              return (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => goTo(w.id)}
                  style={{ left: `${w.pin.x}%`, top: `${w.pin.y}%` }}
                  aria-label={`${i + 1}번 ${w.spot}, ${w.job}`}
                  aria-pressed={on}
                  className={`absolute flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center ${on ? "z-10" : ""}`}
                >
                  <span className={`flex h-8 w-8 items-center justify-center rounded-full border-2 border-white text-[13px] font-bold text-white shadow ${on ? "scale-125 bg-[#E5541B]" : "bg-[#303236]"}`}>
                    {i + 1}
                  </span>
                  {on && (
                    <span className="pointer-events-none absolute top-full whitespace-nowrap bg-white px-2 py-1 text-[11px] font-semibold shadow">{w.spot}</span>
                  )}
                </button>
              );
            })}
          </div>
          <p className="absolute bottom-1 left-2 text-[11px] text-gray-500">실제 도로와 다를 수 있는 일러스트 지도입니다</p>
        </div>

        <ol className="md:col-start-2 md:row-start-1">
          {episode.workers.map((w, i) => (
            <li
              key={w.id}
              data-id={w.id}
              ref={(el) => { if (el) cards.current.set(w.id, el); }}
              className="relative h-[calc(62dvh-64px)] min-h-[320px] scroll-mb-16 border-b-2 border-white md:h-[var(--view-h)] md:scroll-mb-0"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={w.photo} alt={`${episode.area} ${w.job}`} loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/55 to-transparent px-4 pb-4 pt-16 text-white md:px-8 md:pb-8">
                <p className="text-[12px] font-bold">{i + 1} · {w.job} · {w.spot}</p>
                <p className="mt-2 text-[18px] font-semibold leading-snug md:text-[24px]">{w.quote}</p>
                {w.product && (
                  <Link href={w.product.href} className="mt-3 inline-flex min-h-[44px] items-center bg-white px-4 text-[13px] font-semibold text-[#303236]">
                    {w.product.name}
                  </Link>
                )}
              </div>
            </li>
          ))}
        </ol>
      </div>

      {EPISODES_BY_VOL.length > 1 && (
        <div className="mt-12 grid grid-cols-2 gap-3 px-[15px] md:px-[70px]">
          {neighbors.map(({ label, ep }) =>
            ep ? (
              <Link
                key={label}
                href={`/people-preview/region/${ep.slug}`}
                className={`border border-gray-200 bg-white px-4 py-4 hover:border-[#E5541B] ${label === "다음 편" ? "col-start-2 text-right" : "col-start-1"}`}
              >
                <span className="block text-[11px] text-gray-400">{label}</span>
                <span className="block text-[14px] font-semibold">{volLabel(ep.vol)} {ep.area}</span>
              </Link>
            ) : null,
          )}
        </div>
      )}

      <div className="mx-[15px] my-12 border-t border-gray-200 pt-8 text-center md:mx-[70px]">
        <p className="text-[18px] font-bold">매장에서 직접 입어보세요</p>
        <Link href="/store" className="mt-4 inline-flex min-h-[48px] items-center bg-[#E5541B] px-8 text-[14px] font-semibold text-white">
          가까운 매장 찾기
        </Link>
      </div>
    </div>
  );
}
