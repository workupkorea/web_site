"use client";
import { useEffect, useRef, useState } from "react";
import { type Store, isNewStore } from "@/data/stores";
import { isGoldPromoActive } from "@/lib/gold-promo";

declare global {
  // 카카오 맵 SDK는 런타임 스크립트로 로드되어 별도 타입 패키지가 없다.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  interface Window { kakao: any; }
}

interface Props {
  stores: Store[];
  showNameMarkers?: boolean;
  /** 좁은 지도용: 매장명에 key가 포함되면 좌표에서 (x, y)px 떨어진 짧은 라벨을 선으로 잇는다. */
  callouts?: { key: string; label: string; x: number; y: number }[];
  featuredStores?: Store[];
  center: { lat: number; lng: number; level: number };
  selectedStore: Store | null;
  userCoords?: { lat: number; lng: number } | null;
  onStoreSelect?: (store: Store) => void;
  onClusterSelect?: (stores: Store[]) => void;
  onZoomChange?: (level: number) => void;
}

// ── 신규오픈 뱃지 (등록 후 2개월, 기준은 isNewStore) ─────────────────────────
function NewBadge() {
  return (
    <span style={{
      // 주황(선택)·어두운(비선택) 마커 어디서도 구분되도록 노란 배경 + 진한 글자, 마커 위쪽으로 살짝 띄움
      position: "absolute", top: -12, right: -14, zIndex: 1,
      padding: "1px 5px", borderRadius: 8, fontSize: 9, fontWeight: 800, lineHeight: 1.4,
      background: "#FFD21F", color: "#303236", whiteSpace: "nowrap",
      boxShadow: "0 1px 4px rgba(0,0,0,0.3)",
    }}>NEW</span>
  );
}

// ── 커피·금 아이콘 (SVG 인라인, 애니메이션은 globals.css .mk-*) ──────────────
function CoffeeIcon({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" style={{ overflow: "visible" }}>
      {["", "mk-steam2", "mk-steam3"].map((d, i) => (
        <path key={i} className={`mk-steam ${d}`} d={`M${8 + i * 4} 8c-1-1.2 1-2 0-3.5`} stroke="#8A8A85" strokeWidth="1.5" strokeLinecap="round" fill="none" />
      ))}
      <path d="M5 10h11v5a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4z" fill="#6F4E37" />
      <path d="M16 11.5h1.4a2.2 2.2 0 0 1 0 4.4H16" stroke="#6F4E37" strokeWidth="1.8" fill="none" />
      <rect x="3" y="20" width="15" height="1.8" rx=".9" fill="#B08968" />
    </svg>
  );
}

function GoldIcon({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" style={{ overflow: "visible" }}>
      <g className="mk-bob">
        <polygon points="3,19 7,11 17,11 21,19" fill="#F2B705" stroke="#B8860B" strokeWidth="1" strokeLinejoin="round" />
        <polygon points="7,11 17,11 16,14 8,14" fill="#FFD54A" />
      </g>
      <path className="mk-spark" d="M20 3l1 2.4 2.4 1-2.4 1-1 2.4-1-2.4-2.4-1 2.4-1z" fill="#FFD54A" stroke="#B8860B" strokeWidth=".6" />
    </svg>
  );
}

// 면(face) 공통 스타일: 원 안에 겹쳐 놓고 rotateY로 번갈아 보여줌
const faceStyle: React.CSSProperties = {
  position: "absolute", inset: 0, borderRadius: "50%",
  display: "flex", alignItems: "center", justifyContent: "center",
};

// ── 카드 마커 (레벨 ≤ 8) ───────────────────────────────
function CardMarker({ name, selected, isNew }: { name: string; selected: boolean; isNew?: boolean }) {
  const promo = isGoldPromoActive();
  return (
    <div style={{ display: "inline-flex", flexDirection: "column", alignItems: "center", transform: "translateX(-50%)", cursor: "pointer", position: "relative" }}>
      {isNew && <NewBadge />}
      <div style={{
        padding: "5px 9px", borderRadius: "4px", fontSize: "11px", fontWeight: 700,
        whiteSpace: "nowrap", lineHeight: 1.4,
        background: selected ? "#E5541B" : "#303236",
        color: "#fff",
        boxShadow: selected ? "0 3px 12px rgba(244,171,28,0.45)" : "0 2px 8px rgba(0,0,0,0.28)",
        transition: "background 0.15s,color 0.15s",
        ...(promo ? { display: "flex", alignItems: "center", gap: 6, paddingLeft: 6 } : {}),
      }}>
        {promo && (
          <>
        {/* 커피 ↔ 금 번갈아 회전하는 아이콘 칸 */}
        <span style={{ position: "relative", width: 20, height: 20, flex: "none", borderRadius: "50%", background: "#fff" }}>
          <span className="mk-flip-a" style={faceStyle}><CoffeeIcon size={15} /></span>
          <span className="mk-flip-b" style={faceStyle}><GoldIcon size={15} /></span>
        </span>
          </>
        )}
        {name}
      </div>
      <div style={{
        width: 0, height: 0, marginTop: "-2px",
        borderLeft: "5px solid transparent", borderRight: "5px solid transparent",
        borderTop: `5px solid ${selected ? "#E5541B" : "#303236"}`,
      }} />
    </div>
  );
}

// ── W 핀 마커 (레벨 9) ──────────────────────────────────
function PinMarker({ selected, isNew }: { selected: boolean; isNew?: boolean }) {
  const promo = isGoldPromoActive();
  return (
    <div style={{ display: "inline-flex", flexDirection: "column", alignItems: "center", transform: "translateX(-50%)", cursor: "pointer", position: "relative" }}>
      {isNew && <NewBadge />}
      {/* W → 커피 → 금 순서로 회전하는 핀 (주기 6초) */}
      <div style={{ position: "relative", width: 26, height: 26, boxShadow: "0 3px 10px rgba(0,0,0,0.45)", borderRadius: "50%" }}>
        <div className={promo ? "mk-pin-w" : undefined} style={{
          ...faceStyle,
          background: selected ? "#303236" : "#E5541B",
          fontSize: 11, fontWeight: 900, fontFamily: "sans-serif", color: "white",
          transition: "background 0.15s",
        }}>W</div>
        {promo && <div className="mk-pin-coffee" style={{ ...faceStyle, background: "#fff", border: "1px solid #E5541B" }}><CoffeeIcon size={18} /></div>}
        {promo && <div className="mk-pin-gold" style={{ ...faceStyle, background: "#fff", border: "1px solid #E5541B" }}><GoldIcon size={18} /></div>}
      </div>
      <div style={{
        width: 0, height: 0, marginTop: "-2px",
        borderLeft: "5px solid transparent", borderRight: "5px solid transparent",
        borderTop: `7px solid ${selected ? "#303236" : "#E5541B"}`,
      }} />
    </div>
  );
}

// ── 클러스터 마커 (레벨 10+) ────────────────────────────
function ClusterMarker({ count }: { count: number }) {
  const size = count >= 20 ? 58 : count >= 10 ? 48 : 40;
  return (
    <div style={{
      display: "inline-flex", flexDirection: "column", alignItems: "center",
      transform: "translateX(-50%)", cursor: "pointer",
    }}>
      <div style={{
        width: size, height: size, borderRadius: "50%",
        background: "#E5541B",
        color: "white",
        display: "flex", alignItems: "center", justifyContent: "center",
        fontSize: size >= 48 ? 14 : 13, fontWeight: 700,
        boxShadow: "0 3px 10px rgba(0,0,0,0.35)",
      }}>{count}</div>
      <div style={{
        width: 0, height: 0, marginTop: "-2px",
        borderLeft: `${size * 0.18}px solid transparent`,
        borderRight: `${size * 0.18}px solid transparent`,
        borderTop: `${size * 0.22}px solid #E5541B`,
      }} />
    </div>
  );
}

// ── 현재 위치 마커 ───────────────────────────────────────
function UserLocationMarker() {
  return (
    <div style={{ position: "relative", width: 20, height: 20, transform: "translate(-50%,-50%)" }}>
      {/* 파동 효과 */}
      <div className="animate-ping" style={{
        position: "absolute", inset: -6, borderRadius: "50%",
        background: "rgba(66,133,244,0.25)",
      }} />
      {/* 파란 점 */}
      <div style={{
        width: 20, height: 20, borderRadius: "50%",
        background: "#4285F4",
        border: "3px solid white",
        boxShadow: "0 2px 8px rgba(0,0,0,0.35)",
      }} />
    </div>
  );
}

// ── 화면 좌표 클러스터링 ─────────────────────────────────
type XYStore = { store: Store; x: number; y: number };
type Cluster = { stores: Store[]; x: number; y: number };

function clusterByScreen(pts: XYStore[], gridSize: number): Cluster[] {
  const used = new Set<number>();
  const result: Cluster[] = [];
  pts.forEach((p, i) => {
    if (used.has(i)) return;
    const group = [p];
    used.add(i);
    pts.forEach((q, j) => {
      if (used.has(j)) return;
      if (Math.hypot(p.x - q.x, p.y - q.y) < gridSize) { group.push(q); used.add(j); }
    });
    result.push({
      stores: group.map(g => g.store),
      x: group.reduce((s, g) => s + g.x, 0) / group.length,
      y: group.reduce((s, g) => s + g.y, 0) / group.length,
    });
  });
  return result;
}

export default function KakaoMap({ stores, showNameMarkers = false, callouts, featuredStores = [], center, selectedStore, userCoords, onStoreSelect, onClusterSelect, onZoomChange }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const centerRef = useRef(center);
  centerRef.current = center;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const mapRef = useRef<any>(null);
  const initializedRef = useRef(false);
  const mountedRef = useRef(true);
  const rafRef = useRef<number | null>(null);
  const onStoreSelectRef = useRef(onStoreSelect);
  useEffect(() => { onStoreSelectRef.current = onStoreSelect; }, [onStoreSelect]);
  const onClusterSelectRef = useRef(onClusterSelect);
  useEffect(() => { onClusterSelectRef.current = onClusterSelect; }, [onClusterSelect]);
  const onZoomChangeRef = useRef(onZoomChange);
  useEffect(() => { onZoomChangeRef.current = onZoomChange; }, [onZoomChange]);
  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; };
  }, []);

  const [positions, setPositions] = useState<XYStore[]>([]);
  const [featuredPositions, setFeaturedPositions] = useState<XYStore[]>([]);
  const [zoom, setZoom] = useState(center.level);
  const [userScreenPos, setUserScreenPos] = useState<{ x: number; y: number } | null>(null);

  const userCoordsRef = useRef(userCoords);
  useEffect(() => { userCoordsRef.current = userCoords; }, [userCoords]);

  const updatePositions = () => {
    if (!mountedRef.current || !mapRef.current || !window.kakao?.maps) return;
    const map = mapRef.current;
    const proj = map.getProjection();
    const pts = stores.map(store => {
      const pt = proj.containerPointFromCoords(new window.kakao.maps.LatLng(store.lat, store.lng));
      return { store, x: pt.x, y: pt.y };
    });
    setPositions(pts);
    setFeaturedPositions(featuredStores.map(store => {
      const pt = proj.containerPointFromCoords(new window.kakao.maps.LatLng(store.lat, store.lng));
      return { store, x: pt.x, y: pt.y };
    }));
    const level = map.getLevel();
    setZoom(level);
    onZoomChangeRef.current?.(level);
    // 현재 위치 마커
    const uc = userCoordsRef.current;
    if (uc) {
      const upt = proj.containerPointFromCoords(new window.kakao.maps.LatLng(uc.lat, uc.lng));
      setUserScreenPos({ x: upt.x, y: upt.y });
    } else {
      setUserScreenPos(null);
    }
  };

  const scheduleUpdate = () => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(() => { rafRef.current = null; updatePositions(); });
  };

  // 지도 초기화
  useEffect(() => {
    const key = process.env.NEXT_PUBLIC_KAKAO_MAP_KEY;
    if (!key || initializedRef.current) return;

    let resizeObs: ResizeObserver | null = null;
    const init = () => {
      if (!mountedRef.current || initializedRef.current || !containerRef.current) return;
      window.kakao.maps.load(() => {
        if (!mountedRef.current || initializedRef.current || !containerRef.current) return;
        const map = new window.kakao.maps.Map(containerRef.current!, {
          center: new window.kakao.maps.LatLng(centerRef.current.lat, centerRef.current.lng),
          level: centerRef.current.level,
        });
        mapRef.current = map;
        initializedRef.current = true;

        window.kakao.maps.event.addListener(map, "center_changed", scheduleUpdate);
        window.kakao.maps.event.addListener(map, "zoom_changed", updatePositions);
        window.kakao.maps.event.addListener(map, "idle", updatePositions);

        setTimeout(updatePositions, 300);

        // 컨테이너 크기가 바뀌면(레이아웃 확정·창 크기 변경) 지도 크기를 다시 계산해
        // 타일이 일부만 그려지거나 마커 위치가 어긋나는 문제를 막는다.
        if (typeof ResizeObserver !== "undefined") {
          resizeObs = new ResizeObserver(() => { map.relayout(); scheduleUpdate(); });
          resizeObs.observe(containerRef.current!);
        }
      });
    };

    const existing = document.querySelector('script[src*="dapi.kakao.com"]');
    if (existing) {
      if (window.kakao?.maps) init();
      else existing.addEventListener("load", init);
    } else {
      const script = document.createElement("script");
      script.src = `https://dapi.kakao.com/v2/maps/sdk.js?appkey=${key}&autoload=false`;
      script.onload = init;
      document.head.appendChild(script);
    }
    return () => resizeObs?.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 중심/레벨 업데이트
  useEffect(() => {
    if (!mapRef.current || !window.kakao?.maps) return;
    const map = mapRef.current;
    map.setCenter(new window.kakao.maps.LatLng(center.lat, center.lng));
    map.setLevel(center.level, { animate: true });
  }, [center.lat, center.lng, center.level]);

  // userCoords 변경 시 마커 즉시 갱신
  useEffect(() => {
    if (!mapRef.current || !window.kakao?.maps) return;
    if (!userCoords) { setUserScreenPos(null); return; }
    const proj = mapRef.current.getProjection();
    const pt = proj.containerPointFromCoords(new window.kakao.maps.LatLng(userCoords.lat, userCoords.lng));
    setUserScreenPos({ x: pt.x, y: pt.y });
  }, [userCoords]);

  // 컨테이너 크기 (화면 밖 마커 컬링용)
  const w = containerRef.current?.clientWidth ?? 9999;
  const h = containerRef.current?.clientHeight ?? 9999;
  const inBounds = (x: number, y: number, pad = 60) =>
    x > -pad && x < w + pad && y > -pad && y < h + pad;

  // 줌 레벨별 마커 계산
  const clusters = !showNameMarkers && zoom >= 10 ? clusterByScreen(positions, 65) : null;

  return (
    // isolation: isolate → mix-blend-mode가 이 영역 안에서만 적용됨
    <div
      className="relative w-full h-full bg-[#FAFAF8]"
      style={{ isolation: "isolate", overscrollBehavior: "contain" }}
    >

      {/* 지도 타일 — 완전 흑백 대신 채도를 낮춰 은은한 컬러감을 남김 */}
      <div
        ref={containerRef}
        className="absolute inset-0"
        style={{ zIndex: 1, filter: "grayscale(0.8)", touchAction: "none" }}
      />

      {/* 컬러 마커 레이어 — 흑백 효과 밖에 위치 */}
      <div className="absolute inset-0" style={{ zIndex: 10, pointerEvents: "none" }}>
        {featuredPositions.filter(p => inBounds(p.x, p.y)).map(({ store, x, y }) => (
          <div key={store.id} className="absolute" style={{ left: x, top: y }}>
            <button
              type="button"
              aria-label={`${store.name} 전체 영역 보기`}
              onClick={() => onStoreSelectRef.current?.(store)}
              className="absolute left-0 top-0 h-[112px] w-[176px] -translate-x-1/2 -translate-y-1/2 rounded-[50%] border-2 border-[#177C86]/70 bg-[#177C86]/15 shadow-[0_0_0_1px_#fff9,inset_0_0_28px_#177C8633] transition-colors hover:bg-[#177C86]/25 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#177C86]"
              style={{ pointerEvents: "auto" }}
            />
          </div>
        ))}

        {/* 현재 위치 마커 */}
        {userScreenPos && inBounds(userScreenPos.x, userScreenPos.y) && (
          <div style={{ position: "absolute", left: userScreenPos.x, top: userScreenPos.y }}>
            <UserLocationMarker />
          </div>
        )}

        {zoom >= 10 && clusters ? (
          // 클러스터 마커
          clusters
            .filter(c => inBounds(c.x, c.y))
            .map((c, i) => (
              <div
                key={i}
                style={{ position: "absolute", left: c.x, top: c.y, pointerEvents: "auto" }}
                onClick={() => {
                  if (c.stores.length === 1) {
                    onStoreSelectRef.current?.(c.stores[0]);
                  } else {
                    onClusterSelectRef.current?.(c.stores);
                    if (window.kakao?.maps && mapRef.current) {
                      const bounds = new window.kakao.maps.LatLngBounds();
                      c.stores.forEach(s => bounds.extend(new window.kakao.maps.LatLng(s.lat, s.lng)));
                      mapRef.current.setBounds(bounds);
                    }
                  }
                }}
              >
                <ClusterMarker count={c.stores.length} />
              </div>
            ))
        ) : zoom === 9 && !showNameMarkers ? (
          // W 핀 마커
          positions
            .filter(p => inBounds(p.x, p.y))
            .map(({ store, x, y }) => (
              <div
                key={store.id}
                style={{ position: "absolute", left: x, top: y, pointerEvents: "auto" }}
                onClick={() => onStoreSelectRef.current?.(store)}
              >
                <PinMarker selected={selectedStore?.id === store.id} isNew={isNewStore(store)} />
              </div>
            ))
        ) : (
          // 매장명 카드 마커
          positions
            .filter(p => inBounds(p.x, p.y))
            .map(({ store, x, y }) => {
              const found = callouts?.find((c) => store.name.includes(c.key));
              const selected = selectedStore?.id === store.id;
              // 선택된 지점은 확대 화면이므로 좌표 바로 위에 붙인다.
              const callout = found && selected ? { ...found, x: 0, y: -10 } : found;
              if (callout) return (
                <div key={store.id} style={{ position: "absolute", left: x, top: y }}>
                  <svg aria-hidden className="absolute left-0 top-0 overflow-visible" width="1" height="1">
                    <path d={`M 0 0 L ${callout.x} ${callout.y - 9}`} stroke="#252823" strokeWidth="1.5" />
                    <circle r="3.5" fill="#E5541B" stroke="#fff" strokeWidth="1.5" />
                  </svg>
                  <button
                    type="button"
                    onClick={() => onStoreSelectRef.current?.(store)}
                    className={`absolute whitespace-nowrap ${selected ? "bg-[#E5541B]" : "bg-[#252823]"} px-1.5 py-1 text-[9px] font-bold leading-none text-white shadow-md before:absolute before:-inset-x-1 before:-inset-y-2`}
                    style={{ left: callout.x, top: callout.y, transform: "translate(-50%, -100%)", pointerEvents: "auto" }}
                  >
                    {callout.label}
                  </button>
                </div>
              );
              return (
              <div
                key={store.id}
                style={{ position: "absolute", left: x, top: y, pointerEvents: "auto" }}
                onClick={() => onStoreSelectRef.current?.(store)}
              >
                <CardMarker name={showNameMarkers ? store.name.replace(/^워크업s*/, "") : store.name} selected={selectedStore?.id === store.id} isNew={isNewStore(store)} />
              </div>
              );
            })
        )}
      </div>
    </div>
  );
}
