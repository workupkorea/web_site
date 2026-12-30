import { BUKSEONGNO_EPISODE } from "@/data/people-street";
import { notFound } from "next/navigation";
import RegionStory from "@/components/people-preview/RegionStory";
import DaeguStoreStory from "@/components/people-preview/DaeguStoreStory";
import { BUKSEONGNO_REAL, REGION_EPISODES } from "@/data/people-preview";
import { getPublicStores } from "@/lib/publicStores";

// ?v=follow 는 지도 자동 이동 시안, ?v=real 은 북성로 실제 촬영지 시안
export default async function RegionEpisodePage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ v?: string }>;
}) {
  const { slug } = await params;
  const { v } = await searchParams;
  if (slug === "daegu-stores" || (slug === BUKSEONGNO_REAL.slug && v === "real")) {
    const storeRecords = await getPublicStores("대구");
    return <DaeguStoreStory episode={BUKSEONGNO_EPISODE} storeRecords={storeRecords} />;
  }
  const real = v === "local" && slug === BUKSEONGNO_REAL.slug;
  const episode = real ? BUKSEONGNO_REAL : REGION_EPISODES.find((e) => e.slug === slug);
  if (!episode) notFound();
  return <RegionStory key={`${episode.slug}-${v ?? ""}`} episode={episode} follow={real || v === "follow"} projectSpots={real} />;
}
