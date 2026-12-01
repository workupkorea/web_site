import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import StoreConsultButton from "../StoreConsult";
import UniformCases from "../UniformCases";
import styles from "../uniform.module.css";
import { canViewUniform, getUniformConfig, getUniformProducts, uniformMetadata } from "@/lib/uniform-server";

/** 공개 전 미리보기에서 빈칸을 포함해 보여줄 칸 수 */
const PREVIEW_SLOTS = 12;

export async function generateMetadata(): Promise<Metadata> {
  return uniformMetadata("유니폼 제작사례", "/uniform/cases");
}

export const dynamic = "force-dynamic";

export default async function Page() {
  const config = await getUniformConfig();
  if (!(await canViewUniform(config))) notFound();

  const products = await getUniformProducts(config);
  const cases = config.cases.filter((item) => item.visible);

  return (
    <main className={styles.page}>
      <section className={`${styles.showcase} ${styles.showcaseFull}`} aria-labelledby="uniform-cases-title">
        <nav className={styles.crumbs} aria-label="현재 위치">
          <Link href="/uniform">워크업 유니폼</Link><span aria-hidden="true">/</span><span aria-current="page">제작사례</span>
        </nav>
        <div className={styles.showcaseHead}>
          <div>
            <h1 id="uniform-cases-title">제작사례</h1>
            {cases.some((item) => item.sample) && <p className={styles.caseNotice}>‘예시’ 표시가 있는 사례는 구성을 보여주기 위해 만든 것으로 실제 제작 내역이 아닙니다.</p>}
          </div>
          <div className={styles.actions}>
            <StoreConsultButton className={styles.secondary}>매장에서 상담하기</StoreConsultButton>
          </div>
        </div>
        <UniformCases cases={cases} products={products} emptySlots={config.published ? 0 : Math.max(0, PREVIEW_SLOTS - cases.length)} />
      </section>
    </main>
  );
}
