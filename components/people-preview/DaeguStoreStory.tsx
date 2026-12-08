"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import KakaoMap from "@/components/KakaoMap";
import { type Store } from "@/data/stores";
import { BUKSEONGNO_REAL } from "@/data/people-preview";

type Place = { store: Store; photo: string; scene: string; sign?: { x: number; y: number; color: string; size: number }; alley?: boolean };
const locations = [
  { key: "세븐밸리", file: "seven-valley", sign: { x: 34, y: 59, color: "#D52920", size: 6 } },
  { key: "금호강", file: "geumho", sign: undefined },
  { key: "팔공산", file: "palgong", sign: { x: 46, y: 69, color: "#FFF", size: 6 } },
  { key: "모다아울렛 대구", file: "moda", sign: { x: 48, y: 65, color: "#FFF", size: 6 } },
  { key: "반야월", file: "banyawol", sign: undefined },
  { key: "현풍", file: "hyeonpung", sign: undefined },
];
// 북성로 핀은 골목 대표 지점이며 개별 작업장의 정확한 좌표가 아니다.
const alley: Place =
  { store: { id: -1, name: "북성로 공구골목", address: "대구광역시 중구 북성로 일대", lat: 35.874, lng: 128.590, hours: "", phone: "" }, photo: "/people-preview/map-bukseongno-realistic.webp", scene: "/people-preview/shop-gyeongmun.webp", alley: true };
const cityCenter = { lat: 35.82, lng: 128.575, level: 10 };

export default function DaeguStoreStory({ storeRecords }: { storeRecords: Store[] }) {
  const places: Place[] = [alley, ...locations.flatMap(({ key, file, sign }) => {
    const store = storeRecords.find((s) => s.name.includes(key));
    return store ? [{ store, photo: `/people-preview/daegu-stores/${file}.webp`, scene: `/people-preview/daegu-stores/scene-${file}.webp`, sign }] : [];
  })];
  const [active, setActive] = useState<number | null>(null);
  const [overview, setOverview] = useState(true);
  const [activeSpot, setActiveSpot] = useState(0);
  const cards = useRef(new Map<number, HTMLElement>());
  const manualOverview = useRef(false);
  const current = places.find((p) => p.store.id === active);
  const worker = BUKSEONGNO_REAL.workers[activeSpot];
  const center = overview || !current ? cityCenter : { lat: current.store.lat, lng: current.store.lng, level: current.alley ? 4 : 5 };

  useEffect(() => {
    const onScroll = () => {
      if (manualOverview.current) return;
      if (window.scrollY < 150) return;
      const target = [...cards.current.entries()].map(([id, el]) => ({ id, distance: Math.abs(el.getBoundingClientRect().top - window.innerHeight * 0.42) })).sort((a, b) => a.distance - b.distance)[0];
      if (target) { setActive(target.id); setOverview(false); }
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    const resumeFollow = () => { manualOverview.current = false; };
    window.addEventListener("wheel", resumeFollow, { passive: true });
    window.addEventListener("touchstart", resumeFollow, { passive: true });
    return () => { window.removeEventListener("scroll", onScroll); window.removeEventListener("wheel", resumeFollow); window.removeEventListener("touchstart", resumeFollow); };
  }, []);

  const goTo = (store: Store) => {
    manualOverview.current = false;
    if (store.id === alley.store.id) setActiveSpot(0);
    setActive(store.id);
    setOverview(false);
    cards.current.get(store.id)?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "end" });
  };

  return <div>
    <div className="px-[15px] py-4 md:sticky md:top-[calc(var(--wu-topbar-h,36px)+var(--wu-header-h,64px))] md:z-30 md:flex md:h-16 md:items-center md:gap-5 md:border-b md:border-gray-200 md:bg-[#FAFAF8] md:px-6 md:py-0">
      <Link href="/people-preview" className="inline-flex min-h-[44px] shrink-0 items-center text-[13px] text-gray-500">일하는 사람들</Link>
      <div className="min-w-0 md:flex-1"><p className="text-[12px] font-bold text-[#E5541B] md:text-[11px]">북성로 + 대구 워크업 매장</p><h1 className="mt-1 text-[24px] font-bold leading-tight md:mt-0 md:truncate md:text-[18px]">대구에서 일하고, 워크업을 만나다</h1><p className="mt-2 text-[13px] text-gray-600 md:hidden">지도의 장소를 누르거나 사진을 넘겨 보세요.</p></div>
    </div>
    <div className="[--view-h:calc(100dvh-var(--wu-topbar-h,36px)-var(--wu-header-h,64px)-4rem)] md:grid md:grid-cols-2 md:items-start">
      <div className="sticky top-0 z-20 h-[38dvh] overflow-hidden bg-[#efebe2] [container-type:size] md:top-[calc(var(--wu-topbar-h,36px)+var(--wu-header-h,64px)+4rem)] md:col-start-1 md:row-start-1 md:h-[var(--view-h)]">
        <KakaoMap stores={places.filter((p) => !p.alley).map((p) => p.store)} featuredStores={[alley.store]} center={center} selectedStore={overview ? null : current?.store ?? null} onStoreSelect={goTo} onClusterSelect={(group) => group[0] && goTo(group[0])} />
        {overview && <p className="pointer-events-none absolute bottom-2 left-2 z-10 bg-white/95 px-2 py-1 text-[11px] text-gray-600 shadow">북성로 1곳 · 워크업 매장 6곳</p>}
        {!overview && current && <div className="absolute inset-0 z-10 overflow-hidden bg-[#efebe2]">
          <div className="absolute left-1/2 top-1/2 h-[max(100cqw,100cqh)] w-[max(100cqw,100cqh)] -translate-x-1/2 -translate-y-1/2 [container-type:size]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={current.alley ? worker.scene : current.scene} alt={`${current.alley ? worker.spot : current.store.name} 근접 일러스트`} className="absolute inset-0 h-full w-full" />
            {current.sign && <span aria-label="workup 간판" className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 whitespace-nowrap font-black italic leading-none [text-shadow:1px_2px_3px_#0008]" style={{ left: `${current.sign.x}%`, top: `${current.sign.y}%`, color: current.sign.color, fontSize: `${current.sign.size}cqw` }}>workup</span>}
            {current.alley && worker.signs?.map((sign, index) => <span key={index} aria-hidden className={`absolute whitespace-nowrap font-extrabold leading-none ${sign.vertical ? "[text-orientation:upright] [writing-mode:vertical-rl]" : ""}`} style={{ left: `${sign.x}%`, top: `${sign.y}%`, fontSize: `${sign.size}cqw`, color: sign.color, transform: `translate(-50%, -50%) skewY(${sign.skew}deg)` }}>{sign.text}</span>)}
          </div>
          <p className="absolute left-2 top-2 max-w-[60%] bg-white px-3 py-2 text-[13px] font-semibold shadow">{current.alley ? `${activeSpot + 1} · ${worker.spot}` : current.store.name}</p>
          <p className="pointer-events-none absolute bottom-1 right-2 bg-white/85 px-1.5 text-[10px] text-gray-600">실제 모습과 다를 수 있는 연출 이미지</p>
        </div>}
        <button type="button" onClick={() => { manualOverview.current = true; setOverview(true); setActive(null); }} className="absolute right-2 top-2 z-20 min-h-[44px] border border-gray-200 bg-white px-3 text-[13px] font-semibold shadow">전체 지도</button>
      </div>
      <ol className="md:col-start-2 md:row-start-1">
        {places.map(({ store, photo, alley }, i) => <li key={store.id} ref={(el) => { if (el) cards.current.set(store.id, el); }} className="relative h-[calc(62dvh-64px)] min-h-[320px] scroll-mb-16 border-b-2 border-white md:h-[var(--view-h)] md:scroll-mb-0">
          {alley ? <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={photo} alt="북성로 프로젝트 지도 연출" loading="eager" className="absolute inset-0 h-full w-full object-cover" />
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/65 to-transparent px-4 pb-4 pt-24 text-white md:px-8 md:pb-8"><p className="text-xs font-bold">일하는 사람은 멋있다 · 북성로 프로젝트</p><h2 className="mt-2 text-2xl font-bold">북성로 공구골목</h2><p className="mt-2 text-sm">촬영한 업체 5곳</p><div className="mt-3 grid grid-cols-2 gap-2">{BUKSEONGNO_REAL.workers.map((spot, index) => <button key={spot.id} type="button" aria-pressed={active === -1 && activeSpot === index && !overview} onClick={() => { manualOverview.current = false; setActive(-1); setActiveSpot(index); setOverview(false); }} className={`min-h-[44px] px-3 py-2 text-left text-[12px] font-semibold ${active === -1 && activeSpot === index && !overview ? "bg-[#177C86] text-white" : "bg-white/95 text-[#303236]"}`}>{index + 1}. {spot.spot}</button>)}</div></div>
          </> : <div className="flex h-full flex-col justify-center bg-[#F5F3EE] px-6 py-8 md:px-12">
            <p className="text-xs font-bold tracking-wide text-[#E5541B]">WORKUP STORE · {i} / {places.length - 1}</p>
            <h2 className="mt-4 text-[26px] font-bold leading-tight md:text-[34px]">{store.name}</h2>
            <div className="mt-6 border-y border-gray-300 py-5 text-sm md:text-base">
              <p className="text-xs font-semibold text-gray-500">주소</p><p className="mt-1 leading-relaxed">{store.address}</p>
              {store.hours && <><p className="mt-5 text-xs font-semibold text-gray-500">영업시간</p><p className="mt-1">{store.hours}</p></>}
              {store.phone && !store.phone.includes("000-0000") && <><p className="mt-5 text-xs font-semibold text-gray-500">전화</p><a className="mt-1 block underline underline-offset-2" href={`tel:${store.phone}`}>{store.phone}</a></>}
            </div>
            <div className="mt-6 flex flex-wrap gap-2">
              <a href={`https://map.naver.com/p/search/${encodeURIComponent(store.name)}`} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[44px] items-center bg-[#03C75A] px-4 text-sm font-semibold text-white">네이버 지도에서 보기 ↗</a>
              <a href={`https://map.naver.com/p/directions/-/${store.lng},${store.lat},${encodeURIComponent(store.name)}/-/car`} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[44px] items-center border border-gray-400 px-4 text-sm font-semibold">길찾기 ↗</a>
            </div>
            <p className="mt-4 text-xs text-gray-500">매장 정보는 WORKUP 매장 목록 기준이며, 최신 정보는 네이버 지도에서 확인하세요.</p>
          </div>}
        </li>)}
      </ol>
    </div>
  </div>;
}
