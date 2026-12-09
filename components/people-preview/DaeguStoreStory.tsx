"use client";
import Image from "next/image";
import { type CSSProperties, useEffect, useRef, useState } from "react";
import KakaoMap from "@/components/KakaoMap";
import { type Store } from "@/data/stores";
import { BUKSEONGNO_REAL } from "@/data/people-preview";

const alley: Store = { id: -1, name: "북성로 공구골목", address: "대구광역시 중구 북성로 일대", lat: 35.874, lng: 128.590, hours: "", phone: "" };
const labelOffsets = [{ x: 18, y: -28 }, { x: -18, y: -28 }, { x: 25, y: -24 }, { x: -25, y: -35 }, { x: -20, y: -60 }];
const mobileLabelOffsets = [{ x: 18, y: -28 }, { x: 30, y: -28 }, { x: 25, y: 12 }, { x: -25, y: -35 }, { x: -20, y: -24 }];
// 연출 지도에서 각 촬영 업체 건물 지붕의 위쪽 모서리.
const roofAnchors = [{ x: 21, y: 63 }, { x: 42, y: 52 }, { x: 72, y: 38 }, { x: 72, y: 30 }, { x: 88, y: 35 }];
const stories = [
  { spot: "선일포금", person: "김학찬", pin: 3, image: "gom00642", title: "일하는 사람의 얼굴", copy: "작업장 안의 작은 움직임에도 하루의 무게가 담겨 있다. 우리는 그 자연스러운 순간을 기록한다." },
  { spot: "경문보링", person: "이병문", pin: 0, image: "gom00749", title: "손에 남은 기술", copy: "세월의 흔적이 남은 공구와 작업대. 오래 이어온 일에는 말보다 선명한 이야기가 있다." },
  { spot: "옥천정밀기어", person: "권영옥", pin: 4, image: "gom00593", title: "오래 지켜온 일의 자리", copy: "낡은 기계와 익숙한 손길이 함께 있는 작업장. 북성로의 시간은 이곳에서 오늘도 천천히 흐른다." },
  { spot: "경우기계상사", person: "김욱동", pin: 1, image: "gom00788", title: "북성로에서 이어온 하루", copy: "가게를 채운 기계와 부품 사이에서 자신의 자리를 지켜온 사람. 그 일상의 모습이 북성로를 만든다." },
  { spot: "대량아이앤에스", person: "최우석", pin: 2, image: "gom00528", title: "손끝에 쌓인 시간", copy: "매일 같은 자리에서 도구를 다루고, 오늘의 일을 이어간다. 반복되는 하루 속에 자신만의 기술이 쌓인다." },
] as const;
const allStoryPhotos = [
  ["선일포금", "gom00642", "gom00626", "gom00680"],
  ["경문보링-v2", "gom00749", "gom00719", "gom00748"],
  ["옥천정밀기어", "gom00593", "gom00534", "gom00579"],
  ["경우기계상사", "gom00788", "gom00781", "gom00831"],
  ["대량아이엔에스", "gom00528", "gom00495", "gom00530"],
];
// 가로 사진은 모바일의 세로 화면에서 인물이 잘리므로 모바일에서는 노출하지 않는다.
const landscapePhotos = new Set(["gom00642", "gom00593", "gom00788", "gom00528"]);
// 모바일 대구 지도: 지점이 몰려 있어 라벨을 좌표에서 떨어뜨려 배치한다.
const mobileStoreCallouts = [
  { key: "세븐밸리", label: "대구세븐밸리점", x: -35, y: -14 },
  { key: "팔공산", label: "대구팔공산점", x: 45, y: -18 },
  { key: "금호강", label: "대구금호강점", x: -65, y: 2 },
  { key: "반야월", label: "대구반야월점", x: 50, y: 4 },
  { key: "모다아울렛 대구", label: "모다아울렛 대구점", x: -70, y: 16 },
  { key: "현풍", label: "대구현풍점", x: 52, y: 8 },
];
const storeScenes = [
  { key: "세븐밸리", image: "scene-seven-valley-v4.webp" },
  { key: "금호강", image: "scene-geumho.webp" },
  { key: "팔공산", image: "scene-palgong-v2.webp" },
  { key: "모다아울렛 대구", image: "scene-moda-v3.webp" },
  { key: "반야월", image: "scene-banyawol-v5.webp" },
  { key: "현풍", image: "scene-hyeonpung.webp" },
];

export default function DaeguStoreStory({ storeRecords }: { storeRecords: Store[] }) {
  const stores = ["세븐밸리", "금호강", "팔공산", "모다아울렛 대구", "반야월", "현풍"].flatMap((key) => {
    const store = storeRecords.find((item) => item.name.includes(key)); return store ? [store] : [];
  });
  const [city, setCity] = useState(false);
  const [selectedStore, setSelectedStore] = useState<Store | null>(null);
  const [cityZoom, setCityZoom] = useState(9);
  const [activeStory, setActiveStory] = useState<number | null>(null);
  const [mobilePage, setMobilePage] = useState(-1);
  const [photoStep, setPhotoStep] = useState(0);
  const [mobile, setMobile] = useState(false);
  const [showStoryList, setShowStoryList] = useState(false);
  const [galleryIndex, setGalleryIndex] = useState(0);
  const galleryDragX = useRef<number | null>(null);
  const pageDragX = useRef<number | null>(null);
  const sections = useRef(new Map<number, HTMLElement>());
  const currentStory = useRef<number | null>(null);
  const pinnedCity = useRef(false);
  const center = city ? selectedStore ? { lat: selectedStore.lat, lng: selectedStore.lng, level: 5 } : { lat: mobile ? 35.816 : 35.82, lng: 128.59, level: mobile ? 11 : 9 } : { lat: alley.lat, lng: alley.lng, level: 4 };
  const storyPhotos = mobile ? allStoryPhotos.map((photos) => photos.filter((photo) => !landscapePhotos.has(photo))) : allStoryPhotos;
  const galleryPhotos = storyPhotos.flatMap((photos, storyIndex) => photos.map((photo, photoIndex) => ({ photo, storyIndex, photoIndex })));
  const galleryCurrent = galleryPhotos[galleryIndex];
  const selectedStoreScene = selectedStore && storeScenes.find(({ key }) => selectedStore.name.includes(key))?.image;

  useEffect(() => {
    const media = window.matchMedia("(max-width: 767px)");
    const update = () => setMobile(media.matches); update();
    media.addEventListener("change", update); return () => media.removeEventListener("change", update);
  }, []);
  useEffect(() => {
    if (activeStory === null || mobile) return;
    const timer = window.setInterval(() => setPhotoStep((step) => (step + 1) % storyPhotos[activeStory].length), 5200);
    return () => window.clearInterval(timer);
  }, [activeStory, mobile]);
  useEffect(() => {
    if (!showStoryList) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setShowStoryList(false);
      if (event.key === "ArrowRight") setGalleryIndex((index) => (index + 1) % galleryPhotos.length);
      if (event.key === "ArrowLeft") setGalleryIndex((index) => (index - 1 + galleryPhotos.length) % galleryPhotos.length);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [showStoryList]);
  useEffect(() => {
    const onScroll = () => {
      if (window.matchMedia("(max-width: 767px)").matches) return;
      if (pinnedCity.current) return;
      const probe = window.innerHeight * .4;
      const visible = [...sections.current.entries()].map(([id, node]) => ({ id, rect: node.getBoundingClientRect() }));
      const nearest = visible.find(({ rect }) => rect.top <= probe && rect.bottom > probe) ?? visible.sort((a, b) => Math.abs((a.rect.top + a.rect.bottom) / 2 - probe) - Math.abs((b.rect.top + b.rect.bottom) / 2 - probe))[0];
      if (nearest) { const next = nearest.id < 0 ? null : nearest.id; if (currentStory.current !== next) { currentStory.current = next; setPhotoStep(0); setActiveStory(next); } setCity(false); setSelectedStore(null); }
    };
    const resume = () => { pinnedCity.current = false; };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("wheel", resume, { passive: true });
    window.addEventListener("touchstart", resume, { passive: true });
    return () => { window.removeEventListener("scroll", onScroll); window.removeEventListener("wheel", resume); window.removeEventListener("touchstart", resume); };
  }, []);
  // 모바일은 지도를 접은 상태로 시작한다.
  const [mapOpen, setMapOpen] = useState(false);
  const selectStory = (index: number) => {
    pinnedCity.current = false; currentStory.current = index; setCity(false); setSelectedStore(null); setPhotoStep(0); setActiveStory(index);
    if (mobile) { setMobilePage(galleryPhotos.findIndex((photo) => photo.storyIndex === index)); window.scrollTo({ top: 0, behavior: "smooth" }); return; }
    sections.current.get(index)?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
  };
  const turnMobilePage = (next: number) => {
    const page = Math.max(-1, Math.min(galleryPhotos.length - 1, next));
    const photo = page < 0 ? null : galleryPhotos[page];
    setMobilePage(page);
    setActiveStory(photo?.storyIndex ?? null);
    setPhotoStep(photo?.photoIndex ?? 0);
    currentStory.current = photo?.storyIndex ?? null;
    pinnedCity.current = false;
    setCity(false);
    setSelectedStore(null);
  };
  return <div>
    <div className="relative [--view-h:calc(100dvh-var(--wu-topbar-h,36px)-var(--wu-header-h,64px))] md:grid md:grid-cols-2 md:items-start" style={{ "--mobile-map-h": "max(29dvh, 240px)" } as CSSProperties}>
      <button type="button" onClick={() => setMapOpen((open) => !open)} aria-expanded={mapOpen} className="sticky top-0 z-40 flex h-11 w-full items-center justify-between border-b border-[#d4c3a3]/50 bg-[#252823] px-4 text-[10px] font-bold tracking-[0.18em] text-[#f5ead4] md:hidden"><span>STREET PROJECT 01. 대구 북성로</span><span className="tracking-normal text-[#dba275]">{mapOpen ? "지도 접기" : "지도 펼치기"}</span></button>
      <div className={`relative z-20 h-[var(--mobile-map-h)] overflow-hidden bg-[#efebe2] [container-type:size] md:sticky md:top-[calc(var(--wu-topbar-h,36px)+var(--wu-header-h,64px))] md:col-start-1 md:row-start-1 md:h-[var(--view-h)] ${mapOpen ? "" : "max-md:invisible max-md:absolute max-md:w-full"}`}>
        <div className="absolute inset-0"><KakaoMap stores={stores} showNameMarkers callouts={mobile ? mobileStoreCallouts : undefined} center={center} selectedStore={selectedStore} onZoomChange={setCityZoom} onStoreSelect={(store) => { pinnedCity.current = true; setCity(true); setSelectedStore(store); }} onClusterSelect={(group) => { if (group[0]) { pinnedCity.current = true; setCity(true); setSelectedStore(group[0]); } }} /></div>
        {!city && <div className="absolute inset-0 z-10 overflow-hidden bg-[#efebe2]">
          <div className="absolute left-1/2 top-[calc(50%+26px)] h-[max(100cqw,100cqh)] w-[max(100cqw,100cqh)] -translate-x-1/2 -translate-y-1/2 [container-type:size] md:top-1/2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={BUKSEONGNO_REAL.mapImage} alt="북성로 촬영 업체 지도" className="absolute inset-0 h-full w-full" />
            {BUKSEONGNO_REAL.workers.map((spot, index) => {
              const offset = (mobile ? mobileLabelOffsets : labelOffsets)[index];
              const selected = activeStory !== null && stories[activeStory]?.pin === index;
              return <div key={spot.id} className="pointer-events-none absolute z-10" style={{ left: `${roofAnchors[index].x}%`, top: `${roofAnchors[index].y}%` }}>
                <svg aria-hidden className="absolute left-0 top-0 overflow-visible drop-shadow-[0_1px_2px_#000]" width="1" height="1"><path d={`M 0 0 L ${offset.x} ${offset.y}`} fill="none" stroke="#f3eee3" strokeWidth="1.5" /><circle cx="0" cy="0" r="2.5" fill="#f3eee3" stroke="#202621" strokeWidth="1" /></svg>
                <button type="button" onClick={() => { const indexOfStory = stories.findIndex((story) => story.pin === index); if (indexOfStory >= 0) selectStory(indexOfStory); }} aria-label={`${spot.spot} 사진 보기`} aria-pressed={selected} className={`pointer-events-auto absolute rounded-[2px] border px-1.5 py-1 text-[8px] leading-none shadow-[0_2px_9px_#0009] before:absolute before:-inset-2 md:px-2 md:py-1.5 md:text-[10px] md:before:hidden focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f5ead4] ${selected ? "border-[#eee3ca] ring-1 ring-[#34443b] font-black text-[#1b2823] shadow-[inset_0_1px_0_#ffffff55,0_2px_8px_#0009]" : "border-[#e4d5bc] bg-[#17221e] font-extrabold text-[#fffaf0] hover:bg-[#26362e]"}`} style={{ left: offset.x, top: offset.y, transform: "translate(-50%, -100%)", backgroundImage: selected ? "repeating-linear-gradient(0deg, #ffffff0a 0px, #ffffff0a 1px, #26332c08 2px, #26332c08 3px), linear-gradient(110deg, #a0aaa2 0%, #c2c9c1 48%, #a5afa6 100%)" : undefined }}><span className="whitespace-nowrap">{spot.spot}</span></button>
              </div>;
            })}
          </div>
          <p className="pointer-events-none absolute bottom-1 right-1 bg-[#17211e]/60 px-1 py-0.5 text-[7px] leading-none text-[#f5f0e5]/85">북성로 현장 기반 재구성 지도</p>
        </div>}
        {city && selectedStore && cityZoom < 8 && <div className="absolute bottom-2 left-2 z-10 w-[min(210px,calc(100%-1rem))] overflow-hidden border border-[#d2c9b9] bg-[#252823]/95 text-[#f5ead4] shadow-lg md:bottom-4 md:left-4 md:w-[min(340px,calc(100%-2rem))]">
          {selectedStoreScene && <div className="relative aspect-[16/10] w-full bg-[#171b19]"><Image src={`/people-preview/daegu-stores/${selectedStoreScene}`} alt={`${selectedStore.name} 3D 연출 이미지`} fill sizes="(max-width: 767px) 230px, 340px" className="object-cover" /></div>}
          <button type="button" onClick={() => setSelectedStore(null)} aria-label="매장 정보 닫기" className="absolute right-1 top-1 z-10 flex h-8 w-8 items-center justify-center text-[26px] font-light leading-none text-white drop-shadow-[0_1px_3px_#000] hover:opacity-70">×</button>
          <div className="p-2 md:p-4"><p className="text-[10px] tracking-[0.2em] max-md:hidden text-[#dba275]">WORKUP DAEGU</p><p className="text-[11px] font-bold md:mt-2 md:text-sm">{selectedStore.name.replace(/^워크업s*/, "")}</p><p className="mt-0.5 text-[9px] leading-snug md:mt-1 md:text-xs">{selectedStore.address}</p><a className="mt-1 inline-block border-b border-[#dba275] py-0.5 text-[10px] md:mt-3 md:pt-0 md:pb-1 md:text-xs" href={`https://map.naver.com/p/search/${encodeURIComponent(selectedStore.name)}`} target="_blank" rel="noopener noreferrer">네이버 지도에서 보기 ↗</a></div>
        </div>}
        <button type="button" onClick={() => { pinnedCity.current = !city; setCity(!city); setSelectedStore(null); }} className="mobile-map-switch absolute left-2 top-2 z-20 min-h-[28px] border border-[#d4c3a3]/70 bg-[#252823]/90 px-2 py-1 text-[8px] font-bold tracking-[0.08em] text-[#f5ead4] transition-colors hover:bg-[#343a32] md:left-auto md:right-2 md:min-h-[32px] md:px-2.5 md:py-1.5 md:text-[9px]">{city ? "STREET PROJECT ↖" : "WORKUP IN DAEGU ↗"}</button>
      </div>
      <ol className="relative md:col-start-2 md:row-start-1" onTouchStart={(event) => { pageDragX.current = event.touches[0]?.clientX ?? null; }} onTouchEnd={(event) => { if (!mobile || pageDragX.current === null) return; const distance = event.changedTouches[0]?.clientX - pageDragX.current; pageDragX.current = null; if (Math.abs(distance) > 55) turnMobilePage(mobilePage + (distance < 0 ? 1 : -1)); }}>
        <li ref={(node) => { if (node) sections.current.set(-1, node); }} className={`mobile-story-page relative h-[min(133.34vw,calc(100dvh-var(--wu-header-h,64px)-44px-var(--wu-bottom-nav-h,64px)))] overflow-hidden md:h-[var(--view-h)] ${mobilePage !== -1 ? "hidden md:block" : ""}`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <picture><source media="(max-width: 767px)" srcSet="/people-preview/bukseongno-stories/경우기계상사.webp" /><img src="/people-preview/bukseongno-stories/gom00788.webp" alt="경우기계상사 김욱동님과 작업장" loading="eager" className="absolute inset-0 h-full w-full object-cover object-[50%_30%] md:scale-[1.6] md:object-[52%_100%]" /></picture>
          <div className="pointer-events-none absolute inset-0 bg-[#d9ddd3]/[0.09] mix-blend-screen" />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/40 to-transparent px-5 pb-6 pt-32 text-white md:px-9 md:pb-10"><span className="mb-4 block h-px w-10 bg-[#dba275]" /><p className="text-[8px] font-bold tracking-[0.18em] text-[#e1c9a7] md:text-[10px] md:tracking-[0.22em]">STREET PROJECT 01. 대구 북성로</p><h2 className="mt-2 font-['KoPubWorld_Batang'] text-[22px] leading-tight tracking-[-0.06em] md:text-[38px]">일하는 사람은 멋있다.</h2><p className="mt-2 max-w-md font-['KoPubWorld_Batang'] text-[10px] font-light md:mt-3 md:text-[12px] leading-[1.6] tracking-[-0.02em]">대구 북성로에서 자신의 자리를 지켜온 사람들.<br />그들의 일과 일터를 기록합니다.</p></div>
          <button type="button" onClick={() => { setGalleryIndex(0); setShowStoryList(true); }} className="absolute right-2 top-2 hidden min-h-[32px] border border-[#d4c3a3]/70 bg-[#252823]/90 px-2.5 py-1.5 text-[9px] font-bold tracking-[0.08em] text-[#f5ead4] shadow transition-colors hover:bg-[#343a32] md:block">STREET PROJECT PHOTO ↗</button>
          <button type="button" onClick={() => selectStory(0)} aria-label="다음 이야기로 스크롤" className="absolute bottom-6 right-7 hidden h-16 w-11 items-center justify-center text-white/90 transition-colors hover:text-white md:flex"><svg aria-hidden="true" width="34" height="58" viewBox="0 0 48 80" fill="none"><rect x="10" y="4" width="28" height="47" rx="14" stroke="currentColor" strokeWidth="1.8" /><path className="scroll-wheel" d="M24 14v7" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" /><path d="m13 63 11 10 11-10" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg></button>
        </li>
        {stories.map((story, index) => <li key={story.image} ref={(node) => { if (node) sections.current.set(index, node); }} className={`mobile-story-page relative h-[min(133.34vw,calc(100dvh-var(--wu-header-h,64px)-44px-var(--wu-bottom-nav-h,64px)))] scroll-mb-16 overflow-hidden bg-[#171b19] md:h-[var(--view-h)] md:scroll-mb-0 ${galleryPhotos[mobilePage]?.storyIndex !== index ? "hidden md:block" : ""}`}>
          {storyPhotos[index].map((photo, photoIndex) => <div key={photo} className={`story-photo-frame absolute inset-0 transition-opacity duration-300 ease-in-out md:duration-[1800ms] ${photoIndex === (activeStory === index ? photoStep : 0) ? "opacity-100" : "opacity-0"}`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/people-preview/bukseongno-stories/${photo}.webp`} alt={`${story.person} ${story.pin === null ? "인물 사진" : `${story.spot} 작업장 사진`} ${photoIndex + 1}`} loading="lazy" className="h-full w-full object-cover object-center" />
          </div>)}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[58%] bg-gradient-to-t from-black/90 via-black/55 to-transparent" />
          <div className="absolute right-2 top-4 text-[8px] font-bold tracking-[0.07em] text-white drop-shadow-[0_1px_3px_#000] md:hidden">STREET PROJECT 01. 대구 북성로</div>
          <div className="absolute right-7 top-5 hidden text-[10px] font-bold tracking-[0.2em] text-white drop-shadow-[0_1px_3px_#000] md:block">STREET PROJECT 01. 대구 북성로</div>
          <div className="absolute bottom-0 left-0 right-0 px-5 pb-5 text-white md:px-9 md:pb-10"><p className="text-[8px] font-bold tracking-[0.1em] text-[#d9e7ce] md:text-[11px] md:tracking-[0.13em]">{story.pin === null ? "베트남 모델" : story.spot} · {story.person}님</p><h2 className="mt-1.5 font-['KoPubWorld_Batang'] text-[18px] leading-tight tracking-[-0.06em] md:mt-2 md:text-[32px]">{story.title}</h2><p className="mt-2 max-w-[32rem] font-['KoPubWorld_Batang'] text-[10px] font-light leading-[1.5] tracking-[-0.02em] md:mt-3 md:text-[13px] md:leading-[1.65]">{story.copy.split(/(?<=\.)\s+/).map((sentence) => <span key={sentence} className="block">{sentence}</span>)}</p></div>
        </li>)}
        <li role="presentation" className="pointer-events-none absolute inset-0 z-20 flex items-center justify-between px-2 md:hidden">
          {mobilePage > -1 ? <button key={`previous-${mobilePage}`} type="button" onClick={() => turnMobilePage(mobilePage - 1)} aria-label="이전 이야기" className="mobile-page-arrow pointer-events-auto flex h-14 w-12 items-center justify-center text-white opacity-70 drop-shadow-[0_2px_4px_#000] hover:opacity-100"><svg aria-hidden="true" width="28" height="42" viewBox="0 0 28 42" fill="none"><path d="M20 4 8 21l12 17" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg></button> : <span className="w-12" />}
          {mobilePage < galleryPhotos.length - 1 && <button key={`next-${mobilePage}`} type="button" onClick={() => turnMobilePage(mobilePage + 1)} aria-label="다음 이야기" className="mobile-page-arrow pointer-events-auto flex h-14 w-12 items-center justify-center text-white opacity-70 drop-shadow-[0_2px_4px_#000] hover:opacity-100"><svg aria-hidden="true" width="28" height="42" viewBox="0 0 28 42" fill="none"><path d="m8 4 12 17L8 38" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg></button>}
        </li>
      </ol>
    </div>
    {showStoryList && <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/85 px-3 py-5 md:px-8" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setShowStoryList(false); }}>
      <div role="dialog" aria-modal="true" aria-labelledby="street-photo-gallery-title" className="flex h-[min(90dvh,820px)] w-full max-w-5xl flex-col border border-[#8d8c79] bg-[#171c19] text-[#f3ecdc] shadow-2xl">
        <div className="flex shrink-0 items-center justify-between gap-4 px-4 py-3 md:px-6"><div><p className="text-[9px] font-bold tracking-[0.2em] text-[#dba275]">STREET PROJECT 01</p><h2 id="street-photo-gallery-title" className="mt-1 text-sm font-semibold">북성로 사진</h2></div><button type="button" onClick={() => setShowStoryList(false)} aria-label="사진 닫기" className="flex h-9 w-9 items-center justify-center border border-[#8d8c79] text-xl">×</button></div>
        <div className="relative min-h-0 flex-1 overflow-hidden bg-[#0b0e0c] [touch-action:pan-y]" style={{ height: "min(55dvh, 580px)" }} onPointerDown={(event) => { galleryDragX.current = event.clientX; }} onPointerUp={(event) => { if (galleryDragX.current === null) return; const distance = event.clientX - galleryDragX.current; galleryDragX.current = null; if (Math.abs(distance) > 45) setGalleryIndex((index) => (index + (distance < 0 ? 1 : galleryPhotos.length - 1)) % galleryPhotos.length); }} onPointerCancel={() => { galleryDragX.current = null; }}>
          <Image key={galleryCurrent.photo} src={`/people-preview/bukseongno-stories/${galleryCurrent.photo}.webp`} alt={`${stories[galleryCurrent.storyIndex].person}님 사진 ${galleryCurrent.photoIndex + 1}`} fill unoptimized sizes="(min-width: 768px) 1024px, 100vw" className="object-contain" />
          <button type="button" onClick={() => setGalleryIndex((index) => (index - 1 + galleryPhotos.length) % galleryPhotos.length)} aria-label="이전 사진" className="absolute left-2 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center border border-white/60 bg-[#171c19]/75 text-2xl text-white md:left-4">‹</button>
          <button type="button" onClick={() => setGalleryIndex((index) => (index + 1) % galleryPhotos.length)} aria-label="다음 사진" className="absolute right-2 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center border border-white/60 bg-[#171c19]/75 text-2xl text-white md:right-4">›</button>
        </div>
        <div className="gallery-thumbnails flex shrink-0 gap-2 overflow-x-auto border-t border-[#53594e] bg-[#111613] px-3 py-2 md:px-5" aria-label="프로젝트 사진 썸네일">
          {galleryPhotos.map(({ photo, storyIndex, photoIndex }, index) => <button key={photo} type="button" onClick={() => setGalleryIndex(index)} aria-label={`${stories[storyIndex].spot} 사진 ${photoIndex + 1} 보기`} aria-current={galleryIndex === index ? "true" : undefined} className={`relative h-16 w-16 shrink-0 overflow-hidden border-2 transition-opacity hover:opacity-100 ${galleryIndex === index ? "border-[#dba275] opacity-100" : "border-transparent opacity-60"} ${photoIndex === 0 && index > 0 ? "ml-2" : ""}`}><Image src={`/people-preview/bukseongno-stories/${photo}.webp`} alt="" fill sizes="64px" className="object-cover" /></button>)}
        </div>
        <div className="flex shrink-0 items-center justify-between gap-3 px-4 py-3 md:px-6"><div className="min-w-0"><p className="text-[10px] tracking-[0.14em] text-[#dba275]">{String(galleryIndex + 1).padStart(2, "0")} / {String(galleryPhotos.length).padStart(2, "0")}</p><p className="mt-1 truncate text-sm font-semibold">{galleryCurrent.storyIndex === 5 ? "베트남 모델" : stories[galleryCurrent.storyIndex].spot} · {stories[galleryCurrent.storyIndex].person}님</p></div><button type="button" onClick={() => { setShowStoryList(false); selectStory(galleryCurrent.storyIndex); }} className="shrink-0 border-b border-[#dba275] pb-1 text-[11px] font-semibold">이야기 보기 ↗</button></div>
      </div>
    </div>}
    <style jsx global>{`@font-face { font-family: "KoPubWorld Batang"; src: url('/people-preview/fonts/KoPubWorld-Batang-Light.woff2') format('woff2'); font-weight: 300; font-style: normal; font-display: swap; } @font-face { font-family: "KoPubWorld Batang"; src: url('/people-preview/fonts/KoPubWorld-Batang-Medium.woff2') format('woff2'); font-weight: 400; font-style: normal; font-display: swap; } .gallery-thumbnails { scrollbar-width: none; } .gallery-thumbnails::-webkit-scrollbar { display: none; } @keyframes scroll-wheel-move { 0%, 100% { opacity: .55; transform: translateY(-2px); } 55% { opacity: 1; transform: translateY(5px); } } .scroll-wheel { animation: scroll-wheel-move 2.2s ease-in-out infinite; } @keyframes map-switch-edge { 0%, 100% { box-shadow: 0 0 0 1px #d4c3a355; } 50% { box-shadow: 0 0 0 1px #f0d6a6, 0 0 0 3px #f0d6a622; } } @keyframes mobile-arrow-hint { 0%, 35%, 70%, 100% { opacity: .7; } 18%, 53% { opacity: 1; } } .mobile-page-arrow { animation: mobile-arrow-hint 1.25s ease-out 1; } @media (max-width: 767px) { .mobile-map-switch { animation: map-switch-edge 2.8s ease-in-out infinite; } } @media (prefers-reduced-motion: reduce) { .scroll-wheel, .mobile-map-switch, .mobile-page-arrow { animation: none !important; } .story-photo-frame { transition: none !important; } }`}</style>
  </div>;
}
