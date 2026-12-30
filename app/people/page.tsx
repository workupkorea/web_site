import type { Metadata } from "next";
import { notFound } from "next/navigation";
import EpisodeView from "@/components/people-preview/EpisodeView";
import { pageMetadata } from "@/lib/seo";
import { getSiteSection } from "@/lib/site-settings";
import { publishedEpisodes, STREET_SECTION, type StreetConfig } from "@/data/people-street";

// /people 은 가장 최신 VOL 의 공개 편을 보여준다.
const load = async () => publishedEpisodes(await getSiteSection<StreetConfig>(STREET_SECTION));

export async function generateMetadata(): Promise<Metadata> {
  const latest = (await load()).at(-1);
  return pageMetadata({
    title: latest ? `일하는 사람들 - ${latest.area}` : "일하는 사람들",
    description: latest?.intro.replace(/\n/g, " ") || "자신의 자리를 지켜온 사람들의 일과 일터를 기록합니다.",
    path: "/people",
  });
}

// 기존 메이트 인터뷰(components/PeopleGrid)는 숨김 상태 — 되돌리려면 이 파일의 이전 버전을 복원한다.
export default async function PeoplePage() {
  const episodes = await load();
  const latest = episodes.at(-1);
  if (!latest) notFound();
  return <EpisodeView episode={latest} episodes={episodes} />;
}
