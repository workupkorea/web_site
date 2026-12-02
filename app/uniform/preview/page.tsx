// 관리자 '화면 구성' 탭의 미리보기 틀(관리자 전용). 저장 전 설정을 받아 실제 화면 그대로 그린다.
import { notFound } from "next/navigation";
import UniformPreview from "./UniformPreview";
import { isAdmin } from "@/lib/admin-auth";
import { getFooterConfig } from "@/lib/footer-server";

export const metadata = { title: "단체주문 미리보기", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function Page() {
  if (!(await isAdmin())) notFound();
  const footer = await getFooterConfig();
  const kakaoUrl = footer.socialLinks.find((link) => link.platform === "kakao" && link.href.trim())?.href;
  return <UniformPreview kakaoUrl={kakaoUrl} />;
}
