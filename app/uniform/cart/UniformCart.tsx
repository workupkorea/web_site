"use client";

import Link from "next/link";
import { useState } from "react";
import styles from "./cart.module.css";
import StoreConsultButton from "../StoreConsult";
import { ikSrc } from "@/lib/imageSrc";
import {
  formatWon,
  uniformStockQuantity,
  formatWonRange,
  type UniformProduct,
  type UniformRules,
} from "@/lib/uniform";
import {
  UNIFORM_FREE_SIZE,
  cartItemKey,
  cartItemQuantity,
  clampQuantity,
  isCustomItem,
  saveUniformCart,
  summarizeUniformCart,
  uniformCartInquiry,
  useUniformCart,
  type UniformCartItem,
  type UniformCartLine,
} from "@/lib/uniform-cart";
import type { UniformSupplier } from "@/lib/uniform-quote-pdf";
import { uniformDesignFields, type UniformCustomMethodId } from "@/lib/uniform-design";

type CartProps = { products: UniformProduct[]; supplier: UniformSupplier; rules: UniformRules; rulesConfirmed: boolean };

export default function UniformCart({ products, supplier, rules, rulesConfirmed }: CartProps) {
  const phone = supplier.phone;
  const items = useUniformCart();
  const [chosenTab, setTab] = useState<boolean | null>(null); // true = 커스텀 상품
  const [unchecked, setUnchecked] = useState<string[]>([]);
  const [pdfState, setPdfState] = useState<"idle" | "making" | "failed">("idle");
  const [pdfLink, setPdfLink] = useState(""); // 새 탭이 차단된 경우의 대체 링크

  // 노출이 끝난 상품은 목록에서 제외한다.
  const lines: UniformCartLine[] = items.flatMap((item) => {
    const product = products.find((p) => p.id === item.productId);
    if (!product) return [];
    // 품절된 사이즈에 담겨 있던 수량은 견적에서 제외한다.
    const quantities = Object.fromEntries(Object.entries(item.quantities).filter(([size]) => uniformStockQuantity(product, item.color, size) !== 0));
    return [{ item: { ...item, quantities }, product }];
  });
  const customCount = lines.filter((line) => isCustomItem(line.item)).length;
  const tab = chosenTab ?? (customCount > 0 || lines.length === 0);
  const tabLines = lines.filter((line) => isCustomItem(line.item) === tab);
  const selected = tabLines.filter((line) => !unchecked.includes(cartItemKey(line.item)));
  const summary = summarizeUniformCart(selected, rules);
  const inquiry = uniformCartInquiry(summary, tab);
  const allSelected = tabLines.length > 0 && selected.length === tabLines.length;
  const telHref = `tel:${phone.replace(/[^0-9+]/g, "")}`;

  const setChecked = (keys: string[], checked: boolean) =>
    setUnchecked((prev) => (checked ? prev.filter((key) => !keys.includes(key)) : [...new Set([...prev, ...keys])]));

  const remove = (targets: UniformCartLine[]) => {
    const keys = targets.map((line) => cartItemKey(line.item));
    saveUniformCart(items.filter((item) => !keys.includes(cartItemKey(item))));
    setChecked(keys, true);
  };

  const update = (target: UniformCartItem, next: UniformCartItem) => {
    const key = cartItemKey(target);
    saveUniformCart(items.map((item) => (cartItemKey(item) === key ? next : item)));
  };

  const openPdf = async () => {
    // 팝업 차단을 피하려면 클릭 직후에 탭을 먼저 열어야 한다.
    const viewer = window.open("", "_blank");
    if (viewer) viewer.document.body.textContent = "견적서를 만들고 있습니다…";
    setPdfState("making");
    setPdfLink("");
    try {
      const { createUniformQuotePdf } = await import("@/lib/uniform-quote-pdf");
      const url = URL.createObjectURL(await createUniformQuotePdf({ summary, custom: tab, supplier, rulesConfirmed }));
      if (viewer && !viewer.closed) viewer.location.replace(url);
      else setPdfLink(url);
      setPdfState("idle");
    } catch (error) {
      console.error("[uniform] 견적서 PDF 생성 실패:", error);
      viewer?.close();
      setPdfState("failed");
    }
  };

  return (
    <main className={styles.page}>
      <nav className={styles.crumbs} aria-label="현재 위치">
        <Link href="/uniform">워크업 단체복</Link><span aria-hidden="true">/</span><span aria-current="page">견적함</span>
      </nav>
      <h1>견적함</h1>

      <div className={styles.layout}>
        <div className={styles.list}>
          <div className={styles.guide}>
            <b>안내</b>
            <ul>
              <li>같은 상품의 선택 수량 합계가 <strong>{rules.minQuantity}벌 이상</strong>이어야 견적서와 문의를 만들 수 있습니다.</li>
              <li>커스텀 상품과 일반 상품은 따로 견적을 냅니다. 담은 내용은 이 브라우저에만 저장됩니다.</li>
            </ul>
          </div>

          <div className={styles.tabs} role="group" aria-label="상품 구분">
            {[true, false].map((custom) => (
              <button type="button" key={String(custom)} aria-pressed={tab === custom} onClick={() => setTab(custom)}>
                {custom ? "커스텀 상품" : "일반 상품"}({custom ? customCount : lines.length - customCount})
              </button>
            ))}
          </div>

          {tabLines.length === 0 ? (
            <div className={styles.emptyBox}>
              <p>담은 상품이 없습니다.</p>
              <Link href="/uniform">상품 보러 가기</Link>
            </div>
          ) : (
            <>
              <div className={styles.toolbar}>
                <label>
                  <input type="checkbox" checked={allSelected} onChange={(event) => setChecked(tabLines.map((line) => cartItemKey(line.item)), event.target.checked)} />
                  전체 선택 <em>{selected.length}개 선택됨</em>
                </label>
                <div>
                  <button type="button" disabled={selected.length === 0} onClick={() => remove(selected)}>선택 삭제</button>
                  <button type="button" onClick={() => remove(tabLines)}>전체 삭제</button>
                </div>
              </div>

              {tabLines.map((line) => (
                <CartCard
                  key={cartItemKey(line.item)}
                  line={line}
                  rules={rules}
                  checked={!unchecked.includes(cartItemKey(line.item))}
                  short={summary.invalidProducts.includes(line.product.id) && !unchecked.includes(cartItemKey(line.item))}
                  onCheck={(checked) => setChecked([cartItemKey(line.item)], checked)}
                  onRemove={() => remove([line])}
                  onChange={(next) => update(line.item, next)}
                />
              ))}
            </>
          )}
        </div>

        <aside className={styles.aside} aria-label="견적 요약">
          <div className={styles.summary} aria-live="polite">
            <h2>견적 요약</h2>
            <dl>
              <div><dt>품목 수</dt><dd>{summary.count}개</dd></div>
              <div><dt>총 수량</dt><dd>{summary.quantity.toLocaleString("ko-KR")}벌</dd></div>
              <div><dt>상품 금액</dt><dd>{formatWon(summary.goods)}</dd></div>
              <div><dt>{summary.discountLabel}</dt><dd>{summary.discount > 0 ? `-${formatWon(summary.discount)}` : formatWon(0)}</dd></div>
              <div><dt>커스텀 작업비</dt><dd>{formatWonRange(summary.feeMin, summary.feeMax)}</dd></div>
              <div className={styles.total}><dt>예상 합계</dt><dd>{formatWonRange(summary.totalMin, summary.totalMax)}</dd></div>
            </dl>
          </div>

          {summary.stockErrors.map((error) => <p key={error} className={styles.warn} role="alert">{error}</p>)}
          {!summary.ready && summary.stockErrors.length === 0 && (
            <p className={styles.warn}>
              {summary.count === 0
                ? "견적을 낼 상품을 선택해 주세요."
                : `상품별 수량을 ${rules.minQuantity}벌 이상 ${rules.maxQuantity.toLocaleString("ko-KR")}벌 이하로 맞춰 주세요.`}
            </p>
          )}
          <div className={styles.actions}>
            <button type="button" disabled={!summary.ready || pdfState === "making"} onClick={openPdf}>
              {pdfState === "making" ? "만드는 중…" : "견적서 PDF"}
            </button>
            {summary.ready
              ? <Link href={inquiry.href} className={styles.primary}>견적 문의하기</Link>
              : <button type="button" className={styles.primary} disabled>견적 문의하기</button>}
          </div>
          {pdfState === "failed" && <p className={styles.warn} role="alert">견적서를 만들지 못했습니다. 잠시 후 다시 눌러 주세요.</p>}
          {pdfLink && <p className={styles.notes}><a href={pdfLink} download="workup-uniform-quote.pdf">새 탭이 차단됐습니다. 견적서 내려받기</a></p>}
          {summary.ready && inquiry.truncated && <p className={styles.warn}>내용이 길어 문의서에는 일부만 입력됩니다. PDF 견적서를 저장해 함께 전달해 주세요.</p>}
          <ul className={styles.notes}>
            <li>재고는 실시간 정보가 아니며, ‘문의’ 사이즈는 상담할 때 확인해 드립니다.</li>
            <li>예상 금액이며 부가세·재고·로고 조건에 따라 상담 후 확정합니다.</li>
            <li>견적서 PDF는 새 탭에서 열리며, 거기에서 내려받거나 인쇄할 수 있습니다.</li>
            <li><a href={telHref}>전화 문의 {phone}</a> · <StoreConsultButton className={styles.linkButton}>매장 선택해 상담</StoreConsultButton></li>
          </ul>
        </aside>
      </div>
    </main>
  );
}

function CartCard({ line: { item, product }, rules, checked, short, onCheck, onRemove, onChange }: {
  line: UniformCartLine;
  rules: UniformRules;
  checked: boolean;
  short: boolean;
  onCheck: (checked: boolean) => void;
  onRemove: () => void;
  onChange: (next: UniformCartItem) => void;
}) {
  const sizes = product.sizes.length > 0 ? product.sizes : [UNIFORM_FREE_SIZE];
  const methodName = rules.methods.find((m) => m.id === item.methodId)?.name ?? "";
  const setSize = (size: string, value: number) =>
    onChange({ ...item, quantities: { ...item.quantities, [size]: clampQuantity(value, Math.min(rules.maxQuantity, uniformStockQuantity(product, item.color, size) ?? rules.maxQuantity)) } });

  return (
    <article className={styles.card}>
      <header>
        <label className={styles.check}>
          <input type="checkbox" checked={checked} onChange={(event) => onCheck(event.target.checked)} aria-label={`${product.name} 선택`} />
        </label>
        <Link href={`/uniform/${product.id}`} className={styles.photo}>
          {product.images[0] && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={ikSrc(product.images[0], 160)} alt={product.name} />
          )}
        </Link>
        <div className={styles.name}>
          {product.sku && <p>{product.sku}</p>}
          <h2>{product.name}</h2>
          <p>{[item.color, `장당 ${formatWon(product.price)}`].filter(Boolean).join(" · ")}</p>
        </div>
        <button type="button" onClick={onRemove} aria-label={`${product.name} 삭제`}>삭제</button>
      </header>

      <div className={styles.method}>
        <span>커스텀</span>
        {isCustomItem(item) ? (
          <div>
            {item.designs?.length ? item.designs.map((design) => (
              <dl key={design.positionId}>
                {uniformDesignFields(design, item.methodId as UniformCustomMethodId, methodName).map((field) => (
                  <div key={field.label}><dt>{field.label}</dt><dd>{field.value}</dd></div>
                ))}
              </dl>
            )) : (
              <dl>
                <div><dt>방식</dt><dd>{methodName}</dd></div>
                <div><dt>위치</dt><dd>1곳 기준 (디자인 미설정)</dd></div>
              </dl>
            )}
            <Link href={`/uniform/${product.id}/custom?color=${encodeURIComponent(item.color)}`}>다른 디자인으로 추가</Link>
          </div>
        ) : <p>커스텀 없음</p>}
      </div>

      <table>
        <thead><tr><th scope="col">사이즈</th><th scope="col">수량</th><th scope="col">재고</th></tr></thead>
        <tbody>
          {sizes.map((size) => {
            const value = item.quantities[size] ?? 0;
            const stock = uniformStockQuantity(product, item.color, size);
            const soldOut = stock === 0;
            const maximum = Math.min(rules.maxQuantity, stock ?? rules.maxQuantity);
            return (
              <tr key={size}>
                <th scope="row">{size}</th>
                <td>
                  <div className={styles.stepper}>
                    <button type="button" aria-label={`${size} 수량 줄이기`} disabled={soldOut || value <= 0} onClick={() => setSize(size, value - 1)}>−</button>
                    <input type="number" inputMode="numeric" disabled={soldOut} min={0} max={maximum} value={value} aria-label={`${product.name} ${size} 수량`} onFocus={(event) => event.target.select()} onChange={(event) => setSize(size, Number(event.target.value))} />
                    <button type="button" aria-label={`${size} 수량 늘리기`} disabled={soldOut || value >= maximum} onClick={() => setSize(size, value + 1)}>+</button>
                  </div>
                </td>
                <td className={soldOut ? styles.soldOut : styles.stock}>{soldOut ? "품절" : stock === null ? "문의" : `${stock.toLocaleString("ko-KR")}벌`}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className={short ? styles.short : styles.subtotal}>
        합계 {cartItemQuantity(item).toLocaleString("ko-KR")}벌
        {short && ` · 이 상품은 ${rules.minQuantity}벌 이상 필요합니다.`}
      </p>
    </article>
  );
}
