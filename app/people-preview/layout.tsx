import type { Metadata } from "next";
import { notFound } from "next/navigation";

export const metadata: Metadata = { title: "일하는 사람들 프리뷰", robots: { index: false, follow: false } };

export default function PeoplePreviewLayout({ children }: { children: React.ReactNode }) {
  // 실수로 push되어도 운영 사이트에는 노출되지 않는다.
  if (process.env.VERCEL_ENV === "production") notFound();

  return (
    <main className="bg-[#FAFAF8] text-[#303236]">
      <p className="pointer-events-none fixed bottom-20 left-2 z-40 bg-[#303236]/85 px-2 py-1 text-[11px] text-white md:bottom-2 md:left-1/2">
        프리뷰 · 모두 샘플
      </p>
      {children}
    </main>
  );
}
