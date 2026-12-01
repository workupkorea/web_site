import type { Metadata } from "next";
import { notFound } from "next/navigation";
import UniformPage from "./UniformPage";
import { getFooterConfig } from "@/lib/footer-server";
import { canViewUniform, getUniformConfig, getUniformProducts, uniformMetadata } from "@/lib/uniform-server";

export async function generateMetadata(): Promise<Metadata> {
  return uniformMetadata("워크업 유니폼", "/uniform");
}

export const dynamic = "force-dynamic";

export default async function Page() {
  // 비공개 상태에서는 S관리자에게만 보이고 그 외에는 존재하지 않는 페이지로 처리한다.
  const config = await getUniformConfig();
  if (!(await canViewUniform(config))) notFound();

  const [footer, products] = await Promise.all([getFooterConfig(), getUniformProducts(config)]);
  const kakaoUrl = footer.socialLinks.find((link) => link.platform === "kakao" && link.href.trim())?.href;

  return <UniformPage config={config} products={products} kakaoUrl={kakaoUrl} />;
}
