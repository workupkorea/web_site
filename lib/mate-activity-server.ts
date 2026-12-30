import { createHash, randomUUID } from "node:crypto";
import { createAdminClient } from "./supabase-server";
import { seoulDate, type MateApplication } from "./mate";
import { MATE_IMAGE_MAX, mateActivityFor, mateActivityNumber, mateDeadlinePassed, matePickCount, mateActivityProducts, mateResponseProducts, type MateActivity, type MateActivityProgress, type MateAssignment, type MatePortal,
  type MatePortalResponse, type MateProductSelection, type MateProductSelectionInput, type MateProfile, type MateResponse } from "./mate-activities";
import { localMatePreview } from "./mate-server";
import { readMatePreview, writeMatePreview } from "./mate-preview-store";
import { verifyMateParticipant } from "./mate-participant-token";
import { logAudit } from "./audit-server";

const ACTIVITIES = "mate_activities";
const RESPONSES = "mate_activity_responses";
const ASSIGNMENTS = "mate_activity_assignments";
const APPLICATIONS = "mate_applications";
const PROFILE_COLUMNS = "id,round,name,sns_id,phone,address,gender,height_cm,feed_styles,link_version";
type Participant = MateProfile & Pick<MateApplication, "id" | "round"> & { link_version: number };
type MateShipment = Pick<MateResponse, "choice" | "size" | "color" | "additional_selections"> & {
  product_name: string;
  application_id?: string;
  recipient: Pick<MateApplication, "name" | "sns_id" | "phone" | "address">;
};

export class MateActivityClosedError extends Error {}
export class MateDeadlinePassedError extends Error {}
/** 메이트가 이미 제출한 응답·결과물은 본인이 다시 고칠 수 없다(관리자만 수정). */
export class MateAlreadySubmittedError extends Error {}

export async function deleteMateActivity(round: number, activity: number) {
  if (localMatePreview) {
    const preview = readMatePreview();
    const keep = (item: { round: number; activity_no: number }) => item.round !== round || item.activity_no !== activity;
    if (!preview.activities.some((item) => !keep(item))) return false;
    preview.activities = preview.activities.filter(keep);
    preview.assignments = preview.assignments?.filter(keep);
    preview.responses = preview.responses.filter(keep);
    preview.ratings = preview.ratings?.filter(keep);
    preview.comments = preview.comments?.filter(keep);
    preview.responseEdits = preview.responseEdits?.filter(keep);
    preview.activityAnalyses = preview.activityAnalyses?.filter(keep);
    writeMatePreview(preview);
    return true;
  }
  const { data, error } = await createAdminClient().from(ACTIVITIES).delete()
    .eq("round", round).eq("activity_no", activity).select("activity_no").maybeSingle();
  return !error && Boolean(data);
}

export async function listMateActivities(round: number, publishedOnly = false) {
  if (localMatePreview) {
    const data = readMatePreview().activities.filter((activity) => activity.round === round && (!publishedOnly || activity.published))
      .sort((a, b) => b.activity_no - a.activity_no);
    return { data: data.map(({ round, activity_no, display_no, target_feed_styles, product_name, product_info, product_url, published, product_image_version, product_image_versions, product_image_owners, size_options, color_options, additional_products, unit_cost, source_code, closed_at, response_deadline, result_deadline, product_pick_count }) =>
      ({ round, activity_no, display_no, target_feed_styles, product_name, product_info, product_url, published, product_image_version, product_image_versions, product_image_owners, size_options, color_options, additional_products, unit_cost, source_code, closed_at, response_deadline, result_deadline, product_pick_count })), error: null };
  }
  let query = createAdminClient().from(ACTIVITIES)
    .select("round,activity_no,display_no,target_feed_styles,product_name,product_info,product_url,product_image_version,product_image_versions,product_image_owners,size_options,color_options,additional_products,unit_cost,source_code,published,closed_at,response_deadline,result_deadline,product_pick_count").eq("round", round).order("activity_no", { ascending: false });
  if (publishedOnly) query = query.eq("published", true);
  const { data, error } = await query;
  return { data: data as MateActivity[] | null, error };
}

/** 회차별 제품 지정. activity를 생략하면 기수 전체, applicationId를 주면 한 사람만 */
export async function listMateAssignments(round: number, activity?: number, applicationId?: string): Promise<{ data: MateAssignment[]; error: unknown }> {
  if (localMatePreview) {
    return { data: (readMatePreview().assignments ?? []).filter((item) => item.round === round
      && (activity === undefined || item.activity_no === activity)
      && (applicationId === undefined || item.application_id === applicationId)), error: null };
  }
  const assignments: MateAssignment[] = [];
  const batchSize = 1000;
  for (let offset = 0; ; offset += batchSize) {
    let query = createAdminClient().from(ASSIGNMENTS).select("activity_no,application_id,product_ids").eq("round", round);
    if (activity !== undefined) query = query.eq("activity_no", activity);
    if (applicationId !== undefined) query = query.eq("application_id", applicationId);
    const { data, error } = await query.order("activity_no").order("application_id").range(offset, offset + batchSize - 1);
    if (error) return { data: [], error };
    assignments.push(...(data as MateAssignment[]));
    if (data.length < batchSize) return { data: assignments, error: null };
  }
}

/** 회차에 제품이 늘어나면 이미 대상으로 지정된 메이트에게도 새 제품을 함께 보낸다(종료된 회차 제외). */
export async function extendMateAssignments(round: number, activity: number) {
  // 메이트가 이미 고른 제품(고를 개수와 같은 길이)은 그대로 둔다.
  if (localMatePreview) {
    const preview = readMatePreview();
    const item = preview.activities.find((entry) => entry.round === round && entry.activity_no === activity);
    if (!item || item.closed_at) return;
    const all = mateActivityProducts(item).map((product) => product.id);
    const keep = matePickCount(item);
    for (const assignment of preview.assignments ?? []) {
      if (assignment.round === round && assignment.activity_no === activity && !(keep && assignment.product_ids.length === keep)) {
        assignment.product_ids = [...new Set([...assignment.product_ids, ...all])];
      }
    }
    writeMatePreview(preview);
    return;
  }
  const db = createAdminClient();
  const found = await db.from(ACTIVITIES).select("closed_at,size_options,color_options,additional_products,product_name,unit_cost,source_code,product_pick_count")
    .eq("round", round).eq("activity_no", activity).maybeSingle();
  if (found.error || !found.data || found.data.closed_at) return;
  const all = mateActivityProducts(found.data as MateActivity).map((product) => product.id);
  const keep = matePickCount(found.data as MateActivity);
  const current = await listMateAssignments(round, activity);
  for (const assignment of current.data) {
    if (keep && assignment.product_ids.length === keep) continue;
    const next = [...new Set([...assignment.product_ids, ...all])];
    if (next.length === assignment.product_ids.length) continue;
    await db.from(ASSIGNMENTS).update({ product_ids: next }).eq("round", round).eq("activity_no", activity).eq("application_id", assignment.application_id);
  }
}

/** 개인 링크를 발급받은 메이트만 남긴다. 링크가 없으면 회차 안내를 받을 수 없다. */
export async function onlyLinkIssued(round: number, ids: string[]) {
  if (localMatePreview) {
    return readMatePreview().applications.filter((entry) => entry.round === round && ids.includes(entry.id) && entry.link_issued_at).map((entry) => entry.id);
  }
  const { data } = await createAdminClient().from(APPLICATIONS).select("id").eq("round", round).in("id", ids).not("link_issued_at", "is", null);
  return (data ?? []).map((row: { id: string }) => row.id);
}

export type MateRoundTally = { assigned: number; joined: number; declined: number };

/** 기수 전체에서 사람별로 지정받은 회차, 참여한 회차, 거절한 회차 수 */
export async function tallyMateRound(round: number): Promise<Record<string, MateRoundTally>> {
  const tally: Record<string, MateRoundTally> = {};
  const entry = (id: string) => tally[id] ??= { assigned: 0, joined: 0, declined: 0 };
  const responses: Pick<MateResponse, "application_id" | "choice">[] = [];
  const loadResponses = async () => {
    if (localMatePreview) {
      responses.push(...readMatePreview().responses.filter((item) => item.round === round));
      return;
    }
    const batchSize = 1000;
    for (let offset = 0; ; offset += batchSize) {
      const { data, error } = await createAdminClient().from(RESPONSES).select("application_id,choice").eq("round", round)
        .order("activity_no").order("application_id").range(offset, offset + batchSize - 1);
      if (error || !data) break;
      responses.push(...(data as typeof responses));
      if (data.length < batchSize) break;
    }
  };
  const [assignments] = await Promise.all([listMateAssignments(round), loadResponses()]);
  for (const item of assignments.data) entry(item.application_id).assigned += 1;
  for (const item of responses) {
    if (item.choice === "yes") entry(item.application_id).joined += 1;
    else if (item.choice === "no") entry(item.application_id).declined += 1;
  }
  return tally;
}

/** 선정 메이트에게 제품을 지정한다(빈 목록은 대상 제외). 종료된 회차 등은 null */
export async function setMateAssignments(round: number, activity: number, ids: string[], productIds: string[]) {
  if (localMatePreview) {
    const preview = readMatePreview();
    const item = preview.activities.find((entry) => entry.round === round && entry.activity_no === activity);
    if (!item || item.closed_at) return null;
    const picked = mateActivityProducts(item).map((product) => product.id).filter((id) => productIds.includes(id));
    if (picked.length !== productIds.length) return null;
    let changed = 0;
    let skipped = 0;
    preview.assignments ??= [];
    for (const app of preview.applications.filter((entry) => entry.round === round && entry.status === "selected" && ids.includes(entry.id))) {
      const matches = (entry: { round: number; activity_no: number; application_id: string }) =>
        entry.round === round && entry.activity_no === activity && entry.application_id === app.id;
      if ((preview.assignments.find(matches)?.product_ids ?? []).join() === picked.join()) continue;
      if (preview.responses.some((entry) => matches(entry) && entry.result_instagram_url)) {
        skipped++;
        continue;
      }
      preview.responses = preview.responses.filter((entry) => !matches(entry));
      preview.assignments = preview.assignments.filter((entry) => !matches(entry));
      if (picked.length) preview.assignments.push({ round, activity_no: activity, application_id: app.id, product_ids: picked });
      changed++;
    }
    writeMatePreview(preview);
    return { changed, skipped };
  }
  const { data, error } = await createAdminClient().rpc("set_mate_activity_assignments", {
    p_round: round, p_activity_no: activity, p_application_ids: ids, p_product_ids: productIds,
  });
  return error ? null : data as { changed: number; skipped: number } | null;
}

export async function listMateActivityCohorts() {
  if (localMatePreview) {
    const rounds = readMatePreview().activities.filter((activity) => activity.published || activity.closed_at).map((activity) => activity.round);
    return { data: new Set(rounds), error: null };
  }
  const { data, error } = await createAdminClient().from("mate_rounds").select("round,mate_activities!inner(activity_no)")
    .or("published.eq.true,closed_at.not.is.null", { referencedTable: ACTIVITIES })
    .limit(1, { referencedTable: ACTIVITIES });
  return { data: new Set<number>((data ?? []).map((item) => item.round)), error };
}

export async function listMateActivityProgress(round: number) {
  if (localMatePreview) {
    const preview = readMatePreview();
    const roster = new Set(preview.applications.filter((app) => app.round === round && app.status === "selected").map((app) => app.id));
    const progress = new Map<number, MateActivityProgress>();
    for (const activity of preview.activities.filter((item) => item.round === round)) {
      const row = { activity_no: activity.activity_no, eligible: 0, joined: 0, declined: 0, submitted: 0, products_cost: 0 as number | null };
      for (const assignment of preview.assignments ?? []) {
        if (assignment.round !== round || assignment.activity_no !== activity.activity_no || !roster.has(assignment.application_id)) continue;
        const own = mateActivityFor(activity, assignment.product_ids);
        if (!own) continue;
        row.eligible++;
        const response = preview.responses.find((item) => item.round === round && item.activity_no === activity.activity_no
          && item.application_id === assignment.application_id);
        if (!response) continue;
        row[response.choice === "yes" ? "joined" : "declined"]++;
        if (response.choice !== "yes") continue;
        if (response.result_instagram_url) row.submitted++;
        const costs = mateActivityProducts(own).map((product) => product.unit_cost);
        row.products_cost = row.products_cost === null || costs.some((cost) => cost === null)
          ? null : costs.reduce<number>((sum, cost) => sum + (cost ?? 0), row.products_cost);
      }
      progress.set(activity.activity_no, row);
    }
    for (const { round: cohort, ...analysis } of preview.activityAnalyses ?? []) {
      if (cohort === round && progress.has(analysis.activity_no)) progress.set(analysis.activity_no, analysis);
    }
    return { data: [...progress.values()], error: null };
  }
  const { data, error } = await createAdminClient().rpc("mate_activity_progress", { p_round: round });
  return { data: data as MateActivityProgress[] | null, error };
}

export async function storeMateActivity(activity: MateActivity, create: boolean, image?: MateActivityImageChange,
  keep?: { link: boolean; info: boolean }) {
  const { product_url, product_info, ...details } = activity;
  const record = create ? { ...activity, ...image } : {
    ...details,
    ...(!keep?.link ? { product_url } : {}),
    ...(!keep?.info ? { product_info } : {}),
    ...image,
  };
  if (localMatePreview) {
    const preview = readMatePreview();
    if (!preview.rounds.some((round) => round.round === activity.round)) return "failed";
    const index = preview.activities.findIndex((item) => item.round === activity.round && item.activity_no === activity.activity_no);
    if (create && index >= 0) return "duplicate";
    if (!create && index < 0) return "failed";
    if (create) preview.activities.push({ ...activity, ...image });
    else preview.activities[index] = { ...preview.activities[index], ...record };
    writeMatePreview(preview);
    return "saved";
  }
  const table = createAdminClient().from(ACTIVITIES);
  const query = create ? table.insert(record) : table.update(record).eq("round", activity.round).eq("activity_no", activity.activity_no);
  const { data, error } = await query.select("activity_no").maybeSingle();
  if (error?.code === "23505") return "duplicate";
  return error || !data ? "failed" : "saved";
}

export type MateActivityImageChange = { product_image_webp: string | null; product_image_version: string | null };

export async function setMateActivityClosed(round: number, activity: number, closed: boolean) {
  const closed_at = closed ? new Date().toISOString() : null;
  if (localMatePreview) {
    const preview = readMatePreview();
    const item = preview.activities.find((entry) => entry.round === round && entry.activity_no === activity);
    if (!item) return false;
    if (Boolean(item.closed_at) !== closed) {
      item.closed_at = closed_at;
      writeMatePreview(preview);
    }
    return true;
  }
  const table = createAdminClient().from(ACTIVITIES);
  let query = table.update({ closed_at }).eq("round", round).eq("activity_no", activity);
  query = closed ? query.is("closed_at", null) : query.not("closed_at", "is", null);
  const { data, error } = await query.select("closed_at").maybeSingle();
  if (error) return false;
  if (data) return true;
  const existing = await table.select("closed_at").eq("round", round).eq("activity_no", activity).maybeSingle();
  return !existing.error && Boolean(existing.data) && Boolean(existing.data?.closed_at) === closed;
}

export async function getMateActivityImage(round: number, activity: number, access: "admin" | "participant" | { publicVersion: string }, version?: string | null) {
  const publicVersion = typeof access === "object" ? access.publicVersion : null;
  const want = publicVersion ?? version ?? null;
  let row: { product_image_webp?: string | null; product_image_version?: string | null; product_image_versions?: string[] | null; product_images_webp?: Record<string, string> | null } | null;
  if (localMatePreview) {
    const preview = readMatePreview();
    if (publicVersion && !preview.rounds.some((cohort) => cohort.round === round && cohort.published)) return null;
    row = preview.activities.find((entry) => entry.round === round && entry.activity_no === activity && (access === "admin" || entry.published)) ?? null;
  } else {
    let query = createAdminClient().from(ACTIVITIES).select("product_image_webp,product_image_version,product_image_versions,product_images_webp,mate_rounds!inner(published)")
      .eq("round", round).eq("activity_no", activity);
    if (access !== "admin") query = query.eq("published", true);
    if (publicVersion) query = query.eq("mate_rounds.published", true);
    const { data, error } = await query.maybeSingle();
    if (error) throw error;
    row = data;
  }
  if (!row) return null;
  const extras = row.product_image_versions ?? [];
  if (!want) return row.product_image_webp ?? (extras[0] ? row.product_images_webp?.[extras[0]] ?? null : null);
  if (want === row.product_image_version) return row.product_image_webp ?? null;
  return extras.includes(want) ? row.product_images_webp?.[want] ?? null : null;
}

type ImageRow = { product_image_version: string | null; product_image_versions: string[] | null; product_images_webp: Record<string, string> | null; product_image_owners?: Record<string, string> | null };

/** 제품 사진 한 장을 추가한다. 새 버전 id, 없는 회차면 "missing", 한도 초과면 "full" */
export async function addMateActivityImage(round: number, activity: number, webp: string, productId: string | null = null): Promise<string | "missing" | "full"> {
  const version = randomUUID();
  const apply = (row: ImageRow) => {
    const versions = row.product_image_versions ?? [];
    if ((row.product_image_version ? 1 : 0) + versions.length >= MATE_IMAGE_MAX) return null;
    return { product_image_versions: [...versions, version], product_images_webp: { ...(row.product_images_webp ?? {}), [version]: webp },
      product_image_owners: productId ? { ...(row.product_image_owners ?? {}), [version]: productId } : (row.product_image_owners ?? {}) };
  };
  if (localMatePreview) {
    const preview = readMatePreview();
    const item = preview.activities.find((entry) => entry.round === round && entry.activity_no === activity);
    if (!item) return "missing";
    const patch = apply({ product_image_version: item.product_image_version ?? null, product_image_versions: item.product_image_versions ?? null, product_images_webp: item.product_images_webp ?? null, product_image_owners: item.product_image_owners ?? null });
    if (!patch) return "full";
    Object.assign(item, patch);
    writeMatePreview(preview);
    return version;
  }
  const table = createAdminClient().from(ACTIVITIES);
  const { data, error } = await table.select("product_image_version,product_image_versions,product_images_webp,product_image_owners").eq("round", round).eq("activity_no", activity).maybeSingle();
  if (error || !data) return "missing";
  const patch = apply(data as ImageRow);
  if (!patch) return "full";
  const result = await table.update(patch).eq("round", round).eq("activity_no", activity).select("activity_no").maybeSingle();
  return result.error || !result.data ? "missing" : version;
}

export async function removeMateActivityImage(round: number, activity: number, version: string) {
  const apply = (row: ImageRow) => {
    if (row.product_image_version === version) return { product_image_version: null, product_image_webp: null };
    const versions = (row.product_image_versions ?? []).filter((entry) => entry !== version);
    const { [version]: _removed, ...rest } = row.product_images_webp ?? {};
    const { [version]: _owner, ...owners } = row.product_image_owners ?? {};
    return { product_image_versions: versions, product_images_webp: rest, product_image_owners: owners };
  };
  if (localMatePreview) {
    const preview = readMatePreview();
    const item = preview.activities.find((entry) => entry.round === round && entry.activity_no === activity);
    if (!item) return false;
    Object.assign(item, apply({ product_image_version: item.product_image_version ?? null, product_image_versions: item.product_image_versions ?? null, product_images_webp: item.product_images_webp ?? null, product_image_owners: item.product_image_owners ?? null }));
    writeMatePreview(preview);
    return true;
  }
  const table = createAdminClient().from(ACTIVITIES);
  const { data, error } = await table.select("product_image_version,product_image_versions,product_images_webp,product_image_owners").eq("round", round).eq("activity_no", activity).maybeSingle();
  if (error || !data) return false;
  const result = await table.update(apply(data as ImageRow)).eq("round", round).eq("activity_no", activity).select("activity_no").maybeSingle();
  return !result.error && Boolean(result.data);
}

export async function mateParticipantForRequest(request: Request) {
  const token = request.headers.get("authorization")?.match(/^Bearer ([^ ]+)$/)?.[1];
  const parsed = token && verifyMateParticipant(token);
  return parsed ? loadMateParticipant(parsed.id, parsed.version) : null;
}

export async function listMateActivityResponses(round: number, activity: number, ids: string[]) {
  if (!ids.length) return { data: [] as MateResponse[], error: null };
  if (localMatePreview) {
    return { data: readMatePreview().responses.filter((item) => item.round === round && item.activity_no === activity && ids.includes(item.application_id)), error: null };
  }
  const { data, error } = await createAdminClient().from(RESPONSES)
    .select("round,activity_no,application_id,choice,size,color,result_instagram_url,result_submitted_at,additional_selections,decline_reason,updated_at")
    .eq("round", round).eq("activity_no", activity).in("application_id", ids);
  return { data: data as MateResponse[] | null, error };
}

export type MateInvoiceStates = {
  /** false면 출력 기록을 남기기 전에 진행한 회차라 '데이터 없음'으로 보여 준다. */
  tracked: boolean;
  rows: Map<string, { printedAt: string | null; reprintedAt: string | null; respondedAt: string | null }>;
};

/** 송장 출력 상태. SQL을 적용하기 전이면 null */
export async function listMateInvoiceStates(round: number, activity: number): Promise<MateInvoiceStates | null> {
  if (localMatePreview) {
    const preview = readMatePreview();
    const item = preview.activities.find((entry) => entry.round === round && entry.activity_no === activity) as
      (MateActivity & { round: number; invoice_tracked?: boolean }) | undefined;
    if (!item) return null;
    return {
      tracked: item.invoice_tracked ?? mateActivityNumber(item) !== 1,
      rows: new Map(preview.responses.filter((entry) => entry.round === round && entry.activity_no === activity)
        .map((entry) => [entry.application_id, { printedAt: entry.invoice_printed_at ?? null, reprintedAt: entry.invoice_reprinted_at ?? null, respondedAt: entry.first_responded_at ?? entry.updated_at ?? null }])),
    };
  }
  const db = createAdminClient();
  const [item, responses] = await Promise.all([
    db.from(ACTIVITIES).select("invoice_tracked").eq("round", round).eq("activity_no", activity).maybeSingle(),
    db.from(RESPONSES).select("application_id,invoice_printed_at,invoice_reprinted_at,first_responded_at").eq("round", round).eq("activity_no", activity).limit(1000),
  ]);
  if (item.error || responses.error || !item.data) return null;
  return {
    tracked: Boolean(item.data.invoice_tracked),
    rows: new Map((responses.data ?? []).map((row) => [row.application_id as string,
      { printedAt: row.invoice_printed_at as string | null, reprintedAt: row.invoice_reprinted_at as string | null, respondedAt: row.first_responded_at as string | null }])),
  };
}

/** 참여 응답의 송장 출력 상태를 바꾼다. 처음 출력일은 유지하고, 다시 받으면 재출력일을 남긴다.
 *  again은 이미 출력했던 사람 수. 저장하지 못하면 null */
export async function setMateInvoiceState(round: number, activity: number, ids: string[], printed: boolean): Promise<{ again: number } | null> {
  const states = await listMateInvoiceStates(round, activity);
  if (!states?.tracked) return null;
  const again = ids.filter((id) => states.rows.get(id)?.printedAt).length;
  const at = new Date().toISOString();
  if (localMatePreview) {
    const preview = readMatePreview();
    for (const entry of preview.responses) {
      if (entry.round !== round || entry.activity_no !== activity || entry.choice !== "yes" || !ids.includes(entry.application_id)) continue;
      entry.invoice_reprinted_at = printed && entry.invoice_printed_at ? at : null;
      entry.invoice_printed_at = printed ? entry.invoice_printed_at ?? at : null;
    }
    writeMatePreview(preview);
    return { again };
  }
  const update = (values: Record<string, string | null>) => createAdminClient().from(RESPONSES).update(values)
    .eq("round", round).eq("activity_no", activity).eq("choice", "yes").in("application_id", ids);
  // 재출력 표시를 먼저 해야 이번에 처음 받은 사람이 재출력으로 잡히지 않는다.
  const first = printed ? await update({ invoice_reprinted_at: at }).not("invoice_printed_at", "is", null) : await update({ invoice_printed_at: null, invoice_reprinted_at: null });
  if (first.error) return null;
  if (printed && (await update({ invoice_printed_at: at }).is("invoice_printed_at", null)).error) return null;
  return { again };
}

export async function listMateShipments(round: number, activity: number): Promise<MateShipment[]> {
  const today = seoulDate();
  if (localMatePreview) {
    const preview = readMatePreview();
    const recipients = new Map(preview.applications
      .filter((app) => app.round === round && app.status === "selected" && app.retain_through >= today)
      .map(({ id, name, sns_id, phone, address }) => [id, { name, sns_id, phone, address }]));
    const item = preview.activities.find((entry) => entry.round === round && entry.activity_no === activity);
    return preview.responses.flatMap((response) => {
      const recipient = recipients.get(response.application_id);
      if (!item || !recipient || response.round !== round || response.activity_no !== activity || response.choice !== "yes") return [];
      const own = mateActivityFor(item, preview.assignments?.find((entry) => entry.round === round && entry.activity_no === activity
        && entry.application_id === response.application_id)?.product_ids);
      return own ? [{ application_id: response.application_id, choice: response.choice, size: response.size, color: response.color,
        additional_selections: response.additional_selections, product_name: own.product_name, recipient }] : [];
    });
  }

  const db = createAdminClient();
  const [activities, assignments] = await Promise.all([listMateActivities(round), listMateAssignments(round, activity)]);
  if (activities.error || assignments.error) throw activities.error || assignments.error;
  const item = activities.data?.find((entry) => entry.activity_no === activity);
  const assigned = new Map(assignments.data.map((entry) => [entry.application_id, entry.product_ids]));
  const shipments: MateShipment[] = [];
  const batchSize = 500;
  let cursor: string | undefined;
  for (;;) {
    let query = db.from(RESPONSES).select("application_id,choice,size,color,additional_selections,recipient:mate_applications!inner(name,sns_id,phone,address)")
      .eq("round", round).eq("activity_no", activity).eq("choice", "yes")
      .eq("recipient.status", "selected").gte("recipient.retain_through", today)
      .order("application_id").limit(batchSize);
    if (cursor) query = query.gt("application_id", cursor);
    const { data, error } = await query.overrideTypes<(Omit<MateShipment, "product_name"> & { application_id: string })[], { merge: false }>();
    if (error) throw error;
    for (const row of data ?? []) {
      const own = item && mateActivityFor(item, assigned.get(row.application_id));
      if (own) shipments.push({ ...row, product_name: own.product_name });
    }
    if (!data?.length || data.length < batchSize) return shipments;
    cursor = data[data.length - 1].application_id;
  }
}

export async function listMateSubmittedResults(round: number, activity: number | null, offset: number, limit: number) {
  if (localMatePreview) {
    const preview = readMatePreview();
    const creators = new Map(preview.applications.filter((app) => app.round === round).map((app) => [app.id, app]));
    const submissions = preview.responses.flatMap((response) => {
      if (response.round !== round || (activity !== null && activity !== response.activity_no)
        || !response.result_instagram_url || !response.result_submitted_at) return [];
      const creator = creators.get(response.application_id);
      if (!creator) return [];
      return [{
        activity_no: response.activity_no,
        application_id: response.application_id,
        response_updated_at: response.updated_at,
        result_instagram_url: response.result_instagram_url,
        result_submitted_at: response.result_submitted_at,
        creator: { name: creator.name, sns_id: creator.sns_id },
      }];
    }).sort((a, b) => a.activity_no - b.activity_no || b.result_submitted_at.localeCompare(a.result_submitted_at)
      || a.application_id.localeCompare(b.application_id));
    return { data: submissions.slice(offset, offset + limit), count: submissions.length, error: null };
  }

  let query = createAdminClient().from(RESPONSES)
    .select("activity_no,application_id,response_updated_at:updated_at,result_instagram_url,result_submitted_at,creator:mate_applications!inner(name,sns_id)", { count: "exact" })
    .eq("round", round)
    .not("result_instagram_url", "is", null)
    .not("result_submitted_at", "is", null);
  if (activity !== null) query = query.eq("activity_no", activity);
  return await query
    .order("activity_no")
    .order("result_submitted_at", { ascending: false })
    .order("application_id")
    .range(offset, offset + limit - 1)
    .overrideTypes<Array<{
      activity_no: number;
      application_id: string;
      response_updated_at: string;
      result_instagram_url: string;
      result_submitted_at: string;
      creator: { name: string; sns_id: string };
    }>, { merge: false }>();
}

function activeParticipant(application: MateApplication, id: string, version: number) {
  return application.id === id && (application.link_version ?? 0) === version
    && application.status === "selected" && application.retain_through >= seoulDate();
}

function profileFrom({ name, sns_id, phone, address, gender, height_cm, feed_styles }: MateProfile): MateProfile {
  return { name, sns_id, phone, address, gender, height_cm, feed_styles };
}

export async function loadMateParticipant(id: string, version: number): Promise<Participant | null> {
  if (localMatePreview) {
    const app = readMatePreview().applications.find((item) => activeParticipant(item, id, version));
    return app ? { id, round: app.round, link_version: version, ...profileFrom(app) } : null;
  }
  const { data, error } = await createAdminClient().from(APPLICATIONS).select(PROFILE_COLUMNS)
    .eq("id", id).eq("link_version", version).eq("status", "selected").gte("retain_through", seoulDate()).maybeSingle();
  if (error) throw error;
  return data as Participant | null;
}

export async function loadMatePortal(participant: Participant): Promise<MatePortal> {
  const { round, id } = participant;
  const answers = localMatePreview
    ? { data: readMatePreview().responses.filter((item) => item.round === round && item.application_id === id), error: null }
    : await createAdminClient().from(RESPONSES).select("activity_no,choice,size,color,result_instagram_url,result_submitted_at,additional_selections,decline_reason,updated_at").eq("round", round).eq("application_id", id);
  const activities = await listMateActivities(round);
  if (activities.error || answers.error) throw activities.error || answers.error;
  const byNumber = new Map<number, MatePortalResponse>((answers.data ?? []).map((item) => [item.activity_no, {
    choice: item.choice, size: item.size, color: item.color ?? null,
    result_instagram_url: item.result_instagram_url ?? null, result_submitted_at: item.result_submitted_at ?? null,
    additional_selections: item.additional_selections ?? [], decline_reason: item.decline_reason ?? null, updated_at: item.updated_at,
  }]));
  const assignments = await listMateAssignments(round, undefined, id);
  if (assignments.error) throw assignments.error;
  const assigned = new Map(assignments.data.map((item) => [item.activity_no, item.product_ids]));
  // 제품을 지정받은 회차만 본인에게 보인다.
  // 고르는 회차는 지정받은 대상이면 전체 제품을 보여 주고, 이미 고른 제품은 별도로 표시한다.
  const picking = new Map<number, MateActivity>();
  const available = (activities.data ?? []).flatMap((activity) => {
    const own = assigned.get(activity.activity_no);
    if (own?.length && matePickCount(activity)) {
      picking.set(activity.activity_no, activity);
      return mateActivityFor(activity, mateActivityProducts(activity).map((product) => product.id)) ?? [];
    }
    return mateActivityFor(activity, own) ?? [];
  });
  const stamp = createHash("sha256").update("workup-mate-number:" + id).digest("hex").slice(0, 12);
  const number = (Number.parseInt(stamp, 16) % 10_000_000_000).toString().padStart(10, "0");
  return {
    round,
    mate_no: number.slice(0, 5) + "-" + number.slice(5),
    profile: profileFrom(participant),
    history: available.flatMap(({ activity_no, display_no, target_feed_styles, product_name }) => {
      const response = byNumber.get(activity_no);
      return response ? [{ activity_no, display_no, target_feed_styles, product_name, response }] : [];
    }),
    activities: available.filter((activity) => activity.published).map(({ activity_no, display_no, target_feed_styles, product_name, product_info, product_url, product_image_version, product_image_versions, product_image_owners, size_options, color_options, additional_products, closed_at, response_deadline, result_deadline }) => ({
      activity_no, display_no, target_feed_styles, product_name, product_info, product_url, product_image_version, product_image_versions, product_image_owners, size_options, color_options, closed_at, response_deadline, result_deadline,
      additional_products: additional_products?.map(({ id, name, size_options, color_options, product_url }) =>
        ({ id, name, size_options, color_options, product_url })),
      response: byNumber.get(activity_no) ?? null,
      ...(picking.has(activity_no) ? (() => {
        const source = picking.get(activity_no)!;
        const count = matePickCount(source);
        const mine = assigned.get(activity_no) ?? [];
        return { pick: {
          count,
          products: mateActivityProducts(source).map(({ id, name, size_options, color_options, product_url }) => ({ id, name, size_options, color_options, product_url })),
          picked: byNumber.get(activity_no)?.choice === "yes" && mine.length === count ? mine : [],
        } };
      })() : {}),
    })),
  };
}

export async function updateMateProfile(participant: Participant, patch: Partial<MateProfile>) {
  if (!Object.keys(patch).length) return "saved";
  if (localMatePreview) {
    const preview = readMatePreview();
    const app = preview.applications.find((item) => activeParticipant(item, participant.id, participant.link_version));
    if (!app) return "failed";
    if (patch.sns_id && preview.applications.some((item) => item.round === app.round && item.id !== app.id && item.sns_id === patch.sns_id)) return "duplicate";
    Object.assign(app, patch);
    writeMatePreview(preview);
    return "saved";
  }
  const { data, error } = await createAdminClient().from(APPLICATIONS).update(patch)
    .eq("id", participant.id).eq("link_version", participant.link_version).eq("status", "selected").gte("retain_through", seoulDate()).select("id").maybeSingle();
  if (error?.code === "23505") return "duplicate";
  return error || !data ? "failed" : "saved";
}

/** 고르는 회차의 선택을 검증하고, 기존 저장 구조(첫 제품 + 추가 제품)로 바꾼다. 고른 제품은 활동 회차의 제품 순서를 따른다. */
function pickSelection(activity: MateActivity, picks: MateProductSelectionInput[]) {
  const count = matePickCount(activity);
  const products = mateActivityProducts(activity);
  if (!count || picks.length !== count) return null;
  const ordered = products.flatMap((product) => {
    const pick = picks.find((item) => item.product_id === product.id);
    if (!pick) return [];
    const badSize = !pick.size || (product.size_options.length > 0 && !product.size_options.includes(pick.size));
    const badColor = product.color_options.length > 0 && (!pick.color || !product.color_options.includes(pick.color));
    return badSize || badColor ? [null] : [{ product, pick }];
  });
  if (ordered.length !== count || ordered.some((item) => item === null)) return null;
  const chosen = ordered as { product: (typeof products)[number]; pick: MateProductSelectionInput }[];
  return {
    ids: chosen.map(({ product }) => product.id),
    size: chosen[0].pick.size, color: chosen[0].pick.color,
    additional: chosen.slice(1).map(({ pick }) => pick),
  };
}

export async function saveMateResponse(participant: Participant, activity: number, choice: MateResponse["choice"],
  size: string | null, color: string | null, additional: MateProductSelectionInput[], reason: string | null = null, picks: MateProductSelectionInput[] | null = null, byAdmin = false): Promise<MatePortalResponse | null> {
  if (!byAdmin && (await listMateActivityResponses(participant.round, activity, [participant.id])).data?.length) throw new MateAlreadySubmittedError();
  if (localMatePreview) {
    const preview = readMatePreview();
    if (!preview.applications.some((item) => activeParticipant(item, participant.id, participant.link_version))) return null;
    const found = preview.activities.find((item) => item.round === participant.round && item.activity_no === activity && item.published);
    const mine = preview.assignments?.find((item) => item.round === participant.round
      && item.activity_no === activity && item.application_id === participant.id);
    if (found && mine && !found.closed_at && choice === "yes" && matePickCount(found)) {
      const picked = pickSelection(found, picks ?? []);
      if (!picked) return null;
      mine.product_ids = picked.ids;
      size = picked.size; color = picked.color; additional = picked.additional;
    }
    const available = found && mateActivityFor(found, mine?.product_ids);
    if (!available) return null;
    if (available.closed_at) throw new MateActivityClosedError();
    if (!byAdmin && mateDeadlinePassed(available.response_deadline, seoulDate())) throw new MateDeadlinePassedError();
    const normalized: MateProductSelection[] = [];
    if (choice === "yes") {
      if (!size || (available.size_options?.length && !available.size_options.includes(size))
        || (available.color_options?.length && (!color || !available.color_options.includes(color)))) return null;
      const products = available.additional_products ?? [];
      if (additional.length !== products.length) return null;
      for (const product of products) {
        const selection = additional.find((item) => item.product_id === product.id);
        if (!selection || (product.size_options.length && !product.size_options.includes(selection.size))
          || (product.color_options.length && (!selection.color || !product.color_options.includes(selection.color)))) return null;
        normalized.push({ ...selection, product_name: product.name });
      }
    }
    const response = { round: participant.round, application_id: participant.id, activity_no: activity,
      choice, size, color, additional_selections: normalized, decline_reason: choice === "no" ? reason : null, updated_at: new Date().toISOString() };
    const index = preview.responses.findIndex((item) => item.round === response.round && item.activity_no === activity && item.application_id === participant.id);
    if (index < 0) preview.responses.push({ ...response, first_responded_at: response.updated_at });
    else preview.responses[index] = { ...preview.responses[index], first_responded_at: preview.responses[index].first_responded_at ?? preview.responses[index].updated_at, ...response };
    writeMatePreview(preview);
    return { choice, size, color, additional_selections: normalized, decline_reason: response.decline_reason, updated_at: response.updated_at };
  }
  const db = createAdminClient();
  const due = await db.from(ACTIVITIES).select("response_deadline,product_pick_count,product_name,product_url,size_options,color_options,additional_products,unit_cost,source_code")
    .eq("round", participant.round).eq("activity_no", activity).maybeSingle();
  if (!byAdmin && mateDeadlinePassed(due.data?.response_deadline as string | null | undefined, seoulDate())) throw new MateDeadlinePassedError();
  if (choice === "yes" && due.data && matePickCount(due.data as MateActivity)) {
    const picked = pickSelection(due.data as MateActivity, picks ?? []);
    if (!picked) return null;
    const narrowed = await db.from(ASSIGNMENTS).update({ product_ids: picked.ids })
      .eq("round", participant.round).eq("activity_no", activity).eq("application_id", participant.id).select("activity_no").maybeSingle();
    if (narrowed.error || !narrowed.data) return null;
    size = picked.size; color = picked.color; additional = picked.additional;
  }
  const { data, error } = await db.rpc("save_mate_activity_response", {
    p_round: participant.round, p_activity_no: activity, p_application_id: participant.id, p_choice: choice,
    p_size: size, p_color: color, p_link_version: participant.link_version, p_additional_selections: additional,
  });
  if (error?.code === "55000" && error.message === "mate_activity_closed") throw new MateActivityClosedError();
  if (error) throw error;
  if (!Array.isArray(data)) return null;

  await db.from(RESPONSES).update({ decline_reason: choice === "no" ? reason : null })
    .eq("round", participant.round).eq("activity_no", activity).eq("application_id", participant.id);
  const { data: saved } = await db.from(RESPONSES).select("choice,size,color,additional_selections,decline_reason,updated_at")
    .eq("round", participant.round).eq("activity_no", activity).eq("application_id", participant.id).maybeSingle();
  return saved as MatePortalResponse | null
    ?? { choice, size, color, additional_selections: data as MateProductSelection[], decline_reason: choice === "no" ? reason : null, updated_at: null };
}
async function mateLinkVersion(round: number, id: string) {
  if (localMatePreview) {
    const found = readMatePreview().applications.find((item) => item.round === round && item.id === id);
    return found ? { version: found.link_version, name: found.name } : null;
  }
  const { data } = await createAdminClient().from("mate_applications").select("link_version,name").eq("round", round).eq("id", id).maybeSingle();
  return data ? { version: Number(data.link_version ?? 0), name: String(data.name ?? "") } : null;
}

/** 관리자가 이 회차 응답을 고친 기록(최신순). 활동 로그에서 읽는다. */
export async function listMateResponseEdits(round: number, activity: number) {
  if (localMatePreview) {
    return (readMatePreview().responseEdits ?? []).filter((item) => item.round === round && item.activity_no === activity)
      .sort((a, b) => b.created_at.localeCompare(a.created_at)).map(({ actor_name, summary, created_at, target_id }) => ({ actor_name, summary, created_at, target_id: target_id as string | null }));
  }
  try {
    const { data } = await createAdminClient().from("audit_logs").select("actor_name,summary,created_at,target_id")
      .eq("resource", "mate_response").like("summary", `메이트 ${round}기 ${activity}회차 %`).order("created_at", { ascending: false }).limit(500);
    return (data ?? []) as { actor_name: string; summary: string; created_at: string; target_id: string | null }[];
  } catch {
    return [];
  }
}

/** 관리자가 메이트의 결과물 링크를 대신 고친다(비우면 제출 취소). 종료된 회차는 고칠 수 없다. */
export async function adminSetMateResult(round: number, activity: number, id: string, url: string | null): Promise<"saved" | "closed" | "missing"> {
  const item = (await listMateActivities(round)).data?.find((entry) => entry.activity_no === activity);
  const link = await mateLinkVersion(round, id);
  const before = (await listMateActivityResponses(round, activity, [id])).data?.[0];
  if (!item || link === null || before?.choice !== "yes") return "missing";
  if (item.closed_at) return "closed";
  const submittedAt = url ? new Date().toISOString() : null;
  if (localMatePreview) {
    const preview = readMatePreview();
    const answer = preview.responses.find((entry) => entry.round === round && entry.activity_no === activity && entry.application_id === id);
    if (!answer) return "missing";
    answer.result_instagram_url = url;
    answer.result_submitted_at = submittedAt;
    if (before.result_instagram_url !== url) preview.ratings = preview.ratings?.filter((entry) => entry.round !== round || entry.activity_no !== activity || entry.application_id !== id);
    writeMatePreview(preview);
  } else {
    const { error } = await createAdminClient().from(RESPONSES).update({ result_instagram_url: url, result_submitted_at: submittedAt })
      .eq("round", round).eq("activity_no", activity).eq("application_id", id);
    if (error) throw error;
  }
  const summary = `메이트 ${round}기 ${activity}회차 '${link.name}' 결과물 수정: ${before.result_instagram_url ?? "미제출"} → ${url ?? "제출 취소"}`;
  if (localMatePreview) {
    const preview = readMatePreview();
    preview.responseEdits = [...(preview.responseEdits ?? []), { round, activity_no: activity, actor_name: "관리자", summary, created_at: new Date().toISOString(), target_id: id }];
    writeMatePreview(preview);
  } else {
    await logAudit({ action: "update", resource: "mate_response", resourceLabel: "메이트 응답", target: link.name, targetId: id, summary });
  }
  return "saved";
}

/** 메이트를 회차에서 빼고, 사유를 수정 히스토리에 남긴다. 결과물을 낸 메이트는 빼지 않는다. */
export async function excludeMateFromActivity(round: number, activity: number, id: string, reason: string): Promise<"removed" | "submitted" | "failed"> {
  const link = await mateLinkVersion(round, id);
  if (link === null) return "failed";
  const result = await setMateAssignments(round, activity, [id], []);
  if (!result) return "failed";
  if (!result.changed) return result.skipped ? "submitted" : "failed";
  const summary = `메이트 ${round}기 ${activity}회차 '${link.name}' 회차 제외 · 사유: ${reason}`;
  if (localMatePreview) {
    const preview = readMatePreview();
    preview.responseEdits = [...(preview.responseEdits ?? []), { round, activity_no: activity, actor_name: "관리자", summary, created_at: new Date().toISOString(), target_id: id }];
    writeMatePreview(preview);
  } else {
    await logAudit({ action: "update", resource: "mate_response", resourceLabel: "메이트 응답", target: link.name, targetId: id, summary });
  }
  return "removed";
}

/** 응답을 "참여 · 제품 사이즈 컬러" 한 줄로 요약한다. 로그용. */
function describeMateResponse(productName: string, response?: Pick<MateResponse, "choice" | "size" | "color" | "additional_selections" | "decline_reason">) {
  if (!response) return "미응답";
  if (response.choice === "no") return `불참${response.decline_reason ? `(${response.decline_reason})` : ""}`;
  const items = mateResponseProducts(productName, response).map((item) => [item.name, item.size, item.color].filter(Boolean).join(" "));
  return `참여 ${items.join(" | ")}`;
}

/** 관리자가 메이트의 응답을 대신 고친다. 마감 기한은 무시하고, 종료된 회차는 고칠 수 없다. */
export async function adminSetMateResponse(round: number, activity: number, id: string,
  input: { choice: "yes" | "no"; reason: string | null; selections: MateProductSelectionInput[] }): Promise<"saved" | "invalid" | "closed" | "missing"> {
  const listed = await listMateActivities(round);
  const item = listed.data?.find((entry) => entry.activity_no === activity);
  if (!item) return "missing";
  if (item.closed_at) return "closed";
  const link = await mateLinkVersion(round, id);
  if (link === null) return "missing";
  const participant = { round, id, link_version: link.version } as Participant;
  const before = (await listMateActivityResponses(round, activity, [id])).data?.[0];
  try {
    let saved: MatePortalResponse | null;
    if (input.choice === "no") {
      if (!input.reason) return "invalid";
      saved = await saveMateResponse(participant, activity, "no", null, null, [], input.reason, null, true);
    } else if (matePickCount(item)) {
      saved = await saveMateResponse(participant, activity, "yes", null, null, [], null, input.selections, true);
    } else {
      const assigned = await listMateAssignments(round, activity, id);
      const ids = assigned.data[0]?.product_ids ?? [];
      const ordered = mateActivityProducts(item).filter((product) => ids.includes(product.id));
      const picked = ordered.map((product) => input.selections.find((entry) => entry.product_id === product.id));
      if (!ordered.length || picked.some((entry) => !entry)) return "invalid";
      const [first, ...rest] = picked as MateProductSelectionInput[];
      saved = await saveMateResponse(participant, activity, "yes", first.size, first.color, rest, null, null, true);
    }
    if (!saved) return "invalid";
    const after = (await listMateActivityResponses(round, activity, [id])).data?.[0];
    const summary = `메이트 ${round}기 ${activity}회차 '${link.name}' 응답 수정: ${describeMateResponse(item.product_name, before)} → ${describeMateResponse(item.product_name, after)}`;
    if (localMatePreview) {
      const preview = readMatePreview();
      preview.responseEdits = [...(preview.responseEdits ?? []), { round, activity_no: activity, actor_name: "관리자", summary, created_at: new Date().toISOString(), target_id: id }];
      writeMatePreview(preview);
    } else {
      await logAudit({ action: "update", resource: "mate_response", resourceLabel: "메이트 응답", target: link.name, targetId: id, summary });
    }
    return "saved";
  } catch (error) {
    if (error instanceof MateActivityClosedError) return "closed";
    throw error;
  }
}

/**
 * 이미 참여로 접수한 메이트에게 관리자가 제품 1개를 더 붙이고 옵션을 강제로 넣는다(커플템 등 세트).
 * 기존 응답(기본 제품·다른 추가 제품 옵션)은 그대로 두고, 송장에는 추가 품목으로 함께 나간다.
 */
export async function adminAddMateProduct(round: number, activity: number, id: string,
  input: { product_id: string; size: string; color: string | null }): Promise<"saved" | "invalid" | "closed" | "missing"> {
  const item = (await listMateActivities(round)).data?.find((entry) => entry.activity_no === activity);
  if (!item) return "missing";
  if (item.closed_at) return "closed";
  if (matePickCount(item)) return "invalid";
  const link = await mateLinkVersion(round, id);
  if (link === null) return "missing";
  const before = (await listMateActivityResponses(round, activity, [id])).data?.[0];
  if (before?.choice !== "yes") return "missing";
  const assigned = (await listMateAssignments(round, activity, id)).data[0]?.product_ids;
  if (!assigned) return "missing";
  const product = (item.additional_products ?? []).find((entry) => entry.id === input.product_id);
  if (!product || assigned.includes(product.id) || !input.size) return "invalid";

  const setAssigned = async (ids: string[]) => {
    if (localMatePreview) {
      const preview = readMatePreview();
      const mine = preview.assignments?.find((entry) => entry.round === round && entry.activity_no === activity && entry.application_id === id);
      if (mine) mine.product_ids = ids;
      writeMatePreview(preview);
      return true;
    }
    const { data, error } = await createAdminClient().from(ASSIGNMENTS).update({ product_ids: ids })
      .eq("round", round).eq("activity_no", activity).eq("application_id", id).select("activity_no").maybeSingle();
    return !error && Boolean(data);
  };
  if (!(await setAssigned([...assigned, product.id]))) return "invalid";

  const participant = { round, id, link_version: link.version } as Participant;
  const kept = (before.additional_selections ?? []).map(({ product_id, size, color }) => ({ product_id, size, color: color ?? null }));
  try {
    const saved = await saveMateResponse(participant, activity, "yes", before.size, before.color ?? null,
      [...kept, { product_id: product.id, size: input.size, color: input.color }], null, null, true);
    if (!saved) { await setAssigned(assigned); return "invalid"; }
  } catch (error) {
    await setAssigned(assigned);
    if (error instanceof MateActivityClosedError) return "closed";
    throw error;
  }
  const after = (await listMateActivityResponses(round, activity, [id])).data?.[0];
  const summary = `메이트 ${round}기 ${activity}회차 '${link.name}' 제품 추가: ${describeMateResponse(item.product_name, before)} → ${describeMateResponse(item.product_name, after)}`;
  if (localMatePreview) {
    const preview = readMatePreview();
    preview.responseEdits = [...(preview.responseEdits ?? []), { round, activity_no: activity, actor_name: "관리자", summary, created_at: new Date().toISOString(), target_id: id }];
    writeMatePreview(preview);
  } else {
    await logAudit({ action: "update", resource: "mate_response", resourceLabel: "메이트 응답", target: link.name, targetId: id, summary });
  }
  return "saved";
}

export async function submitMateActivityResult(participant: Participant, activity: number, instagramUrl: string) {
  if ((await listMateActivityResponses(participant.round, activity, [participant.id])).data?.[0]?.result_instagram_url) throw new MateAlreadySubmittedError();
  if (localMatePreview) {
    const preview = readMatePreview();
    const available = preview.activities.find((item) => item.round === participant.round && item.activity_no === activity && item.published);
    if (!available || !preview.applications.some((item) => activeParticipant(item, participant.id, participant.link_version))) return null;
    if (available.closed_at) throw new MateActivityClosedError();
    if (mateDeadlinePassed(available.result_deadline, seoulDate())) throw new MateDeadlinePassedError();
    const answer = preview.responses.find((item) => item.round === participant.round && item.activity_no === activity
      && item.application_id === participant.id && item.choice === "yes");
    if (!answer) return null;
    if (answer.result_instagram_url !== instagramUrl) {
      preview.ratings = preview.ratings?.filter((item) => item.round !== participant.round
        || item.activity_no !== activity || item.application_id !== participant.id);
    }
    answer.result_instagram_url = instagramUrl;
    answer.result_submitted_at = new Date().toISOString();
    writeMatePreview(preview);
    return answer.result_submitted_at;
  }
  const due = await createAdminClient().from(ACTIVITIES).select("result_deadline").eq("round", participant.round).eq("activity_no", activity).maybeSingle();
  if (mateDeadlinePassed(due.data?.result_deadline as string | null | undefined, seoulDate())) throw new MateDeadlinePassedError();
  const { data, error } = await createAdminClient().rpc("submit_mate_activity_result", {
    p_round: participant.round, p_activity_no: activity, p_application_id: participant.id,
    p_link_version: participant.link_version, p_instagram_url: instagramUrl,
  });
  if (error?.code === "55000" && error.message === "mate_activity_closed") throw new MateActivityClosedError();
  if (error) throw error;
  return typeof data === "string" ? data : null;
}
