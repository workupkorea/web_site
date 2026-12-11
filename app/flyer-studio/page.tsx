import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getPrintStudioMember } from "@/lib/admin-auth";

export const metadata: Metadata = { title: "전단 스튜디오", robots: { index: false, follow: false } };

// 점주용 진입 화면. 관리자 화면(/admin)은 점주가 들어갈 수 없어 별도 경로로 연다.
export default async function FlyerStudioPage() {
  if (!(await getPrintStudioMember())) redirect("/member/login?from=flyer");
  return <iframe src="/api/admin/print-studio/editor" title="WORKUP 전단 스튜디오" className="fixed inset-0 z-[9999] h-dvh w-full border-0 bg-white" allow="clipboard-write" />;
}
