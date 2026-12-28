import { type ReactNode } from "react";
import { MateSettingsButton, MateSettingsSlot, MateSettingsPanel, MateSettingsProvider } from "@/components/MateSettingsToggle";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import MateFeedStyleIcon from "@/components/MateFeedStyleIcon";
import MateResponseEditor, { MateEditOnly, MateInlineEditSwitch, MateResultEditor, MateTableEditProvider, MateResponseRow, MateResponseNameCell } from "@/components/MateResponseEditor";
import MateResultComment from "@/components/MateResultComment";
import MateStarRating from "@/components/MateStarRating";
import { MateItemPager } from "@/components/MateItemPager";
import { MateRoundAddButton, MateRoundAddPanel, MateRoundRemove } from "@/components/MateRoundMembers";
import MateActionForm from "@/components/MateActionForm";
import MateActivityImageField from "@/components/MateActivityImageField";
import MateActivityProductsField from "@/components/MateActivityProductsField";
import MateActivityDeleteButton from "@/components/MateActivityDeleteButton";
import { mateActivityNumber, mateActivityLabel, mateDeadlinePassed } from "@/lib/mate-activities";
import MateActivityTabLabel from "@/components/MateActivityTabLabel";
import { issuedMateParticipantPath } from "@/components/MateParticipantLink";
import { isAdmin } from "@/lib/admin-auth";
import { MATE_GENDERS, MATE_STYLES, formatMateDateTime, formatMatePhone, formatMateShortDate, mateSnsHref, mateSnsText, mateSnsIsBlog, parseRound } from "@/lib/mate";
import { listMateActivities, listMateActivityProgress, listMateActivityResponses, listMateAssignments, listMateResponseEdits } from "@/lib/mate-activity-server";
import { formatMateWon, MATE_SHIPPING_COST, mateActivityCosts, mateActivityStatus,
  mateActivityFor, mateActivityProducts, mateDeadlineLabel, matePickCount, mateInstagramResultUrl, mateResponseProducts, type MateActivity, type MateActivityProgress } from "@/lib/mate-activities";
import { listMateApplications, listMateRounds } from "@/lib/mate-server";
import { listMateComments, listMateRatings } from "@/lib/mate-rating-server";
import { mateRatingKey } from "@/lib/mate-ratings";
import ActivitySummary from "./activity-summary";
import { changeMateActivityClosure } from "./actions";

const panel = "min-w-0 py-3";
const button = "inline-flex min-h-11 items-center justify-center rounded-md bg-slate-900 px-4 py-2 font-bold text-white disabled:opacity-60";
const outline = "inline-flex min-h-11 items-center justify-center rounded-md border border-slate-300 px-4 py-2 font-bold hover:bg-slate-50";
const pageSize = 25;
const rosterLimit = 1000;

export type ActivitySearch = { round?: string; activity?: string; create?: string; page?: string };

type EmbeddedActivity = {
  /** 회차 선택 탭. 회차 바 맨 앞에 놓는다. */
  tabs?: ReactNode;
  activities: { data: MateActivity[] | null; error: unknown };
  progress: MateActivityProgress[];
  ratings: Awaited<ReturnType<typeof listMateRatings>> | null;
  href: (activity: number, page?: number) => string;
};

export default async function ActivityManagement({ search, direct = false, embedded }: {
  search: ActivitySearch; direct?: boolean; embedded?: EmbeddedActivity;
}) {
  if (!embedded && !(await isAdmin())) redirect("/member/login?from=admin");
  const round = parseRound(search.round);
  if (!round) {
    if (direct) notFound();
    redirect("/admin/mate");
  }

  const [cohort, activities] = embedded
    ? [null, embedded.activities] as const
    : await Promise.all([listMateRounds(round, false), listMateActivities(round)]);
  if (cohort && !cohort.error && !cohort.data?.length) notFound();
  const list = activities.data ?? [];
  const requested = parseRound(search.activity);
  const namedActivity = list.find((activity) => activity.activity_no === requested);
  if (direct && !activities.error && !namedActivity) notFound();
  const item = namedActivity ?? list[0];
  const create = search.create === "1" || !item;
  const selected = create ? null : item;
  if (!embedded && !direct && !cohort?.error && !activities.error && selected) {
    redirect(`/admin/mate/activities/${round}/${selected.activity_no}`);
  }
  const page = typeof search.page === "string" && /^\d{1,6}$/.test(search.page) ? Math.max(1, Number(search.page)) : 1;
  const [roster, directProgress, assignments] = await Promise.all([
    selected ? listMateApplications(round, "selected", 0, rosterLimit) : null,
    selected && !embedded ? listMateActivityProgress(round) : null,
    selected ? listMateAssignments(round, selected.activity_no) : null,
  ]);
  const progress = (embedded?.progress ?? directProgress?.data)?.find((entry) => entry.activity_no === selected?.activity_no);
  const costs = selected && progress ? mateActivityCosts(progress) : null;
  // 응답표는 이 회차 제품을 지정받은 메이트만 보여준다.
  const ownActivities = new Map((assignments?.data ?? []).flatMap((item) => {
    const own = selected && mateActivityFor(selected, item.product_ids);
    return own ? [[item.application_id, own] as const] : [];
  }));
  const assignmentIds = new Map((assignments?.data ?? []).map((item) => [item.application_id, item.product_ids] as const));
  const targets = (roster?.data ?? []).filter((app) => ownActivities.has(app.id));
  const applicants = targets.slice((page - 1) * pageSize, page * pageSize);
  const answers = selected && roster && !roster.error ? await listMateActivityResponses(round, selected.activity_no, applicants.map((app) => app.id)) : null;
  const edits = selected ? await listMateResponseEdits(round, selected.activity_no) : [];
  // 접수 마감일이 지난 뒤 관리자가 미응답자를 대신 입력한 메이트. 응답표에 주의 아이콘을 붙인다.
  const lateEntries = new Set(edits.filter((edit) => edit.summary.includes("응답 수정: 미응답 → ")
    && mateDeadlinePassed(selected?.response_deadline, new Date(edit.created_at).toLocaleDateString("sv-SE", { timeZone: "Asia/Seoul" })))
    .map((edit) => edit.target_id));
  const byApplicant = new Map((answers?.data ?? []).map((answer) => [answer.application_id, answer]));
  const responseGroups = [
    { label: "참여자", choice: "yes", color: "bg-emerald-50 text-emerald-900" },
    { label: "불참자", choice: "no", color: "bg-slate-100 text-slate-800" },
    { label: "미응답자", choice: undefined, color: "bg-amber-50 text-amber-900" },
  ].map((group) => ({ ...group, members: applicants.filter((app) => byApplicant.get(app.id)?.choice === group.choice) }));
  // 관리자가 고친 뒤 메이트가 다시 바꾸지 않은 응답에서, 바뀐 옵션만 빨갛게 보여 준다.
  const forcedItems = new Map<string, { before: string[]; declined: boolean }>();
  const parts = (edit: { summary: string }) => edit.summary.split("응답 수정: ")[1]?.split(" → ") ?? [];
  const optionItems = (text = "") => text.startsWith("참여 ") ? text.slice(3).split(" | ") : [];
  for (const edit of edits) {
    const id = edit.target_id;
    if (!parts(edit).length) continue;
    const updated = id ? byApplicant.get(id)?.updated_at : null;
    if (!id || forcedItems.has(id) || !updated || Date.parse(edit.created_at) < Date.parse(updated)) continue;
    // 관리자가 여러 번 고친 경우, 메이트가 낸 처음 응답까지 이어서 거슬러 올라가 비교한다.
    const history = edits.filter((item) => item.target_id === id && parts(item).length);
    const [original = "", latest = ""] = parts(edit);
    let baseline = original;
    for (let at = history.indexOf(edit) + 1; at < history.length; at += 1) {
      const [older = "", newer = ""] = parts(history[at]);
      if (newer !== baseline) break;
      baseline = older;
    }
    forcedItems.set(id, { before: optionItems(baseline), declined: latest.startsWith("불참") && !baseline.startsWith("불참") });
  }
  const firstGroup = responseGroups.find((group) => group.members.length > 0);
  const responseColumns = ["이름", "SNS", "연락처", "성별", "제품명 / 사이즈", "응답일", "결과물", "평가결과", ...(selected?.closed_at ? [] : ["제외"])];
  const ratings = embedded ? embedded.ratings : selected ? await listMateRatings(round) : null;
  const scores = new Map((ratings?.data ?? []).map((rating) => [mateRatingKey(rating.activity_no, rating.application_id), rating.score]));
  const comments = selected ? await listMateComments(round) : null;
  const commentTexts = new Map((comments?.data ?? []).map((item) => [mateRatingKey(item.activity_no, item.application_id), item.comment]));
  const base = `/admin/mate/activities?round=${round}`;
  function detailPath(activity: number, pageNumber?: number) {
    if (embedded) return embedded.href(activity, pageNumber);
    return `/admin/mate/activities/${round}/${activity}${pageNumber ? `?page=${pageNumber}` : ""}`;
  }
  const Container = embedded ? "div" : "main";
  const settingsForm = (
    <MateActivityProductsField key={selected?.activity_no ?? "new"} current={selected} round={round}
      inline={Boolean(embedded)} nextNumber={Math.min(999, Math.max(0, ...list.map(mateActivityNumber)) + 1)}
      collapseHref={embedded ? `/admin/mate?round=${round}&stage=operations` : `${base}`} />
  );

  return (
    <Container className={embedded ? "min-w-0 space-y-3 text-slate-900" : "w-full min-w-0 space-y-5 p-4 text-slate-900"}>
      {!embedded && <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href={`/admin/mate?round=${round}&stage=operations`} className="inline-flex min-h-11 items-center text-sm font-bold text-blue-800 underline">{round}기 지원자 목록</Link>
          <h1 className="text-2xl font-black">{round}기 {selected ? `${mateActivityLabel(selected)} 관리` : "활동 회차 관리"}</h1>
        </div>
        <Link href={base + "&create=1"} className={button}>활동 회차 추가</Link>
      </header>}
      {cohort?.error || activities.error ? <p role="alert" className={panel}>회차 정보를 불러오지 못했습니다. 데이터베이스 연결 및 마이그레이션을 확인해 주세요.</p> : <>
        {!embedded && list.length > 0 && <nav aria-label="활동 회차" className="flex flex-wrap gap-2">
          {list.map((activity) => <Link key={activity.activity_no} href={detailPath(activity.activity_no)} scroll={!embedded} prefetch={embedded ? false : undefined}
            aria-current={selected?.activity_no === activity.activity_no ? "page" : undefined}
            aria-label={mateActivityLabel(activity)} title={mateActivityLabel(activity)}
            className={selected?.activity_no === activity.activity_no ? button : outline}>
            <MateActivityTabLabel activity={activity} /> · {mateActivityStatus(activity)}
          </Link>)}
        </nav>}
        <MateTableEditProvider>
        {selected ? (
          <MateSettingsProvider key={selected.activity_no}><div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-t-md border border-slate-200 px-3 py-2">
            {embedded?.tabs}
            <span className="text-sm font-bold">
              {mateActivityProducts(selected).length > 1
                ? <>{selected.product_name} 외 {mateActivityProducts(selected).length - 1}건</>
                : selected.product_name}
            </span>
            {(selected.response_deadline || selected.result_deadline) && <span className="text-xs text-slate-600">
              {selected.response_deadline && `접수기간 ~ ${formatMateShortDate(selected.response_deadline)}`}
              {selected.response_deadline && selected.result_deadline && " · "}
              {selected.result_deadline && `결과마감기간 ~ ${formatMateShortDate(selected.result_deadline)}`}
            </span>}
            <div className="ml-auto flex flex-wrap items-center gap-2">
              {!selected.closed_at && !roster?.error && !assignments?.error && <MateRoundAddButton key={selected.activity_no}
                activity={selected.activity_no} activityLabel={mateActivityLabel(selected)} styles={selected.target_feed_styles ?? []} assigned={[...ownActivities.keys()]} />}
              <MateSettingsSlot />
              {!!progress?.joined && <a
                href={`/api/admin/mate/invoice?round=${round}&activity=${selected.activity_no}`}
                className="inline-flex min-h-9 items-center justify-center rounded-md border border-slate-300 bg-white px-3 text-sm font-bold text-slate-800 hover:bg-slate-50 disabled:opacity-50">송장다운</a>}
              <MateActionForm action={changeMateActivityClosure} className="flex flex-wrap items-center gap-2"
                buttonClassName="inline-flex min-h-9 items-center justify-center rounded-md border border-slate-300 bg-white px-3 text-sm font-bold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
                submitLabel={selected.closed_at ? "마감 해제" : "회차 종료"}>
                <input type="hidden" name="round" value={round} />
                <input type="hidden" name="activity_no" value={selected.activity_no} />
                <input type="hidden" name="mode" value={selected.closed_at ? "open" : "close"} />
              </MateActionForm>
              <MateSettingsButton />
              <MateActivityDeleteButton round={round} activity={selected.activity_no} activityLabel={mateActivityLabel(selected)} />
            </div>
            <div className="flex basis-full flex-wrap items-center gap-x-3 gap-y-1">
              {matePickCount(selected) > 0 && <span className="rounded border border-slate-300 px-1.5 py-0.5 text-xs font-bold text-slate-700">선택형 · {matePickCount(selected)}개 고르기</span>}
              <span title={selected.closed_at ? `종료 ${formatMateDateTime(selected.closed_at)}` : undefined}
                className={`inline-flex items-center gap-1.5 rounded px-2 py-0.5 text-xs ${selected.published && !selected.closed_at
                  ? "bg-emerald-600 font-black text-white shadow-[0_0_0_3px_#a7f3d0]" : "bg-slate-100 text-slate-700"}`}>
                {selected.published && !selected.closed_at && <span className="size-1.5 animate-pulse rounded-full bg-white" aria-hidden="true" />}
                {selected.target_feed_styles?.length ? `${selected.target_feed_styles.map((style) => MATE_STYLES[style]).filter(Boolean).join(" / ")} · ` : ""}{mateActivityStatus(selected)}
                {selected.published && !selected.closed_at && selected.response_deadline && ` · ${mateDeadlineLabel(selected.response_deadline)} 마감`}
              </span>
              {progress && <span className="text-xs text-slate-700 tabular-nums">
              대상 <strong>{targets.length.toLocaleString("ko-KR")}명</strong> · 참여 <strong>{progress.joined}명</strong> · 미응답 <strong>{progress.eligible - progress.joined - progress.declined}명</strong> · 결과물 제출 <strong>{progress.submitted}건</strong>
            </span>}
            </div>
            <MateSettingsPanel>{settingsForm}</MateSettingsPanel>
          </div></MateSettingsProvider>
        ) : <section className={`${panel} !py-1`}>{settingsForm}</section>}
        {selected && <section className={`min-w-0 ${embedded ? "-mt-3" : "-mt-5"}`}>
          <h2 className="sr-only">응답 · 이번 회차 대상 {targets.length.toLocaleString("ko-KR")}명</h2>
          {!selected.closed_at && !roster?.error && !assignments?.error && <MateRoundAddPanel key={selected.activity_no}
            round={round} activity={selected.activity_no} assigned={[...ownActivities.keys()]}
            everyone={(roster?.data ?? []).filter((app) => !ownActivities.has(app.id) && app.link_issued_at).map((app) => ({ id: app.id, styles: app.feed_styles }))}
            products={mateActivityProducts(selected).map(({ id, name }) => ({ id, name }))} />}
          {Boolean(ratings?.error) && <p role="alert" className="mt-2 text-sm text-red-700">평가결과를 불러오지 못했습니다. 평가결과 SQL 적용 상태를 확인해 주세요.</p>}
          {Boolean(comments?.error) && <p role="alert" className="mt-2 text-sm text-red-700">코멘트를 불러오지 못했습니다. 코멘트 SQL 적용 상태를 확인해 주세요.</p>}
          {costs && progress && <div className="[&>dl]:rounded-none [&>dl]:border-t-0">
            <ActivitySummary inline label="회차 비용 합계" fields={[
              { label: "참여 인원", value: `${progress.joined.toLocaleString("ko-KR")}명` },
              { label: "제품비", value: formatMateWon(costs.products) },
              { label: <>택배비 <span className="whitespace-nowrap">(1인 {formatMateWon(MATE_SHIPPING_COST)})</span></>, value: formatMateWon(costs.shipping) },
              { label: "총비용", value: formatMateWon(costs.total), emphasize: true },
            ]} />
          </div>}
          {roster?.error || answers?.error || assignments?.error ? <p role="alert" className="mt-4 text-sm text-red-700">응답을 불러오지 못했습니다.</p> : applicants.length ? (
            <div role="region" aria-label="메이트 응답표 스크롤 영역" tabIndex={0} className="overflow-x-auto border-t-0 border border-slate-200 bg-white focus-visible:outline-2 focus-visible:outline-blue-800">
              <table className="w-full min-w-[960px] border-collapse text-center text-sm [&_th]:border-r [&_th]:border-slate-200 [&_th]:px-2 [&_th]:align-middle [&_th]:last:border-r-0 [&_td]:border-r [&_td]:border-slate-200 [&_td]:px-2 [&_td]:align-middle [&_td]:last:border-r-0">
                <thead className="bg-slate-100">
                  <tr>{responseColumns.map((label) => <th key={label} scope="col" className={`whitespace-nowrap px-2 py-1${label === "평가결과" ? " w-px" : ""}`}>{label}</th>)}</tr>
                </thead>
                {responseGroups.filter((group) => group.members.length > 0).map((group) => <tbody key={group.label} className="divide-y divide-slate-200">
                  <tr className={group.color}>
                    <th scope="rowgroup" colSpan={responseColumns.length} className="border-t border-slate-200 py-1 text-left font-bold">
                      <span className="flex items-center justify-between gap-3 px-3">
                        <span>{group.label} {group.members.length}명</span>
                        {group === firstGroup && <details className="relative font-normal">
                          <summary className="cursor-pointer list-none rounded-md border border-slate-300 bg-white px-2 py-0.5 text-xs font-bold text-slate-800 [&::-webkit-details-marker]:hidden">수정 히스토리 {edits.length}건</summary>
                          <div className="absolute right-0 z-10 mt-1 max-h-72 w-96 max-w-[80vw] overflow-y-auto rounded-md border border-slate-300 bg-white p-2 text-left text-xs text-slate-800 shadow-lg">
                            {edits.length ? <ul className="space-y-2">{edits.map((edit, index) => <li key={index} className="break-keep font-semibold text-red-600">
                              <time dateTime={edit.created_at} className="block text-slate-500">{formatMateDateTime(edit.created_at)} · {edit.actor_name}</time>
                              {edit.summary.replace(/^메이트 \d+기 \d+회차 /, "")}
                            </li>)}</ul> : <p>수정 기록이 없습니다.</p>}
                          </div>
                        </details>}
                      </span>
                    </th>
                  </tr>
                  {group.members.map((app) => {
                    const answer = byApplicant.get(app.id);
                    const participantHref = issuedMateParticipantPath(app);
                    const result = answer?.result_instagram_url && mateInstagramResultUrl(answer.result_instagram_url);
                    const own = ownActivities.get(app.id)!;
                    const products = mateResponseProducts(own.product_name, answer);
                    const changed = forcedItems.get(app.id);
                    const lateMark = lateEntries.has(app.id) && <span role="img" aria-label="마감 후 관리자 입력" title="마감 후 관리자 입력" className="mr-1 inline-block align-[-2px] text-amber-600">
                      <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" className="size-4"><path fillRule="evenodd" d="M8.26 3.1c.77-1.33 2.7-1.33 3.48 0l6.04 10.4c.77 1.34-.19 3-1.74 3H3.96c-1.55 0-2.51-1.66-1.74-3l6.04-10.4ZM10 7a.9.9 0 0 0-.9.9v3.2a.9.9 0 0 0 1.8 0V7.9A.9.9 0 0 0 10 7Zm0 6a1 1 0 1 0 0 2 1 1 0 0 0 0-2Z" /></svg>
                    </span>;
                    const view = <>{products.length ? <MateItemPager items={products.map((product, index) => <p key={index} className="break-keep">
                          {lateMark}{product.name} <span className="whitespace-nowrap font-semibold text-slate-600">· {(() => {
                            // 수정 전 값과 비교해 바뀐 사이즈·컬러만 빨갛게 한다.
                            const was = changed?.before.find((item) => item.startsWith(product.name + " "))?.slice(product.name.length + 1);
                            const [wasSize, ...wasColor] = was ? was.split(" ") : [null];
                            const sizeRed = Boolean(changed) && (was === undefined || wasSize !== product.size);
                            const colorRed = Boolean(changed) && Boolean(product.color) && (was === undefined || wasColor.join(" ") !== product.color);
                            return <><span className={sizeRed ? "text-red-600" : undefined}>{product.size || "미입력"}</span>{product.color && <> <span className={colorRed ? "text-red-600" : undefined}>{product.color}</span></>}</>;
                          })()}</span>
                        </p>)} /> : answer?.choice === "no"
                        ? <span className={`break-keep ${changed?.declined ? "text-red-600" : "text-slate-700"}`}>{lateMark}<strong>불참</strong>{answer.decline_reason ? ` · ${answer.decline_reason}` : " · 사유 없음"}</span>
                        : <div className="text-slate-500"><MateItemPager items={mateActivityProducts(own).map((product) => <p key={product.id} className="break-keep">{product.name}</p>)} /></div>}
                      </>;
                    return <MateTableEditProvider key={app.id}><MateResponseRow>
                      <MateResponseNameCell hasLinkRow={!selected.closed_at && answer?.choice === "yes"}>
                        <span className="inline-flex items-center gap-1.5">
                          {app.feed_styles.map((style) => <MateFeedStyleIcon key={style} style={style} />)}
                          {participantHref ? <a href={participantHref} target="_blank" rel="noreferrer" className="text-blue-800 underline underline-offset-2">{app.name}</a> : app.name}
                        </span>
                      </MateResponseNameCell>
                      <td className="whitespace-nowrap px-3 py-1">
                        <a href={mateSnsHref(app.sns_id)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-blue-800">{mateSnsIsBlog(app.sns_id) && <span title="블로그" aria-label="블로그" className="inline-flex size-3.5 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-[9px] font-black leading-none text-white no-underline">b</span>}<span className="underline underline-offset-2">{mateSnsText(app.sns_id)}</span></a>
                      </td>
                      <td className="whitespace-nowrap px-4 py-1">{formatMatePhone(app.phone)}</td>
                      <td className="whitespace-nowrap px-4 py-1">{MATE_GENDERS[app.gender]}</td>
                      <td className="px-4 py-1">{!selected.closed_at ? <MateInlineEditSwitch view={view} edit={<><MateResponseEditor key={app.id + (answer?.updated_at ?? "")} round={round} activity={selected.activity_no} applicationId={app.id}
                            pickCount={matePickCount(selected)}
                            addable={(selected.additional_products ?? []).filter((product) => !(assignmentIds.get(app.id) ?? []).includes(product.id))
                              .map(({ id, name, size_options, color_options }) => ({ id, name, size_options, color_options }))}
                            products={(matePickCount(selected) ? mateActivityProducts(selected) : mateActivityProducts(own)).map(({ id, name, size_options, color_options }) => ({ id, name, size_options, color_options }))}
                            initial={(() => {
                              const ids = assignmentIds.get(app.id) ?? [];
                              const ordered = mateActivityProducts(selected).filter((product) => ids.includes(product.id));
                              const saved: Record<string, { size: string; color: string }> = {};
                              if (answer?.choice === "yes") {
                                if (ordered[0] && answer.size) saved[ordered[0].id] = { size: answer.size, color: answer.color ?? "" };
                                for (const extra of answer.additional_selections ?? []) saved[extra.product_id] = { size: extra.size, color: extra.color ?? "" };
                              }
                              return { choice: answer?.choice ?? "", reason: answer?.decline_reason ?? "", selections: saved,
                                chosen: answer?.choice === "yes" && matePickCount(selected) && ids.length === matePickCount(selected) ? ids : [] };
                            })()} /></>} /> : view}</td>
                      <td className="whitespace-nowrap py-1 tabular-nums">{answer?.updated_at
                        ? <time dateTime={answer.updated_at} title={formatMateDateTime(answer.updated_at)}>{formatMateShortDate(answer.updated_at)}</time> : "—"}</td>
                      <td className="px-3 py-1">{result
                        ? <a href={result} target="_blank" rel="noreferrer" className="whitespace-nowrap text-blue-800 tabular-nums underline">{answer?.result_submitted_at ? formatMateShortDate(answer.result_submitted_at) : "제출"}</a> : "—"}</td>
                      <td className="whitespace-nowrap py-1">{result && (!ratings?.error || !comments?.error)
                        ? <span className="inline-flex flex-col items-center gap-1">
                          {!ratings?.error && <MateStarRating round={round} activity={selected.activity_no} applicationId={app.id} name={app.name}
                            score={scores.get(mateRatingKey(selected.activity_no, app.id)) ?? null} />}
                          {!comments?.error && <MateResultComment round={round} activity={selected.activity_no} activityLabel={mateActivityLabel(selected)} applicationId={app.id} name={app.name}
                            comment={commentTexts.get(mateRatingKey(selected.activity_no, app.id)) ?? ""} />}
                        </span> : "—"}</td>
                      {!selected.closed_at && <td className="whitespace-nowrap py-1">{result
                        ? "—" : <MateRoundRemove round={round} activity={selected.activity_no} activityLabel={mateActivityLabel(selected)} id={app.id} name={app.name} />}</td>}
                    </MateResponseRow>
                    {!selected.closed_at && answer?.choice === "yes" && <MateEditOnly>
                      <MateResponseRow><td colSpan={responseColumns.length - 1} className="px-4 pb-3 pt-1">
                        <MateResultEditor key={app.id + (result ?? "")} round={round} activity={selected.activity_no} applicationId={app.id} initial={result ?? ""} />
                      </td></MateResponseRow>
                    </MateEditOnly>}
                    </MateTableEditProvider>;
                  })}
                </tbody>)}
              </table>
            </div>
          ) : targets.length ? <p className="mt-4 text-sm">이 페이지에 대상이 없습니다.</p> : null}
          {(page > 1 || page * pageSize < targets.length) && <nav aria-label="응답 목록 페이지" className="mt-4 flex items-center gap-3">
            {page > 1 && <Link className={outline} scroll={!embedded} prefetch={embedded ? false : undefined} href={detailPath(selected.activity_no, page - 1)}>이전</Link>}
            {page * pageSize < targets.length && <Link className={outline} scroll={!embedded} prefetch={embedded ? false : undefined} href={detailPath(selected.activity_no, page + 1)}>다음</Link>}
          </nav>}
        </section>}
        </MateTableEditProvider>
      </>}
    </Container>
  );
}
