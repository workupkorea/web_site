import Link from "next/link";
import DaeguStoreStory from "./DaeguStoreStory";
import PhotoStory from "./PhotoStory";
import { getPublicStores } from "@/lib/publicStores";
import { episodeSlug, STREET_MAP_IDS, volNumber, type StreetEpisode } from "@/data/people-street";

export default async function EpisodeView({ episode, episodes }: { episode: StreetEpisode; episodes: StreetEpisode[] }) {
  return (
    <main className="bg-[#FAFAF8] text-[#303236]">
      {STREET_MAP_IDS.has(episode.id)
        ? <DaeguStoreStory episode={episode} storeRecords={await getPublicStores("대구")} />
        : <PhotoStory episode={episode} />}
      {episodes.length > 1 && (
        <nav aria-label="시리즈 다른 편" className="mx-auto flex max-w-5xl flex-wrap justify-center gap-2 px-4 py-6">
          {episodes.map((e) => (
            <Link key={e.id} href={`/people/${episodeSlug(e.vol)}`} aria-current={e.id === episode.id ? "page" : undefined}
              className={`flex min-h-11 items-center border px-4 text-sm font-semibold ${e.id === episode.id ? "border-[#303236] bg-[#303236] text-white" : "border-gray-300 text-[#303236]"}`}>
              VOL.{volNumber(e.vol)} {e.area}
            </Link>
          ))}
        </nav>
      )}
    </main>
  );
}
