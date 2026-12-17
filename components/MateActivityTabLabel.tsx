import { mateActivityNumber, type MateActivity } from "@/lib/mate-activities";
import MateFeedStyleIcon from "./MateFeedStyleIcon";

export default function MateActivityTabLabel({ activity }: {
  activity: Pick<MateActivity, "activity_no" | "display_no" | "target_feed_styles">;
}) {
  return <span className="inline-flex items-center gap-1.5">
    <span>{mateActivityNumber(activity)}회차</span>
    {activity.target_feed_styles?.map((style) => <MateFeedStyleIcon key={style} style={style} />)}
  </span>;
}
