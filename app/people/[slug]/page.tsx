import type { Metadata } from "next";
import { notFound } from "next/navigation";
import EpisodeView from "@/components/people-preview/EpisodeView";
import { pageMetadata } from "@/lib/seo";
import { getSiteSection } from "@/lib/site-settings";
import { episodeSlug, publishedEpisodes, STREET_SECTION, type StreetConfig } from "@/data/people-street";

type Props = { params: Promise<{ slug: string }> };

async function load(params: Props["params"]) {
  const { slug } = await params;
  const episodes = publishedEpisodes(await getSiteSection<StreetConfig>(STREET_SECTION));
  return { episodes, episode: episodes.find((e) => episodeSlug(e.vol) === slug) };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { episodes, episode } = await load(params);
  if (!episode) return {};
  return pageMetadata({
    title: `일하는 사람들 - ${episode.area}`,
    description: episode.intro.replace(/\n/g, " "),
    path: episode.id === episodes.at(-1)?.id ? "/people" : `/people/${episodeSlug(episode.vol)}`,
  });
}

export default async function PeopleEpisodePage({ params }: Props) {
  const { episodes, episode } = await load(params);
  if (!episode) notFound();
  return <EpisodeView episode={episode} episodes={episodes} />;
}
