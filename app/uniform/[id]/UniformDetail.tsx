"use client";

import Link from "next/link";
import { useState } from "react";
import styles from "./detail.module.css";
import StoreConsultButton from "../StoreConsult";
import { SizeGuideView, hasSizeGuideContent } from "@/components/ProductTabs";
import type { DetailBlock, SizeGuide } from "@/data/products";
import { ikSrc } from "@/lib/imageSrc";
import {
  UNIFORM_NO_LOGO,
  calculateUniformQuote,
  formatWon,
  formatWonRange,
  uniformInquiryHref,
  uniformTiers,
  uniformStockQuantity,
  type UniformProduct,
  type UniformRules,
} from "@/lib/uniform";
import { UNIFORM_FREE_SIZE, addToUniformCart, splitQuantity, useUniformCart } from "@/lib/uniform-cart";

const TABS = [{ id: "info", label: "상품 상세" }, { id: "size", label: "사이즈" }] as const;

type Props = { product: UniformProduct; detailBlocks: DetailBlock[]; sizeGuides: SizeGuide[]; rules: UniformRules; phone: string };

export default function UniformDetail({ product, detailBlocks, sizeGuides, rules, phone }: Props) {
  const [imageIndex, setImageIndex] = useState(0);
  const [color, setColor] = useState(product.colors[0]?.name ?? "");
  const [sizes, setSizes] = useState<string[]>([]);
  const [plain, setPlain] = useState(false); // "커스텀 없이" 선택 여부
  const [quantity, setQuantity] = useState(String(rules.minQuantity));
  const [added, setAdded] = useState("");
  const cartCount = useUniformCart().length;
  const [tab, setTab] = useState<(typeof TABS)[number]["id"]>("info");

  const quote = calculateUniformQuote(product.price, UNIFORM_NO_LOGO, Number(quantity), rules);
  const discount = product.consumerPrice && product.consumerPrice > product.price
    ? Math.round((1 - product.price / product.consumerPrice) * 100)
    : 0;
  const guides = sizeGuides.filter(hasSizeGuideContent);
  const blocks = detailBlocks.filter((block) => block.imageUrl || block.content?.trim());
  const telHref = `tel:${phone.replace(/[^0-9+]/g, "")}`;

  const inquiryHref = uniformInquiryHref({
    product,
    color,
    sizes: product.sizes.filter((size) => sizes.includes(size) && uniformStockQuantity(product, color, size) !== 0), // 선택 순서와 무관하게 화면 순서로 전달
    ...(plain ? { methodId: UNIFORM_NO_LOGO.id, quantity } : {}),
  });

  const toggleSize = (size: string) =>
    setSizes((prev) => (prev.includes(size) ? prev.filter((item) => item !== size) : [...prev, size]));

  const editorHref = `/uniform/${product.id}/custom?${new URLSearchParams({
    color,
    sizes: product.sizes.filter((size) => sizes.includes(size) && uniformStockQuantity(product, color, size) !== 0).join(","),
    quantity,
  })}`;

  // 최소 수량은 견적함에서 사이즈별 수량을 합쳐 확인하므로 여기서는 담기를 막지 않는다.
  const addToCart = () => {
    const chosen = product.sizes.length === 0 ? [UNIFORM_FREE_SIZE] : product.sizes.filter((size) => sizes.includes(size) && uniformStockQuantity(product, color, size) !== 0);
    addToUniformCart({ productId: product.id, color, methodId: UNIFORM_NO_LOGO.id, quantities: splitQuantity(Number(quantity), chosen) });
    setAdded(chosen.length > 0
      ? "견적함에 담았습니다. 사이즈별 수량은 견적함에서 조정할 수 있습니다."
      : "견적함에 담았습니다. 견적함에서 사이즈별 수량을 입력해 주세요.");
  };

  return (
    <main className={styles.page}>
      <nav className={styles.crumbs} aria-label="현재 위치">
        <Link href="/uniform">워크업 단체복</Link><span aria-hidden="true">/</span><span aria-current="page">{product.name}</span>
        <Link href="/uniform/cart" className={styles.cartLink}>견적함 ({cartCount})</Link>
      </nav>

      <div className={styles.top}>
        <div className={styles.gallery}>
          <div className={styles.mainImage}>
            {product.images[imageIndex] && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={ikSrc(product.images[imageIndex], 1200)} alt={`${product.name} 사진 ${imageIndex + 1}`} />
            )}
          </div>
          {product.images.length > 1 && (
            <div className={styles.thumbs} role="group" aria-label="상품 사진 선택">
              {product.images.map((url, index) => (
                <button type="button" key={url} aria-pressed={index === imageIndex} aria-label={`사진 ${index + 1} 보기`} onClick={() => setImageIndex(index)}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={ikSrc(url, 160)} alt="" loading="lazy" />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className={styles.info}>
          {product.sku && <p className={styles.sku}>{product.sku}</p>}
          <h1>{product.name}</h1>
          <span className={styles.tag}>자수 가능</span>

          <div className={styles.priceBox}>
            {discount > 0 && <del>{formatWon(product.consumerPrice!)}</del>}
            <p>{discount > 0 && <em>{discount}%</em>}<strong>{formatWon(product.price)}</strong></p>
            <small>위 가격은 장당 기준이며, 확정 금액은 상담 후 안내합니다.</small>
          </div>

          {product.colors.length > 0 && (
            <fieldset>
              <legend>색상{color && ` · ${color}`}</legend>
              <div className={styles.chips}>
                {product.colors.map((item) => (
                  <button type="button" key={item.name} aria-pressed={color === item.name} onClick={() => { setColor(item.name); setSizes((prev) => prev.filter((size) => uniformStockQuantity(product, item.name, size) !== 0)); setAdded(""); }}>
                    <i style={{ background: item.hex }} aria-hidden="true" />{item.name}
                  </button>
                ))}
              </div>
            </fieldset>
          )}

          {product.sizes.length > 0 && (
            <fieldset>
              <legend>사이즈 (여러 개 선택 가능)</legend>
              <div className={styles.chips}>
                {product.sizes.map((size) => (
                  <button type="button" key={size} disabled={uniformStockQuantity(product, color, size) === 0} aria-pressed={sizes.includes(size)} onClick={() => toggleSize(size)}>
                    {size}{uniformStockQuantity(product, color, size) === 0 && " 품절"}
                  </button>
                ))}
              </div>
            </fieldset>
          )}

          <p className={styles.guide}><b>안내</b>최소 {rules.minQuantity}벌부터 1벌 단위로 상담 · 사이즈를 섞어 수량 합산</p>

          <div className={styles.customToggle} role="group" aria-label="커스텀 여부">
            <Link href={editorHref}>커스텀하기</Link>
            <button type="button" aria-pressed={plain} onClick={() => setPlain(true)}>커스텀 없이</button>
          </div>

          {!plain ? (
            <p className={styles.hint}>커스텀하기를 누르면 가공 방식과 위치를 설정합니다. 로고 없이 받으려면 커스텀 없이를 선택하세요.</p>
          ) : (
            <div>
              <label className={styles.quantity}>
                수량(벌)
                <input type="number" inputMode="numeric" min={rules.minQuantity} max={rules.maxQuantity} step={1} value={quantity} onChange={(event) => setQuantity(event.target.value)} />
              </label>
              <p className={styles.hint}>{uniformTiers(rules).map((tier) => `${tier.min}벌 이상 ${tier.rate}%`).join(" · ")} 할인</p>
              <div className={styles.result} aria-live="polite">
                {quote ? (
                  <>
                    <p>{[color, sizes.join(", "), UNIFORM_NO_LOGO.name, `${Number(quantity).toLocaleString("ko-KR")}벌`].filter(Boolean).join(" · ")}</p>
                    <dl>
                      <div><dt>장당 예상 금액</dt><dd>{formatWonRange(quote.unitMin, quote.unitMax)}</dd></div>
                      <div className={styles.total}><dt>예상 합계</dt><dd>{formatWonRange(quote.totalMin, quote.totalMax)}</dd></div>
                    </dl>
                  </>
                ) : (
                  <p>수량은 {rules.minQuantity}벌 이상 {rules.maxQuantity.toLocaleString("ko-KR")}벌 이하의 숫자로 입력해 주세요.</p>
                )}
              </div>
            </div>
          )}

          <p className={styles.added} role="status">{added && <>{added} <Link href="/uniform/cart">견적함 보기</Link></>}</p>
          <div className={styles.actions}>
            <button type="button" className={styles.primary} disabled={!plain} onClick={addToCart}>견적함에 담기</button>
            <Link href={inquiryHref} className={styles.wide}>이 조건으로 바로 문의하기</Link>
            <a href={telHref}>전화 문의</a>
            <StoreConsultButton>매장 상담</StoreConsultButton>
          </div>
        </div>
      </div>

      <div className={styles.tabs} role="tablist" aria-label="상품 정보">
        {TABS.map((item) => (
          <button type="button" role="tab" key={item.id} id={`uniform-tab-${item.id}`} aria-selected={tab === item.id} aria-controls="uniform-panel" onClick={() => setTab(item.id)}>{item.label}</button>
        ))}
      </div>
      <div id="uniform-panel" role="tabpanel" aria-labelledby={`uniform-tab-${tab}`} className={styles.panel}>
        {tab === "info" ? (
          blocks.length > 0 ? blocks.map((block) => (
            <div key={block.id}>
              {block.content?.trim() && <p>{block.content}</p>}
              {block.imageUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={ikSrc(block.imageUrl, 1200)} alt={`${product.name} ${block.type}`} loading="lazy" />
              )}
            </div>
          )) : <p>상세 정보를 준비하고 있습니다.</p>
        ) : guides.length > 0 ? (
          guides.map((guide, index) => <SizeGuideView key={index} guide={guide} productName={product.name} />)
        ) : (
          <p>실측 사이즈표를 준비하고 있습니다. 매장에서 직접 입어 보고 확인해 주세요.</p>
        )}
      </div>
    </main>
  );
}
