import { notFound } from "next/navigation";
import RegionStory from "@/components/people-preview/RegionStory";
import { REGION_EPISODES } from "@/data/people-preview";

export default async function RegionEpisodePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const episode = REGION_EPISODES.find((e) => e.slug === slug);
  if (!episode) notFound();
  return <RegionStory key={episode.slug} episode={episode} />;
}
