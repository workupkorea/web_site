import Link from "next/link";
import styles from "./hero.module.css";
import { ikSrc } from "@/lib/imageSrc";
import { fillUniformText, type UniformCopy, type UniformProduct, type UniformRules } from "@/lib/uniform";

// 배너에 나란히 세우는 모델컷(왼쪽부터). 대표 사진의 배경색(#EBEBEB)이 배너 바탕과 같아 누끼 없이 이어진다.
// 인원 수에 따라, 해당 자리의 인물이 보이기 시작하는 화면 폭. 값이 없으면 휴대폰부터 보인다.
type From = "md" | "lg" | "xl" | undefined;
const SHOW_FROM: Record<number, From[]> = {
  4: ["md"],
  5: ["lg", undefined, undefined, undefined, "md"],
  6: ["xl", undefined, undefined, undefined, "md", "lg"],
};

export default function UniformHero({ copy, rules, products }: { copy: UniformCopy; rules: UniformRules; products: UniformProduct[] }) {
  const picked = copy.heroModels.flatMap((id) => {
    const product = products.find((p) => p.id === id);
    return product?.images[0] ? [product] : [];
  });
  const lineup = picked.map((product, index) => ({ product, from: SHOW_FROM[picked.length]?.[index] }));

  return (
    <section className={styles.hero}>
      <div className={styles.copy}>
        <h1>{fillUniformText(copy.heroTitle1, rules)} <br />{fillUniformText(copy.heroTitle2, rules)}</h1>
        {copy.heroSubtitle && <p>{fillUniformText(copy.heroSubtitle, rules)}</p>}
        <div className={styles.actions}>
          <a href="#uniform-products" className={styles.primary}>상품 보기</a>
          <Link href="/group-order">견적 문의</Link>
        </div>
      </div>

      <ul className={styles.lineup}>
        {lineup.map(({ product, from }) => (
          <li key={product.id} className={from ? styles[from] : undefined}>
            <Link href={`/uniform/${product.id}`} aria-label={`${product.name} 상품 보기`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={ikSrc(product.images[0], 800)} alt="" loading={from ? "lazy" : "eager"} />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
