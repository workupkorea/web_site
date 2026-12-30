import { Fragment, type ReactNode } from "react";
import { MateSettingsButton, MateSettingsSlot, MateSettingsPanel, MateSettingsProvider } from "@/components/MateSettingsToggle";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import MateFeedStyleIcon from "@/components/MateFeedStyleIcon";
import MateResponseEditor, { MateResultEditor } from "@/components/MateResponseEditor";
import MateResponseBoard, { type MateResponseBoardRow } from "@/components/MateResponseBoard";
import MateInvoiceButton from "@/components/MateInvoiceButton";
import MateOperationsTabs from "@/components/MateOperationsTabs";
import InfoTable, { PhoneValue } from "@/components/admin/InfoTable";
import MateResultComment from "@/components/MateResultComment";
import MateStarRating from "@/components/MateStarRating";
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
import { listMateActivities, listMateActivityProgress, listMateActivityResponses, listMateAssignments, listMateInvoiceStates, listMateResponseEdits } from "@/lib/mate-activity-server";
import { formatMateWon, MATE_SHIPPING_COST, mateActivityCosts, mateActivityStatus,
  mateActivityFor, mateActivityProducts, mateDeadlineLabel, matePickCount, mateInstagramResultUrl, mateResponseProducts, type MateActivity, type MateActivityProgress } from "@/lib/mate-activities";
import { listMateApplications, listMateRounds } from "@/lib/mate-server";
import { listMateComments, listMateRatings } from "@/lib/mate-rating-server";
import { mateRatingKey } from "@/lib/mate-ratings";
import { changeMateActivityClosure } from "./actions";

const panel = "min-w-0 py-3";
const button = "inline-flex min-h-11 items-center justify-center rounded-md bg-slate-900 px-4 py-2 font-bold text-white disabled:opacity-60";
const outline = "inline-flex min-h-11 items-center justify-center rounded-md border border-slate-300 px-4 py-2 font-bold hover:bg-slate-50";
const rosterLimit = 1000;
const shortTime = new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

export type ActivitySearch = { round?: string; activity?: string; create?: string; page?: string; area?: string };

type EmbeddedActivity = {
  /** 회차 선택 탭. 회차 바 맨 앞에 놓는다. */
  tabs?: (actions: ReactNode) => ReactNode;
  activities: { data: MateActivity[] | null; error: unknown };
  progress: MateActivityProgress[];
  ratings: Awaited<ReturnType<typeof listMateRatings>> | null;
  /** 페이지에서 이미 읽은 선정 메이트 전체 */
  roster: Awaited<ReturnType<typeof listMateApplications>> | null;
  /** 선정 메이트 탭과 평가결과 탭의 내용 */
  mates: ReactNode;
  mateCount: number;
  scores: ReactNode;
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
  const [roster, directProgress, assignments, invoices, edits, directRatings, comments] = await Promise.all([
    selected ? embedded?.roster ?? listMateApplications(round, "selected", 0, rosterLimit) : null,
    selected && !embedded ? listMateActivityProgress(round) : null,
    selected ? listMateAssignments(round, selected.activity_no) : null,
    selected ? listMateInvoiceStates(round, selected.activity_no) : null,
    selected ? listMateResponseEdits(round, selected.activity_no) : [],
    selected && !embedded ? listMateRatings(round) : null,
    selected ? listMateComments(round) : null,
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
  const answers = selected && roster && !roster.error
    ? await listMateActivityResponses(round, selected.activity_no, targets.map((app) => app.id)) : null;
  // 접수 마감일이 지난 뒤 관리자가 미응답자를 대신 입력한 메이트. 응답표에 주의 아이콘을 붙인다.
  const lateEntries = new Set(edits.filter((edit) => edit.summary.includes("응답 수정: 미응답 → ")
    && mateDeadlinePassed(selected?.response_deadline, new Date(edit.created_at).toLocaleDateString("sv-SE", { timeZone: "Asia/Seoul" })))
    .map((edit) => edit.target_id));
  const byApplicant = new Map((answers?.data ?? []).map((answer) => [answer.application_id, answer]));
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
  const ratings = embedded ? embedded.ratings : directRatings;
  const scores = new Map((ratings?.data ?? []).map((rating) => [mateRatingKey(rating.activity_no, rating.application_id), rating.score]));
  const commentTexts = new Map((comments?.data ?? []).map((item) => [mateRatingKey(item.activity_no, item.application_id), item.comment]));
  const base = `/admin/mate/activities?round=${round}`;
  const Container = embedded ? "div" : "main";
  const tracked = Boolean(invoices?.tracked);
  const respondedAt = (id: string) => invoices?.rows.get(id)?.respondedAt ?? byApplicant.get(id)?.updated_at ?? "";
  const joinedIds = targets.filter((app) => byApplicant.get(app.id)?.choice === "yes")
    .map((app) => app.id).sort((a, b) => respondedAt(a).localeCompare(respondedAt(b)));
  const rank = new Map(joinedIds.map((id, index) => [id, index + 1]));
  const printedCount = tracked ? joinedIds.filter((id) => invoices?.rows.get(id)?.printedAt).length : 0;
  const groupRank = { yes: 0, none: 1, no: 2 } as const;
  const rows: MateResponseBoardRow[] = !selected ? [] : targets.map((app) => {
    const answer = byApplicant.get(app.id);
    const choice: MateResponseBoardRow["choice"] = answer?.choice ?? "none";
    const participantHref = issuedMateParticipantPath(app);
    const result = answer?.result_instagram_url && mateInstagramResultUrl(answer.result_instagram_url);
    const own = ownActivities.get(app.id)!;
    const products = mateResponseProducts(own.product_name, answer);
    const changed = forcedItems.get(app.id);
    const printedAt = invoices?.rows.get(app.id)?.printedAt;
    const reprintedAt = invoices?.rows.get(app.id)?.reprintedAt;
    const invoice: MateResponseBoardRow["invoice"] = choice !== "yes" ? null : !tracked ? "untracked" : printedAt ? "printed" : "pending";
    const invoiceCell = invoice === null ? <span key="invoice-none" className="text-slate-400">—</span>
      : invoice === "untracked" ? <span key="invoice-untracked" className="text-xs text-slate-500">데이터 없음</span>
      : invoice === "printed" ? <span key="invoice-printed" className="rounded bg-emerald-50 px-1.5 text-[11px] font-bold leading-5 text-emerald-800">{reprintedAt ? "재출력" : "다운 완료"} {formatMateShortDate(reprintedAt ?? printedAt!)}</span>
      : <span key="invoice-pending" className="rounded bg-amber-50 px-1.5 text-[11px] font-bold leading-5 text-amber-800">미출력</span>;
    // 수정 전 값과 비교해 바뀐 사이즈·컬러만 빨갛게 한다.
    const option = (product: (typeof products)[number]) => {
      const was = changed?.before.find((item) => item.startsWith(product.name + " "))?.slice(product.name.length + 1);
      const [wasSize, ...wasColor] = was ? was.split(" ") : [null];
      const sizeRed = Boolean(changed) && (was === undefined || wasSize !== product.size);
      const colorRed = Boolean(changed) && Boolean(product.color) && (was === undefined || wasColor.join(" ") !== product.color);
      return <><span className={sizeRed ? "text-red-600" : undefined}>{product.size || "미입력"}</span>{product.color && <> <span className={colorRed ? "text-red-600" : undefined}>{product.color}</span></>}</>;
    };
    const lateMark = lateEntries.has(app.id) && <span key="late" role="img" aria-label="마감 후 관리자 입력" title="마감 후 관리자 입력" className="mr-1 inline-block align-[-2px] text-amber-600">
      <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" className="size-4"><path fillRule="evenodd" d="M8.26 3.1c.77-1.33 2.7-1.33 3.48 0l6.04 10.4c.77 1.34-.19 3-1.74 3H3.96c-1.55 0-2.51-1.66-1.74-3l6.04-10.4ZM10 7a.9.9 0 0 0-.9.9v3.2a.9.9 0 0 0 1.8 0V7.9A.9.9 0 0 0 10 7Zm0 6a1 1 0 1 0 0 2 1 1 0 0 0 0-2Z" /></svg>
    </span>;
    const declined = answer?.choice === "no" && <span key="declined" className={changed?.declined ? "text-red-600" : "text-slate-700"}>{lateMark}<strong>불참</strong>{answer.decline_reason ? ` · ${answer.decline_reason}` : " · 사유 없음"}</span>;
    const names = mateActivityProducts(own).map((product) => product.name);
    const productLines = products.length
      ? products.map((product, index) => <p key={index} className="break-keep">{product.name} <span className="font-semibold text-slate-600">· {option(product)}</span></p>)
      : declined || <p className="text-slate-500">{names.join(", ")}</p>;
    const productCell = products.length
      ? <span title={products.map((product) => `${product.name} ${product.size} ${product.color ?? ""}`.trim()).join(", ")}>{lateMark}{products[0].name} <span className="font-semibold text-slate-600">· {option(products[0])}</span>{products.length > 1 && <span className="ml-1 text-xs text-slate-500">외 {products.length - 1}</span>}</span>
      : declined || <span className="text-slate-400" title={names.join(", ")}>{names[0]}{names.length > 1 ? ` 외 ${names.length - 1}` : ""}</span>;
    const score = scores.get(mateRatingKey(selected.activity_no, app.id)) ?? null;
    const sns = <a key="sns-link" href={mateSnsHref(app.sns_id)} target="_blank" rel="noreferrer" className="inline-flex max-w-full items-center gap-1 text-blue-800">
      {mateSnsIsBlog(app.sns_id) && <span title="블로그" aria-label="블로그" className="inline-flex size-3.5 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-[9px] font-black leading-none text-white">b</span>}
      <span className="truncate underline underline-offset-2">{mateSnsText(app.sns_id)}</span>
    </a>;
    const editor = <MateResponseEditor key={app.id + (answer?.updated_at ?? "")} round={round} activity={selected.activity_no} applicationId={app.id}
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
      })()} />;
    const detail = <div key="detail" className="space-y-3">
      <h3 className="flex min-h-9 flex-wrap items-center gap-1.5 pr-16 text-base font-bold">
        {app.feed_styles.map((style) => <MateFeedStyleIcon key={style} style={style} />)}
        {participantHref ? <a href={participantHref} target="_blank" rel="noreferrer" className="text-blue-800 underline underline-offset-2">{app.name}</a> : app.name}
      </h3>
      <InfoTable rows={[
        ["SNS", <span key="sns">{sns}</span>],
        ["연락처", <PhoneValue key="phone" phone={formatMatePhone(app.phone)} />],
        ["성별", MATE_GENDERS[app.gender]],
        ["피드 스타일", app.feed_styles.map((style) => MATE_STYLES[style]).join(", ")],
        ["응답", answer?.updated_at ? formatMateDateTime(answer.updated_at) : "미응답"],
        ["송장", <span key="invoice">{invoiceCell}</span>],
      ]} />
      <section className="space-y-1.5">
        <h4 className="text-xs font-bold text-slate-600">제품 · 옵션</h4>
        <div className="space-y-0.5 text-[13px]">{lateMark}{productLines}</div>
        {!selected.closed_at && <div className="rounded-lg border border-slate-200 p-2">{editor}</div>}
      </section>
      {answer?.choice === "yes" && <section className="space-y-1.5">
        {result && <p className="text-[13px]"><a href={result} target="_blank" rel="noreferrer" className="font-semibold text-blue-800 underline">결과물 보기</a></p>}
        {!selected.closed_at ? <MateResultEditor key={app.id + (result ?? "")} round={round} activity={selected.activity_no} applicationId={app.id} initial={result || ""} />
          : !result && <p className="text-[13px] text-slate-500">제출한 결과물이 없습니다.</p>}
      </section>}
      {result && (!ratings?.error || !comments?.error) && <section className="flex flex-wrap items-center gap-3">
        <h4 className="text-xs font-bold text-slate-600">평가</h4>
        {!ratings?.error && <MateStarRating key={app.id + score} round={round} activity={selected.activity_no} applicationId={app.id} name={app.name} score={score} />}
        {!comments?.error && <MateResultComment round={round} activity={selected.activity_no} activityLabel={mateActivityLabel(selected)} applicationId={app.id} name={app.name}
          comment={commentTexts.get(mateRatingKey(selected.activity_no, app.id)) ?? ""} />}
      </section>}
      {!selected.closed_at && !result && <div className="border-t border-slate-200 pt-2">
        <MateRoundRemove round={round} activity={selected.activity_no} activityLabel={mateActivityLabel(selected)} id={app.id} name={app.name} label="이번 회차에서 제외" />
      </div>}
    </div>;
    return {
      id: app.id, choice, search: `${app.name} ${mateSnsText(app.sns_id)} ${app.sns_id}`, order: rank.get(app.id) ?? null, invoice,
      name: <span key="name" className="inline-flex items-center gap-1">
        {app.feed_styles.map((style) => <MateFeedStyleIcon key={style} style={style} />)}{app.name}
      </span>, sns, product: <Fragment key="product">{productCell}</Fragment>,
      responded: answer?.updated_at ? <time key="responded" dateTime={respondedAt(app.id)} title={formatMateDateTime(respondedAt(app.id))}>{shortTime.format(new Date(respondedAt(app.id)))}</time> : "—",
      result: result ? <a key="result" href={result} target="_blank" rel="noreferrer" className="text-blue-800 underline">{answer?.result_submitted_at ? formatMateShortDate(answer.result_submitted_at) : "링크"}</a> : "—",
      invoiceCell,
      rating: score ? <span key="rating" className="text-amber-600">★ {score}</span> : <span key="norating" className="text-slate-400">—</span>,
      detail,
    };
  }).sort((a, b) => groupRank[a.choice] - groupRank[b.choice] || (a.order ?? 0) - (b.order ?? 0));
  const history = <details key="history" className="relative">
    <summary className="inline-flex min-h-9 cursor-pointer list-none items-center rounded-md border border-slate-300 bg-white px-3 text-sm font-bold text-slate-800 [&::-webkit-details-marker]:hidden">수정 히스토리 {edits.length}</summary>
    <div className="absolute right-0 z-20 mt-1 max-h-72 w-96 max-w-[80vw] overflow-y-auto rounded-md border border-slate-300 bg-white p-2 text-left text-xs text-slate-800 shadow-lg">
      {edits.length ? <ul className="space-y-2">{edits.map((edit, index) => <li key={index} className="break-keep font-semibold text-red-600">
        <time dateTime={edit.created_at} className="block text-slate-500">{formatMateDateTime(edit.created_at)} · {edit.actor_name}</time>
        {edit.summary.replace(/^메이트 \d+기 \d+회차 /, "")}
      </li>)}</ul> : <p>수정 기록이 없습니다.</p>}
    </div>
  </details>;
  // "스타일 추가"로 들어오면 그 회차 번호를 채우고, 아직 없는 스타일만 체크해 둔다.
  const area = create ? parseRound(search.area) : null;
  const usedStyles = new Set(list.filter((activity) => mateActivityNumber(activity) === area).flatMap((activity) => activity.target_feed_styles ?? []));
  const settingsForm = (
    <MateActivityProductsField key={selected?.activity_no ?? `new-${area ?? ""}`} current={selected} round={round}
      inline={Boolean(embedded)} nextNumber={area ?? Math.min(999, Math.max(0, ...list.map(mateActivityNumber)) + 1)}
      defaultStyles={area ? Object.keys(MATE_STYLES).filter((style) => !usedStyles.has(style as keyof typeof MATE_STYLES)) : undefined}
      collapseHref={embedded ? `/admin/mate?round=${round}&stage=operations` : `${base}`} />
  );

  return (
    <Container className={embedded ? "min-w-0 space-y-3 text-slate-900" : "w-full min-w-0 space-y-5 p-4 text-slate-900"}>
      {!embedded && <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href={`/admin/mate?round=${round}&stage=operations`} className="inline-flex min-h-11 items-center text-sm font-bold text-blue-800 underline">{round}기 지원자 목록</Link>
          <h1 className="text-xl font-bold text-slate-900">{round}기 {selected ? `${mateActivityLabel(selected)} 관리` : "활동 회차 관리"}</h1>
        </div>
        <Link href={base + "&create=1"} className={button}>활동 회차 추가</Link>
      </header>}
      {cohort?.error || activities.error ? <p role="alert" className={panel}>회차 정보를 불러오지 못했습니다. 데이터베이스 연결 및 마이그레이션을 확인해 주세요.</p> : <>
        {!embedded && list.length > 0 && <nav aria-label="활동 회차" className="flex flex-wrap gap-2">
          {list.map((activity) => <Link key={activity.activity_no} href={`/admin/mate/activities/${round}/${activity.activity_no}`}
            aria-current={selected?.activity_no === activity.activity_no ? "page" : undefined}
            aria-label={mateActivityLabel(activity)} title={mateActivityLabel(activity)}
            className={selected?.activity_no === activity.activity_no ? button : outline}>
            <MateActivityTabLabel activity={activity} /> · {mateActivityStatus(activity)}
          </Link>)}
        </nav>}
        {embedded?.tabs?.(selected && !selected.closed_at && !roster?.error && !assignments?.error
          ? <MateRoundAddButton key={selected.activity_no}
            activity={selected.activity_no} activityLabel={mateActivityLabel(selected)} styles={selected.target_feed_styles ?? []} assigned={[...ownActivities.keys()]} />
          : null)}
        {selected ? (
          <MateSettingsProvider key={selected.activity_no}><div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-slate-200 px-3 py-2">
            <h3 className="text-sm font-bold">{mateActivityLabel(selected)}</h3>
            <span title={selected.closed_at ? `종료 ${formatMateDateTime(selected.closed_at)}` : undefined}
              className={`rounded px-2 py-0.5 text-xs font-bold ${selected.published && !selected.closed_at ? "bg-emerald-600 text-white" : "bg-slate-100 text-slate-700"}`}>
              {mateActivityStatus(selected)}
              {selected.published && !selected.closed_at && selected.response_deadline && ` · ${mateDeadlineLabel(selected.response_deadline)} 마감`}
            </span>
            <span className="text-sm text-slate-800">
              {mateActivityProducts(selected).length > 1
                ? <>{selected.product_name} 외 {mateActivityProducts(selected).length - 1}건</>
                : selected.product_name}
            </span>
            {matePickCount(selected) > 0 && <span className="rounded border border-slate-300 px-1.5 py-0.5 text-xs font-bold text-slate-700">선택형 · {matePickCount(selected)}개 고르기</span>}
            {(selected.response_deadline || selected.result_deadline) && <span className="text-xs text-slate-600">
              {selected.response_deadline && `접수 ~${formatMateShortDate(selected.response_deadline)}`}
              {selected.response_deadline && selected.result_deadline && " · "}
              {selected.result_deadline && `결과 ~${formatMateShortDate(selected.result_deadline)}`}
            </span>}
            <div className="ml-auto flex flex-wrap items-center gap-2">
              {!embedded && !selected.closed_at && !roster?.error && !assignments?.error && <MateRoundAddButton key={selected.activity_no}
                activity={selected.activity_no} activityLabel={mateActivityLabel(selected)} styles={selected.target_feed_styles ?? []} assigned={[...ownActivities.keys()]} />}
              <MateSettingsSlot />
              {joinedIds.length > 0 && <MateInvoiceButton round={round} activity={selected.activity_no} ids={joinedIds} mark={tracked} label="송장 다운"
                className="inline-flex min-h-9 items-center justify-center rounded-md border border-slate-300 bg-white px-3 text-sm font-bold text-slate-800 hover:bg-slate-50 disabled:opacity-50" />}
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
            <MateSettingsPanel>{settingsForm}</MateSettingsPanel>
          </div></MateSettingsProvider>
        ) : <section className={`${panel} !py-1`}>{settingsForm}</section>}
        {selected && <section className="min-w-0 space-y-2">
          <h2 className="sr-only">응답 · 이번 회차 대상 {targets.length.toLocaleString("ko-KR")}명</h2>
          {!selected.closed_at && !roster?.error && !assignments?.error && <MateRoundAddPanel key={selected.activity_no}
            round={round} activity={selected.activity_no} assigned={[...ownActivities.keys()]}
            everyone={(roster?.data ?? []).filter((app) => !ownActivities.has(app.id) && app.link_issued_at).map((app) => ({ id: app.id, styles: app.feed_styles }))}
            products={mateActivityProducts(selected).map(({ id, name }) => ({ id, name }))} />}
          {Boolean(ratings?.error) && <p role="alert" className="text-sm text-red-700">평가결과를 불러오지 못했습니다. 평가결과 SQL 적용 상태를 확인해 주세요.</p>}
          {Boolean(comments?.error) && <p role="alert" className="text-sm text-red-700">코멘트를 불러오지 못했습니다. 코멘트 SQL 적용 상태를 확인해 주세요.</p>}
          {costs && progress && <dl className="flex flex-wrap items-center gap-x-5 gap-y-1 rounded-lg border border-slate-200 px-3 py-2 text-[13px] tabular-nums">
            {([["대상", `${targets.length}`], ["참여", `${progress.joined}`], ["불참", `${progress.declined}`],
              ["미응답", `${progress.eligible - progress.joined - progress.declined}`], ["결과물", `${progress.submitted}`],
              ["송장 출력", tracked ? `${printedCount}/${joinedIds.length}` : "데이터 없음"],
              ["제품비", formatMateWon(costs.products)], [`택배비 (1인 ${formatMateWon(MATE_SHIPPING_COST)})`, formatMateWon(costs.shipping)]] as const)
              .map(([label, value]) => <div key={label} className="flex items-center gap-1.5"><dt className="text-slate-500">{label}</dt><dd className="font-bold">{value}</dd></div>)}
            <div className="ml-auto flex items-center gap-1.5"><dt className="text-slate-500">총비용</dt><dd className="text-base font-bold text-blue-700">{formatMateWon(costs.total)}</dd></div>
          </dl>}
          {!invoices && !answers?.error && <p className="text-xs text-amber-700">송장 출력 상태 SQL(migrate_add_workup_mate_invoice)을 적용하기 전이라 송장 상태는 &apos;데이터 없음&apos;으로 보입니다.</p>}
        </section>}
        {selected && (() => {
          const board = roster?.error || answers?.error || assignments?.error ? <p role="alert" className="text-sm text-red-700">응답을 불러오지 못했습니다.</p>
            : <MateResponseBoard key={selected.activity_no} round={round} activity={selected.activity_no} rows={rows} tracked={tracked} history={history} />;
          return embedded ? <MateOperationsTabs responses={board} mates={embedded.mates} mateCount={embedded.mateCount} scores={embedded.scores} /> : board;
        })()}
      </>}
    </Container>
  );
}
