import Link from "next/link";
import ReelShelf from "@/components/people-preview/ReelShelf";
import { LATEST_EPISODE as latest, PREVIEW_FEED, volLabel } from "@/data/people-preview";

export default function PeoplePreviewPage() {
  return (
    <div className="px-[15px] py-10 md:px-[70px] md:py-14">
      <p className="text-[13px] font-bold tracking-wider text-[#E5541B]">WORKUP MATE</p>
      <h1 className="mt-2 text-[28px] font-bold leading-tight md:text-[42px]">일하는 사람들</h1>
      <p className="mt-3 text-[14px] leading-relaxed text-gray-600">
        작업 현장에서, 캠핑장에서, 거리에서. 워크업 메이트가 각자의 방식으로 입고 남긴 기록입니다.
      </p>
      <p className="mt-2 text-[12px] font-semibold text-gray-400">워커 · 캠퍼 · 패션 · 일상</p>

      <ReelShelf posts={PREVIEW_FEED} />

      <section className="mt-12 border-t border-gray-200 pt-10">
          <p className="text-[13px] font-bold tracking-wider text-[#E5541B]">
            우리 동네 워커 {volLabel(latest.vol)}
          </p>
          <h2 className="mt-2 text-[24px] font-bold md:text-[30px]">{latest.title}</h2>
          <p className="mt-2 max-w-[560px] text-[14px] leading-relaxed text-gray-600">{latest.intro}</p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link href={`/people-preview/region/${latest.slug}`} className="flex min-h-[48px] items-center bg-[#303236] px-6 text-[14px] font-semibold text-white">
              지도에서 만나기
            </Link>
            <Link href="/store" className="flex min-h-[48px] items-center bg-[#E5541B] px-6 text-[14px] font-semibold text-white">
              가까운 매장 찾기
            </Link>
          </div>
        </section>
    </div>
  );
}
