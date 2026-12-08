import type { Metadata } from "next";
import DaeguStoreStory from "@/components/people-preview/DaeguStoreStory";
import { getPublicStores } from "@/lib/publicStores";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "일하는 사람들 - 대구 북성로",
  description: "대구 북성로에서 자신의 자리를 지켜온 사람들의 일과 일터를 만나고, 가까운 워크업 대구 매장을 확인하세요.",
  path: "/people",
});

// 기존 메이트 인터뷰(components/PeopleGrid)는 숨김 상태 — 되돌리려면 이 파일의 이전 버전을 복원한다.
export default async function PeoplePage() {
  const storeRecords = await getPublicStores("대구");

  return (
    <main className="bg-[#FAFAF8] text-[#303236]">
      <DaeguStoreStory storeRecords={storeRecords} />
    </main>
  );
}
