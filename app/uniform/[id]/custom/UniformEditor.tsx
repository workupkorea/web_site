"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import DesignPanel from "./DesignPanel";
import styles from "./editor.module.css";
import { ikSrc } from "@/lib/imageSrc";
import { formatWonRange, type UniformGarment, type UniformProduct, type UniformRules } from "@/lib/uniform";
import { UNIFORM_FREE_SIZE, addToUniformCart, splitQuantity } from "@/lib/uniform-cart";
import {
  UNIFORM_METHOD_SPECS,
  UNIFORM_POSITIONS,
  summarizeUniformDesign,
  type UniformCustomMethodId,
  type UniformDesign,
} from "@/lib/uniform-design";

const GARMENT_PATHS: Record<UniformGarment, string> = {
  top: "M37 17 11 29l7 18 11-4v43h42V43l11 4 7-18-26-12c-2 6-7 9-13 9s-11-3-13-9Z",
  bottom: "M31 14h38l7 74H56l-6-45-6 45H24Z",
};

type Props = { product: UniformProduct; rules: UniformRules; rulesConfirmed: boolean; color: string; sizes: string[]; quantity: number };

export default function UniformEditor({ product, rules, rulesConfirmed, color, sizes, quantity }: Props) {
  const router = useRouter();
  const [methodId, setMethodId] = useState<UniformCustomMethodId | null>(null);
  const [designs, setDesigns] = useState<UniformDesign[]>([]);
  const [editing, setEditing] = useState<string | null>(null);
  const [agreed, setAgreed] = useState(false);

  const spec = methodId ? UNIFORM_METHOD_SPECS[methodId] : null;
  const method = rules.methods.find((m) => m.id === methodId);
  const positions = UNIFORM_POSITIONS[product.garment];
  const editingPosition = positions.find((p) => p.id === editing);
  const total = quantity > 0 ? quantity : rules.minQuantity;
  const chosenSizes = product.sizes.length === 0 ? [UNIFORM_FREE_SIZE] : sizes;
  const ready = !!methodId && designs.length > 0 && agreed && !editing;

  const chooseMethod = (next: UniformCustomMethodId) => {
    if (next === methodId) return;
    if (designs.length > 0 && !window.confirm("가공 방식을 바꾸면 설정한 위치가 초기화됩니다. 바꿀까요?")) return;
    setMethodId(next);
    setDesigns([]);
    setEditing(null);
  };

  const addToCart = () => {
    if (!methodId) return;
    // 위치 표시 순서로 저장해 같은 구성은 같은 항목으로 합쳐지게 한다.
    const ordered = positions.flatMap((p) => designs.filter((d) => d.positionId === p.id));
    addToUniformCart({ productId: product.id, color, methodId, designs: ordered, quantities: splitQuantity(total, chosenSizes) });
    router.push("/uniform/cart");
  };

  const buttonLabel = !methodId ? "가공 방식을 선택해 주세요"
    : editing ? "디자인 선택을 마쳐 주세요"
    : designs.length === 0 ? "가공 위치를 선택해 주세요"
    : !agreed ? "지식재산권 보증에 동의해 주세요"
    : "견적함에 담기";

  return (
    <main className={styles.page}>
      <nav className={styles.crumbs} aria-label="현재 위치">
        <Link href="/uniform">워크업 유니폼</Link><span aria-hidden="true">/</span>
        <Link href={`/uniform/${product.id}`}>{product.name}</Link><span aria-hidden="true">/</span>
        <span aria-current="page">로고 커스텀</span>
      </nav>

      <h1>로고 커스텀 에디터</h1>
      <p className={styles.lead}>가공 위치를 선택하고 위치별로 디자인을 설정하세요. 한 상품에는 가공 방식을 1가지만 쓸 수 있습니다.</p>

      <div className={styles.product}>
        {product.images[0] && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={ikSrc(product.images[0], 160)} alt={product.name} />
        )}
        <div>
          <span>선택한 상품</span>
          <strong>{product.name}</strong>
          <span>{[color, sizes.join(", "), `${total.toLocaleString("ko-KR")}벌`].filter(Boolean).join(" · ")}</span>
        </div>
      </div>

      <p className={styles.guide}><b>안내</b>실시간 미리보기는 제공하지 않습니다. 상담 후 확정 시안을 보내드리며, 시안 승인 후 제작합니다.</p>

      <section>
        <h2><em>1단계</em>가공 방식 선택</h2>
        <p className={styles.hint}>방식을 바꾸면 위치가 초기화됩니다. 작업비는 장당, 가공 위치 1곳 기준{rulesConfirmed ? "" : " 예시"} 금액대입니다.</p>
        <div className={styles.methods}>
          {rules.methods.map((item) => {
            const itemId: UniformCustomMethodId = item.id;
            return (
              <label key={item.id} className={methodId === item.id ? styles.selected : undefined}>
                <span className={styles.radioRow}>
                  <input type="radio" name="uniform-method" checked={methodId === item.id} onChange={() => chooseMethod(itemId)} />
                  <strong>{item.name}</strong>
                </span>
                {/* 표현 예시는 이미지가 아니라 원단 느낌의 배경과 글자로 그린다. */}
                <span className={`${styles.swatch} ${styles[item.id]}`} aria-hidden="true">WORKUP<br />UNIFORM</span>
                <small>{UNIFORM_METHOD_SPECS[itemId].feature}</small>
                <b>장당 {formatWonRange(item.feeMin, item.feeMax)}</b>
              </label>
            );
          })}
        </div>
      </section>

      <section>
        <h2><em>2단계</em>가공 위치 선택</h2>
        <p className={styles.hint}>
          {spec ? `위치를 눌러 디자인을 설정하세요. 최대 ${spec.maxPositions}곳 (현재 ${designs.length}곳)` : "가공 방식을 먼저 선택해 주세요."}
        </p>
        <ul className={styles.positions}>
          {positions.map((position) => {
            const design = designs.find((d) => d.positionId === position.id);
            const full = !!spec && !design && designs.length >= spec.maxPositions;
            return (
              <li key={position.id} className={design || editing === position.id ? styles.selected : undefined}>
                <strong>{position.name}</strong>
                <svg viewBox="0 0 100 100" role="img" aria-label={`${position.back ? "뒷면" : "앞면"} ${position.name} 위치`}>
                  <path d={GARMENT_PATHS[product.garment]} />
                  <circle className={design ? styles.dotOn : undefined} cx={position.dot[0]} cy={position.dot[1]} r="4" />
                </svg>
                {!spec ? <p>가공 방식을 먼저 선택해 주세요</p>
                  : design && methodId && method ? <p>{summarizeUniformDesign(design, methodId, method.name)}</p>
                  : full ? <p>선택 가능한 위치 수를 모두 사용했습니다</p>
                  : null}
                {design ? (
                  <button type="button" aria-label={`${position.name} 해지하기`} onClick={() => setDesigns((prev) => prev.filter((d) => d !== design))}>해지하기</button>
                ) : (
                  <button type="button" disabled={!spec || full} aria-label={`${position.name} 디자인 선택하기`} onClick={() => setEditing(position.id)}>디자인 선택하기</button>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      {methodId && editingPosition && (
        <DesignPanel
          key={`${methodId}-${editingPosition.id}`}
          methodId={methodId}
          positionId={editingPosition.id}
          positionName={editingPosition.name}
          onCancel={() => setEditing(null)}
          onApply={(design) => {
            setDesigns((prev) => [...prev.filter((d) => d.positionId !== design.positionId), design]);
            setEditing(null);
          }}
        />
      )}

      <div className={styles.consent}>
        <label>
          <input type="checkbox" checked={agreed} onChange={(event) => setAgreed(event.target.checked)} />
          (필수) 업로드한 로고와 문구가 제3자의 지식재산권을 침해하지 않음을 보증합니다.
        </label>
      </div>
      <Link href="/terms" target="_blank" className={styles.terms}>이용약관 보기</Link>

      <div className={styles.footer}>
        <Link href={`/uniform/${product.id}`}>이전</Link>
        <button type="button" disabled={!ready} onClick={addToCart}>{buttonLabel}</button>
      </div>
      <ul className={styles.notes}>
        <li>
          {chosenSizes.length > 0 ? `${total.toLocaleString("ko-KR")}벌을 선택한 사이즈에 나눠 담습니다.` : "사이즈별 수량은 견적함에서 입력해 주세요."}
        </li>
        {method && designs.length > 0 && <li>작업비 장당 {formatWonRange(method.feeMin * designs.length, method.feeMax * designs.length)} ({designs.length}곳)</li>}
        <li>로고 파일은 이 브라우저에 보관했다가 견적 문의를 제출할 때 함께 첨부합니다.</li>
      </ul>
    </main>
  );
}
