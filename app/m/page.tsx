import type { Metadata } from "next";
import MateParticipantPortal from "@/components/MateParticipantPortal";
import { notFound } from "next/navigation";
import { parseRound } from "@/lib/mate";
import { mateActivityImageHref } from "@/lib/mate-activities";
import MateActivityImage from "@/components/MateActivityImage";

export const metadata: Metadata = {
  title: "워크업 메이트 개인 활동",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function MateShortParticipantPage({ searchParams }: {
  searchParams: Promise<{ view?: string; round?: string; activity?: string; v?: string }>;
}) {
  const query = await searchParams;
  if (query.view === "image") {
    const round = parseRound(query.round);
    const activity = parseRound(query.activity);
    if (!round || !activity || (query.v && !/^[0-9a-f-]{36}$/i.test(query.v))) notFound();
    return <main className="min-h-dvh overflow-auto bg-stone-100 px-2 py-3">
      <p className="px-2 text-xs text-slate-600">제품 이미지 · 원본 크기로 표시됩니다. 큰 이미지는 스크롤해서 확인하세요.</p>
      <MateActivityImage url={mateActivityImageHref(round, activity, query.v ?? "")} alt="메이트 제품 이미지" enlarged />
    </main>;
  }
  return <MateParticipantPortal />;
}
