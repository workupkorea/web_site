"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import styles from "./hero.module.css";
import { ikSrc } from "@/lib/imageSrc";
import { fillUniformText, formatWon, type UniformCopy, type UniformProduct, type UniformRules } from "@/lib/uniform";

const SLIDE_MS = 4000;
const GROUP_MS = 6000; // 마지막 단체 장면
const GROUP_PHOTO = "/images/uniform/hero-group-cut2.webp"; // HERO_PHOTOS 6명이 함께 선 사진

// 배너 전용 포즈 사진(AI 생성, 상품 id 기준). 없는 상품은 대표 사진을 쓴다.
const HERO_PHOTOS: Record<string, string> = Object.fromEntries(
  [
    ["c774ae00c11cd50cb77cc774-bc14b78cb9c9c774-c790cf13", "windbreaker"],
    ["c18cb85cb098c640d50c-d3f4b85c-d2f0c154ce20", "polo"],
    ["c640c77cb4dcd544b4dcc790cf13", "fieldjacket"],
    ["b9bdc2a4d0d1-c6b0be10-bca0c2a4d2b8", "vest"],
    ["c2dcd2f0-c640d50c-b9e8d22cb9e8", "sweatshirt"],
    ["d2b8b9accf54d2b8-cfe8b9c1-14-c9d1c5c5-d2f0", "zipup"],
    ["ba40d2f0c274b4dc-d3f4b85cd2f0", "multipolo"],
  ].map(([id, name]) => [id, `/images/uniform/hero-${name}-cut2.webp`]),
);

// 모델컷을 한 명씩 보여준다. 배너 전용 사진은 배경을 지운 사본이라 뒤의 큰 글자가 비친다.
export default function UniformHero({ copy, rules, products, extraPants }: { copy: UniformCopy; rules: UniformRules; products: UniformProduct[]; extraPants?: UniformProduct }) {
  const models = copy.heroModels.flatMap((id) => {
    const product = products.find((p) => p.id === id);
    return product?.images[0] ? [product] : [];
  });
  const [index, setIndex] = useState(0);
  const [hovered, setHovered] = useState(false);
  // 배너 모델 대부분(5명 이상)이 단체사진 속 상품일 때 마지막에 단체 장면을 하나 더 둔다.
  const hasGroup = models.filter((model) => HERO_PHOTOS[model.id]).length >= 5;
  const slides = models.length + (hasGroup ? 1 : 0);
  const current = slides ? index % slides : 0;
  const group = hasGroup && current === models.length;
  const product = group ? undefined : models[current];
  // 하의 카드는 착용 상품이 아니라 추천 상품이다(첫 번째 팬츠). 분류가 다르게 저장된 상품은 이름으로 찾는다.
  const withImage = products.filter((item) => item.images[0]);
  const pants = withImage.find((item) => item.category === "pants") ?? withImage.find((item) => /팬츠|바지|슬랙스|데님/.test(item.name));
  // 유니폼 상품에 팬츠가 없으면 일반 상품의 팬츠를 연결한다(상세 주소가 다르다).
  const bottom = pants ?? extraPants;

  useEffect(() => {
    if (hovered || slides < 2) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = setTimeout(() => setIndex(current + 1), group ? GROUP_MS : SLIDE_MS);
    return () => clearTimeout(timer);
  }, [current, group, hovered, slides]);

  return (
    <section className={styles.hero}>
      <p className={styles.watermark} aria-hidden="true">WORKUP</p>

      <div className={styles.copy}>
        <h1>{fillUniformText(copy.heroTitle1, rules)} <br />{fillUniformText(copy.heroTitle2, rules)}</h1>
        {copy.heroSubtitle && <p>{fillUniformText(copy.heroSubtitle, rules)}</p>}
        <div className={styles.actions}>
          <a href="#uniform-products" className={styles.primary}>상품 보기</a>
          <Link href="/group-order">견적 문의</Link>
        </div>
      </div>

      {models.length > 0 && (
        <div className={styles.stage} data-group={group} onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)} onFocus={() => setHovered(true)} onBlur={() => setHovered(false)}>
          <ul>
            {models.map((model, i) => (
              <li key={model.id} data-active={!group && i === current}>
                <Link href={`/uniform/${model.id}`} aria-label={`${model.name} 상품 보기`}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={HERO_PHOTOS[model.id] ?? ikSrc(model.images[0], 900)} alt="" loading={i === 0 ? "eager" : "lazy"} />
                </Link>
              </li>
            ))}
          </ul>
          {hasGroup && (
            <a href="#uniform-products" className={styles.group} data-active={group} aria-label="단체복 상품 보기">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={GROUP_PHOTO} alt="" width={1600} height={893} loading="lazy" />
            </a>
          )}
          {/* key 를 바꿔 전환 때마다 점 → 선 → 카드 순서로 다시 나타나게 한다. */}
          {product && (
            <div className={styles.tags}>
              <Callout key={product.id} product={product} href={`/uniform/${product.id}`} />
              {bottom && bottom.id !== product.id && <Callout key={`${product.id}-pants`} product={bottom} href={pants ? `/uniform/${bottom.id}` : `/products/${bottom.id}`} bottom />}
            </div>
          )}
        </div>
      )}

      {slides > 1 && (
        <div className={styles.controls}>
          {models.map((model, i) => (
            <button type="button" key={model.id} className={styles.dot} aria-label={`${i + 1}번 모델 보기`} aria-current={i === current} onClick={() => setIndex(i)} />
          ))}
          {hasGroup && <button type="button" className={styles.dot} aria-label="전체 모델 보기" aria-current={group} onClick={() => setIndex(models.length)} />}
        </div>
      )}
    </section>
  );
}

function Callout({ product, href, bottom = false }: { product: UniformProduct; href: string; bottom?: boolean }) {
  return (
    <Link href={href} className={`${styles.callout} ${bottom ? styles.calloutBottom : ""}`} tabIndex={-1}>
      <i aria-hidden="true" />
      <span aria-hidden="true" />
      <div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={ikSrc(product.images[0], 160)} alt="" />
        <p><b>{product.name.replace(/^\s*\[[^\]]*\]\s*/, "")}</b><em>{formatWon(product.price)}~</em></p>
      </div>
    </Link>
  );
}
