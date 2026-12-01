import Link from "next/link";
import styles from "./uniform.module.css";
import { ikSrc } from "@/lib/imageSrc";
import type { UniformCase, UniformProduct } from "@/lib/uniform";

/** 제작사례 카드 목록. emptySlots 만큼 뒤에 빈칸을 둔다. */
export default function UniformCases({ cases, products, emptySlots = 0 }: { cases: UniformCase[]; products: UniformProduct[]; emptySlots?: number }) {
  return (
    // 좁은 화면의 슬라이드를 키보드로도 넘길 수 있게 포커스를 받는다.
    <ol className={styles.cases} tabIndex={0} aria-label="제작사례 목록">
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
              <div className={styles.caseTop}>
                <em>CASE {String(index + 1).padStart(2, "0")}</em>
                {product && <Link href={`/uniform/${product.id}`} aria-label={`${item.title} 제작상품 보기`}>제작상품 보기</Link>}
              </div>
              <h3>{item.title}</h3>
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
}
