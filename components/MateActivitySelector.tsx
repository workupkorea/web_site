import type { ReactNode } from "react";
import Link from "next/link";
import { MATE_STYLES, formatMateShortDate } from "@/lib/mate";
import { formatMateWon, mateActivityCosts, mateActivityNumber, mateActivityStatus, type MateActivity, type MateActivityProgress } from "@/lib/mate-activities";
import MateFeedStyleIcon from "./MateFeedStyleIcon";

/** 회차 번호를 고르고, 그 회차에 영역별로 등록한 활동 중 하나를 고른다. */
export default function MateActivitySelector({ activities, progress, opened, adding, href, addAreaHref, actions }: {
  activities: MateActivity[]; progress: MateActivityProgress[]; opened: number | null; href: (activity: number) => string;
  /** 스타일을 추가하는 중인 회차 번호 */
  adding?: number;
  addAreaHref: (number: number) => string;
  /** 번호 옆에 함께 놓을 버튼(인원 추가) */
  actions?: ReactNode;
}) {
  const groups = new Map<number, MateActivity[]>();
  for (const activity of [...activities].sort((a, b) => a.activity_no - b.activity_no)) {
    const number = mateActivityNumber(activity);
    groups.set(number, [...(groups.get(number) ?? []), activity]);
  }
  const numbers = [...groups.keys()].sort((a, b) => a - b);
  const current = activities.find((activity) => activity.activity_no === opened);
  const number = current ? mateActivityNumber(current) : adding ?? numbers[numbers.length - 1];
  const areas = groups.get(number) ?? [];
  const stats = new Map(progress.map((entry) => [entry.activity_no, entry]));
  const totals = areas.reduce((sum, activity) => {
    const entry = stats.get(activity.activity_no);
    return entry ? { joined: sum.joined + entry.joined, eligible: sum.eligible + entry.eligible, cost: sum.cost + (mateActivityCosts(entry)?.total ?? 0) } : sum;
  }, { joined: 0, eligible: 0, cost: 0 });

  return (
    <nav aria-label="활동 회차 선택" className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex max-w-full gap-1 overflow-x-auto rounded-md bg-slate-100 p-0.5">
          {numbers.map((value) => {
            const list = groups.get(value)!;
            const target = list.find((activity) => activity.published && !activity.closed_at) ?? list[0];
            return <Link key={value} href={href(target.activity_no)} scroll={false} prefetch={false} aria-current={value === number ? "true" : undefined}
              className={`inline-flex min-h-9 items-center whitespace-nowrap rounded px-4 text-sm font-bold ${value === number ? "bg-white text-blue-800 shadow-sm" : "text-slate-600 hover:text-slate-900"}`}>{value}회차</Link>;
          })}
        </div>
        <Link href={addAreaHref(number)} scroll={false} prefetch={false} aria-label={`${number}회차에 스타일 추가`} aria-current={adding ? "true" : undefined}
          className={`inline-flex min-h-9 items-center whitespace-nowrap rounded-md border px-3 text-sm font-bold ${adding ? "border-blue-800 bg-blue-800 text-white" : "border-slate-300 bg-white text-slate-800 hover:bg-slate-50"}`}>스타일 추가</Link>
        {actions}
        <span className="ml-auto text-xs text-slate-600 tabular-nums">{number}회차 합계 · 참여 {totals.joined}/{totals.eligible} · 총비용 {formatMateWon(totals.cost)}</span>
      </div>
      <div className="grid gap-2 md:grid-cols-3">
        {areas.map((activity) => {
          const active = activity.activity_no === opened;
          const entry = stats.get(activity.activity_no);
          const styles = activity.target_feed_styles ?? [];
          const status = mateActivityStatus(activity);
          return <Link key={activity.activity_no} href={href(activity.activity_no)} scroll={false} prefetch={false} aria-current={active ? "page" : undefined}
            className={`min-w-0 rounded-lg border px-3 py-2 ${active ? "border-blue-600 bg-blue-50" : "border-slate-200 bg-white hover:bg-slate-50"}`}>
            <span className="flex items-center gap-1.5">
              {styles.map((style) => <MateFeedStyleIcon key={style} style={style} />)}
              <span className="truncate text-sm font-bold text-slate-900">{styles.length ? styles.map((style) => MATE_STYLES[style]).join(" / ") : "전체 대상"}</span>
              <span className={`ml-auto shrink-0 rounded px-1.5 text-[11px] font-bold leading-5 ${activity.published && !activity.closed_at ? "bg-emerald-600 text-white" : "bg-slate-100 text-slate-700"}`}>{status}</span>
            </span>
            <span className="mt-0.5 block truncate text-xs text-slate-600 tabular-nums">
              {activity.response_deadline ? `${formatMateShortDate(activity.response_deadline)} 마감` : "마감 미정"}
              {entry && ` · 참여 ${entry.joined}/${entry.eligible} · 결과물 ${entry.submitted}`}
            </span>
          </Link>;
        })}
      </div>
    </nav>
  );
}
