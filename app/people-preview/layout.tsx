import type { Metadata } from "next";
import { notFound } from "next/navigation";

export const metadata: Metadata = { title: "일하는 사람들 프리뷰", robots: { index: false, follow: false } };

export default function PeoplePreviewLayout({ children }: { children: React.ReactNode }) {
  // 실수로 push되어도 운영 사이트에는 노출되지 않는다.
  if (process.env.VERCEL_ENV === "production") notFound();

  return (
    <main className="bg-[#FAFAF8] text-[#303236]">
      {children}
    </main>
  );
}
