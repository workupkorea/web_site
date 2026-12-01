"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import styles from "./store-consult.module.css";
import type { Store } from "@/data/stores";
import { trackStoreEvent } from "@/lib/track";

// 주소의 첫 단어를 시/도 이름으로 맞춘다. 예: 경기도 → 경기, 부산사하구 → 부산, 김포시 → 경기
const SIDO = ["서울", "부산", "대구", "인천", "광주", "대전", "울산", "세종", "경기", "강원", "충북", "충남", "전북", "전남", "경북", "경남", "제주"];
const LONG_SIDO: Record<string, string> = { 충청북: "충북", 충청남: "충남", 전라북: "전북", 전라남: "전남", 경상북: "경북", 경상남: "경남" };
// 시/도 없이 시 이름으로 시작하는 주소
const CITY_SIDO: Record<string, string> = { 김포시: "경기", 이천시: "경기", 안산시: "경기", 춘천시: "강원", 청주시: "충북", 천안시: "충남", 구미시: "경북" };
const sidoOf = (address: string) => {
  const first = address.trim().split(/\s+/)[0] ?? "";
  return SIDO.find((name) => first.startsWith(name)) ?? LONG_SIDO[first.slice(0, 3)] ?? CITY_SIDO[first] ?? "기타";
};

// 카카오는 좌표 순서가 (위도, 경도), 네이버는 (경도, 위도)로 서로 반대다.
const kakaoUrl = (store: Store) =>
  store.lat && store.lng
    ? `https://map.kakao.com/link/to/${encodeURIComponent(store.name)},${store.lat},${store.lng}`
    : `https://map.kakao.com/link/search/${encodeURIComponent(store.address)}`;
const naverUrl = (store: Store) =>
  store.lat && store.lng
    ? `https://map.naver.com/p/directions/-/${store.lng},${store.lat},${encodeURIComponent(store.name)}/-/car`
    : `https://map.naver.com/p/search/${encodeURIComponent(store.address)}`;

/** 매장을 고른 뒤 전화·문의·길찾기로 이어지는 상담 버튼 */
export default function StoreConsultButton({ className, children }: { className?: string; children: ReactNode }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [stores, setStores] = useState<Store[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [sido, setSido] = useState("전체");
  const [keyword, setKeyword] = useState("");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [opened, setOpened] = useState(false);

  useEffect(() => {
    if (opened) dialogRef.current?.showModal();
  }, [opened]);

  const load = async () => {
    setFailed(false);
    try {
      const response = await fetch("/api/stores");
      if (!response.ok) throw new Error(String(response.status));
      setStores(await response.json());
    } catch {
      setFailed(true);
    }
  };

  const open = () => {
    setOpened(true);
    if (!stores) load();
  };

  const regions = ["전체", ...new Set((stores ?? []).map((store) => sidoOf(store.address)).filter(Boolean))];
  const query = keyword.trim().toLowerCase();
  const visible = (stores ?? []).filter(
    (store) => (sido === "전체" || sidoOf(store.address) === sido) && (!query || `${store.name} ${store.address}`.toLowerCase().includes(query)),
  );

  return (
    <>
      <button type="button" className={className} onClick={open} aria-haspopup="dialog">{children}</button>
      {/* 창은 body 에 붙인다. 버튼이 놓인 영역의 스타일이 창 안까지 번지지 않게 한다. */}
      {opened && createPortal(
        <dialog
          ref={dialogRef} className={styles.dialog} aria-label="상담할 매장 선택" onClose={() => setOpened(false)}
          onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close(); }}
        >
          <div className={styles.panel}>
            <header>
              <div>
                <h2>상담할 매장 선택</h2>
                <p>방문 전에 전화로 상품 취급 여부를 확인해 주세요.</p>
              </div>
              <button type="button" onClick={() => dialogRef.current?.close()} aria-label="닫기">✕</button>
            </header>
  
            <input type="search" value={keyword} onChange={(event) => setKeyword(event.target.value)} placeholder="매장명 또는 지역 검색" aria-label="매장 검색" />
            {regions.length > 1 && (
              <div className={styles.regions} role="group" aria-label="지역 선택">
                {regions.map((region) => (
                  <button type="button" key={region} aria-pressed={sido === region} onClick={() => setSido(region)}>{region}</button>
                ))}
              </div>
            )}
  
            <div className={styles.body}>
              {failed ? (
                <p className={styles.state} role="alert">매장 정보를 불러오지 못했습니다. <button type="button" onClick={load}>다시 시도</button></p>
              ) : !stores ? (
                <p className={styles.state}>매장 정보를 불러오는 중…</p>
              ) : visible.length === 0 ? (
                <p className={styles.state}>조건에 맞는 매장이 없습니다.</p>
              ) : (
                <ul>
                  {visible.map((store) => {
                    const selected = store.id === selectedId;
                    return (
                      <li key={store.id} data-selected={selected}>
                        <button
                          type="button" className={styles.store} aria-expanded={selected}
                          onClick={() => {
                            setSelectedId(selected ? null : store.id);
                            if (!selected) trackStoreEvent("list_click", { id: store.id, name: store.name });
                          }}
                        >
                          <strong>{store.name}</strong>
                          <span>{store.address}</span>
                          {store.hours && <span>{store.hours}</span>}
                        </button>
                        {selected && (
                          <div className={styles.actions}>
                            {store.phone && (
                              <a href={`tel:${store.phone.replace(/[^0-9+]/g, "")}`} className={styles.call} onClick={() => trackStoreEvent("call", { id: store.id, name: store.name })}>
                                전화 상담 {store.phone}
                              </a>
                            )}
                            <Link href={`/group-order?${new URLSearchParams({ message: `상담 희망 매장: ${store.name}` })}`}>이 매장에 상담 문의 남기기</Link>
                            <a href={kakaoUrl(store)} target="_blank" rel="noopener noreferrer" onClick={() => trackStoreEvent("directions_kakao", { id: store.id, name: store.name })}>카카오맵 길찾기</a>
                            <a href={naverUrl(store)} target="_blank" rel="noopener noreferrer" onClick={() => trackStoreEvent("directions_naver", { id: store.id, name: store.name })}>네이버맵 길찾기</a>
                            {store.pageActive && <Link href={`/store/${store.id}`}>매장 정보 보기</Link>}
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        </dialog>,
        document.body,
      )}
    </>
  );
}
