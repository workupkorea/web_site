import Link from "next/link";
import { episodeLabel, type StreetEpisode } from "@/data/people-street";

// 지도가 아직 없는 편의 화면: 소개 → 인물별 글과 사진 → 매장 안내.
export default function PhotoStory({ episode }: { episode: StreetEpisode }) {
  return (
    <div className="mx-auto max-w-5xl px-4 py-10 md:py-16">
      <p className="text-xs font-bold tracking-[0.18em] text-[#a86a3d]">{episodeLabel(episode)}</p>
      <h1 className="mt-3 whitespace-pre-line text-3xl font-bold leading-tight md:text-5xl">{episode.title}</h1>
      <p className="mt-4 whitespace-pre-line text-sm leading-relaxed text-gray-600 md:text-base">{episode.intro}</p>

      {episode.stories.map((story) => (
        <section key={story.id} className="mt-12 md:mt-20">
          <p className="text-xs font-bold tracking-[0.1em] text-gray-500">{story.spot} · {story.person}님</p>
          <h2 className="mt-2 text-xl font-bold md:text-3xl">{story.title}</h2>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-gray-600">{story.copy}</p>
          <div className="mt-5 grid gap-2 md:grid-cols-3">
            {story.photos.map((photo, i) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={`${photo.url}-${i}`} src={photo.url} alt={`${story.person} ${story.spot} 작업장 사진 ${i + 1}`} loading="lazy"
                className={`aspect-[3/4] w-full object-cover ${photo.hideOnMobile ? "hidden md:block" : ""}`} />
            ))}
          </div>
        </section>
      ))}

      <div className="mt-16 flex justify-center">
        <Link href="/store" className="flex min-h-12 items-center bg-[#303236] px-8 text-sm font-semibold text-white">가까운 매장 찾기</Link>
      </div>
    </div>
  );
}
