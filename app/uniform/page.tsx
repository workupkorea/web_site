import type { Metadata } from "next";
import { notFound } from "next/navigation";
import UniformPage from "./UniformPage";
import { getFooterConfig } from "@/lib/footer-server";
import { canViewUniform, getUniformConfig, getUniformHeroPants, getUniformProducts, uniformMetadata } from "@/lib/uniform-server";

export async function generateMetadata(): Promise<Metadata> {
  return uniformMetadata("워크업 단체복", "/uniform");
}

export const dynamic = "force-dynamic";

export default async function Page() {
  // 비공개 상태에서는 관리자에게만 보이고 그 외에는 존재하지 않는 페이지로 처리한다.
  const config = await getUniformConfig();
  if (!(await canViewUniform(config))) notFound();

  const [footer, products] = await Promise.all([getFooterConfig(), getUniformProducts(config)]);
  const heroPants = await getUniformHeroPants(products);
  const kakaoUrl = footer.socialLinks.find((link) => link.platform === "kakao" && link.href.trim())?.href;

  return <UniformPage config={config} products={products} heroPants={heroPants} kakaoUrl={kakaoUrl} />;
}
