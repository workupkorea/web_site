"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import styles from "./uniform.module.css";
import { ikSrc } from "@/lib/imageSrc";
import type { UniformCase, UniformProduct } from "@/lib/uniform";

/** 제작사례 카드 목록. emptySlots 만큼 뒤에 빈칸을 두고, slider 면 한 줄로 넘겨 본다. */
export default function UniformCases({ cases, products, emptySlots = 0, slider = false }: { cases: UniformCase[]; products: UniformProduct[]; emptySlots?: number; slider?: boolean }) {
  const listRef = useRef<HTMLOListElement>(null);
  const [edge, setEdge] = useState({ start: true, end: true });

  const updateEdge = useCallback(() => {
    const list = listRef.current;
    if (!list) return;
    setEdge({ start: list.scrollLeft <= 4, end: list.scrollLeft + list.clientWidth >= list.scrollWidth - 4 });
  }, []);

  useEffect(() => {
    const list = listRef.current;
    if (!slider || !list) return;
    const observer = new ResizeObserver(updateEdge);
    observer.observe(list);
    return () => observer.disconnect();
  }, [slider, cases.length, updateEdge]);

  // 카드 한 칸씩 넘긴다.
  const move = (direction: 1 | -1) => {
    const list = listRef.current;
    const [first, second] = list?.querySelectorAll("li") ?? [];
    if (list && first && second) list.scrollBy({ left: direction * (second.offsetLeft - first.offsetLeft) });
  };

  const items = (
    // 슬라이드를 키보드로도 넘길 수 있게 포커스를 받는다.
    <ol ref={listRef} onScroll={slider ? updateEdge : undefined} className={styles.cases} tabIndex={0} aria-label="제작사례 목록">
      {cases.map((item, index) => {
        const product = products.find((p) => p.id === item.productId);
        return (
          <li key={item.id}>
            <div className={styles.casePhoto}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={item.image.startsWith("http") ? ikSrc(item.image, 900) : item.image} alt={`${item.title} ${item.sample ? "착용 예시" : "제작 사진"}`} width={1200} height={896} loading="lazy" />
              {item.sample && <b>예시</b>}
            </div>
            <div className={styles.caseBody}>
              <em>CASE {String(index + 1).padStart(2, "0")}</em>
              <div className={styles.caseTitle}>
                <h3>{item.title}</h3>
                {product && <Link href={`/uniform/${product.id}`} aria-label={`${item.title} 제작상품 보기`}>제작상품 보기</Link>}
              </div>
              <dl>
                <div><dt>작업 방식</dt><dd>{item.method}</dd></div>
                <div><dt>수량</dt><dd>{item.quantity}벌</dd></div>
                {product?.sku && <div><dt>품번</dt><dd>{product.sku}</dd></div>}
              </dl>
            </div>
          </li>
        );
      })}
      {Array.from({ length: emptySlots }, (_, i) => (
        <li key={`empty-${i}`} className={styles.caseEmpty}>
          <div>
            <em>CASE {String(cases.length + i + 1).padStart(2, "0")}</em>
            <p>준비 중</p>
          </div>
        </li>
      ))}
    </ol>
  );

  if (!slider) return items;

  return (
    <div className={styles.caseSlider}>
      {items}
      <div className={styles.caseArrows}>
        <button type="button" aria-label="이전 제작사례" disabled={edge.start} onClick={() => move(-1)}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
        </button>
        <button type="button" aria-label="다음 제작사례" disabled={edge.end} onClick={() => move(1)}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>
        </button>
      </div>
    </div>
  );
}
