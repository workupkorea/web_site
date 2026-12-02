"use client";

import Link from "next/link";
import { useState } from "react";
import StoreConsultButton from "./StoreConsult";
import UniformCases from "./UniformCases";
import UniformHero from "./UniformHero";
import styles from "./uniform.module.css";
import { ikSrc } from "@/lib/imageSrc";
import { useUniformCart } from "@/lib/uniform-cart";
import {
  UNIFORM_CATEGORIES,
  fillUniformText,
  formatWon,
  uniformBenefitValues,
  type UniformCategoryId,
  type UniformConfig,
  type UniformProduct,
  type UniformSectionId,
} from "@/lib/uniform";
import type { ReactNode } from "react";

export default function UniformPage({ config, products, kakaoUrl }: { config: UniformConfig; products: UniformProduct[]; kakaoUrl?: string }) {
  const [category, setCategory] = useState<UniformCategoryId | "all">("all");
  const cartCount = useUniformCart().length;
  const visibleProducts = products.filter((item) => category === "all" || item.category === category);
  const { rules, copy } = config;
  const cases = config.cases.filter((item) => item.visible);
  const benefitValues = uniformBenefitValues(rules);
  const notice = config.published
    ? config.notice
    : `관리자 전용 미리보기${config.rulesConfirmed ? "" : " · 할인율, 로고 작업비, 최소 수량은 확정 전 예시 값입니다."}`;

  // 영역별 화면. 순서와 표시 여부는 설정(layout)을 따른다.
  const sections: Record<UniformSectionId, ReactNode> = {
    hero: (
      <UniformHero copy={copy} rules={rules} products={products} />
    ),
    benefits: (
      <ul className={styles.benefits}>
        {copy.benefits.map((item, index) => (
          <li key={index}>
            <strong>{benefitValues[index].value}{benefitValues[index].unit && <small>{benefitValues[index].unit}</small>}</strong>
            <div>
              <b>{item.label}</b>
              <span>{fillUniformText(item.desc, rules)}</span>
            </div>
          </li>
        ))}
      </ul>
    ),
    products: (
      <section id="uniform-products" className={styles.section}>
        <h2>유니폼 상품</h2>
        <div className={styles.uses} role="group" aria-label="상품 종류 선택">
          <button type="button" aria-pressed={category === "all"} onClick={() => setCategory("all")}>전체<span>{products.length}</span></button>
          {UNIFORM_CATEGORIES.map((item) => (
            <button type="button" key={item.id} aria-pressed={category === item.id} onClick={() => setCategory(item.id)}>
              {item.name}<span>{products.filter((product) => product.category === item.id).length}</span>
            </button>
          ))}
        </div>
        {visibleProducts.length === 0 && <p className={styles.empty}>상품을 불러오지 못했습니다. 잠시 후 다시 열어 주세요.</p>}
        <ul className={styles.products}>
          {visibleProducts.map((item) => (
            <li key={item.id}>
              <Link href={`/uniform/${item.id}`}>
                <div className={styles.thumb}>
                  {item.images[0] && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={ikSrc(item.images[0], 600)} alt={item.name} loading="lazy" />
                  )}
                </div>
                <p className={styles.code}>{item.sku}</p>
                <h3>{item.name}</h3>
                <p className={styles.price}>{formatWon(item.price)}~</p>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    ),
    methods: (
      <section className={styles.section}>
        <h2>로고 작업 방식</h2>
        <ul className={`${styles.cards} ${styles.methods}`} tabIndex={0} aria-label="로고 작업 방식 목록">
          {rules.methods.map((item) => (
            <li key={item.id}>
              {item.image && (
                <figure>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={item.image.startsWith("http") ? ikSrc(item.image, 900) : item.image} alt={`${item.name} 작업 로고의 원단 근접 사진`} width={1200} height={896} loading="lazy" />
                  {/* 사이트에 기본으로 넣어 둔 사진은 실제 작업물이 아니다. */}
                  {item.image.startsWith("/images/uniform/") && <b>예시</b>}
                </figure>
              )}
              <strong>{item.name}</strong><span>{item.desc}</span>
            </li>
          ))}
        </ul>
      </section>
    ),
    cases: (
      <section className={styles.showcase} aria-labelledby="uniform-cases-title">
        <div className={styles.showcaseHead}>
          <div>
            <h2 id="uniform-cases-title">제작사례</h2>
            {cases.some((item) => item.sample) && <p className={styles.caseNotice}>‘예시’ 표시가 있는 사례는 구성을 보여주기 위해 만든 것으로 실제 제작 내역이 아닙니다.</p>}
          </div>
          <div className={styles.actions}>
            {cases.length > 0 && <Link href="/uniform/cases" className={styles.secondary}>전체보기</Link>}
            <StoreConsultButton className={styles.secondary}>매장에서 상담하기</StoreConsultButton>
          </div>
        </div>
        {cases.length > 0 && <UniformCases cases={cases} products={products} />}
      </section>
    ),
    steps: copy.steps.length > 0 && (
      <section className={styles.section}>
        <h2>진행 순서</h2>
        <ol className={styles.steps}>
          {copy.steps.map((item, index) => (
            <li key={index}><em>{String(index + 1).padStart(2, "0")}</em><strong>{item.title}</strong><span>{fillUniformText(item.desc, rules)}</span></li>
          ))}
        </ol>
      </section>
    ),
    faq: copy.faq.length > 0 && (
      <section className={styles.section}>
        <h2>자주 묻는 질문</h2>
        <div className={styles.faq}>
          {copy.faq.map((item, index) => (
            <details key={index}><summary>{fillUniformText(item.q, rules)}</summary><p>{fillUniformText(item.a, rules)}</p></details>
          ))}
        </div>
      </section>
    ),
    closing: (
      <section className={styles.closing}>
        <div>
          <h2>{fillUniformText(copy.closingTitle, rules)}</h2>
          <p>{fillUniformText(copy.closingText, rules)}</p>
        </div>
        <div className={styles.actions}>
          <StoreConsultButton className={styles.primary}>매장 선택해 상담하기</StoreConsultButton>
          <Link href="/group-order" className={styles.secondary}>견적 문의</Link>
          {kakaoUrl && <a href={kakaoUrl} target="_blank" rel="noopener noreferrer" className={styles.secondary}>카카오톡 상담</a>}
        </div>
      </section>
    ),
  };

  return (
    <main className={styles.page}>
      <div className={styles.notice}>
        <p>{notice}</p>
        <Link href="/uniform/cart">견적함 ({cartCount})</Link>
      </div>

      {config.layout.filter((item) => item.visible && sections[item.id]).map((item) => (
        <div key={item.id} data-uniform-section={item.id}>{sections[item.id]}</div>
      ))}
    </main>
  );
}
