import RegionStory from "@/components/people-preview/RegionStory";
import { LATEST_EPISODE } from "@/data/people-preview";

// 목록 대신 최신 편을 바로 보여준다. 다른 편은 편 안에서 이동한다.
export default function RegionLatestPage() {
  return <RegionStory key={LATEST_EPISODE.slug} episode={LATEST_EPISODE} />;
}
