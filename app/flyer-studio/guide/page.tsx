import type { Metadata } from "next";
import { redirect } from "next/navigation";
import ShoeGuideAdmin from "@/app/admin/shoe-guide/_components/ShoeGuideAdmin";
import { isAdmin } from "@/lib/admin-auth";
import { getLogoConfig } from "@/lib/logo-server";

export const metadata: Metadata = { title: "안전화 가이드", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

// 전단 스튜디오 안에서 열리는 안전화 가이드 편집 화면(관리자 전용). 사이트 헤더·푸터 없이 단독으로 렌더링한다.
export default async function ShoeGuideInStudioPage() {
  if (!(await isAdmin())) redirect("/member/login?from=flyer");
  // 사이트에 설정된 WORKUP 로고를 표지·용어 페이지에 그대로 쓴다(관리자에서 로고를 바꾸면 함께 바뀜).
  const logo = await getLogoConfig();
  return <ShoeGuideAdmin embedded logoSrc={logo.src} />;
}
