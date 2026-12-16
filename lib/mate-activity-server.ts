import { createHash } from "node:crypto";
import { createAdminClient } from "./supabase-server";
import { seoulDate, type MateApplication } from "./mate";
import { mateActivityFor, mateActivityProducts, type MateActivity, type MateActivityProgress, type MateAssignment, type MatePortal,
  type MatePortalResponse, type MateProductSelection, type MateProductSelectionInput, type MateProfile, type MateResponse } from "./mate-activities";
import { localMatePreview } from "./mate-server";
import { readMatePreview, writeMatePreview } from "./mate-preview-store";
import { verifyMateParticipant } from "./mate-participant-token";

const ACTIVITIES = "mate_activities";
const RESPONSES = "mate_activity_responses";
const ASSIGNMENTS = "mate_activity_assignments";
const APPLICATIONS = "mate_applications";
const PROFILE_COLUMNS = "id,round,name,sns_id,phone,address,gender,height_cm,feed_styles,link_version";
type Participant = MateProfile & Pick<MateApplication, "id" | "round"> & { link_version: number };
type MateShipment = Pick<MateResponse, "choice" | "size" | "color" | "additional_selections"> & {
  product_name: string;
  recipient: Pick<MateApplication, "name" | "sns_id" | "phone" | "address">;
};

export class MateActivityClosedError extends Error {}

export async function listMateActivities(round: number, publishedOnly = false) {
  if (localMatePreview) {
    const data = readMatePreview().activities.filter((activity) => activity.round === round && (!publishedOnly || activity.published))
      .sort((a, b) => b.activity_no - a.activity_no);
    return { data: data.map(({ round, activity_no, product_name, product_info, product_url, published, product_image_version, size_options, color_options, additional_products, unit_cost, source_code, closed_at }) =>
      ({ round, activity_no, product_name, product_info, product_url, published, product_image_version, size_options, color_options, additional_products, unit_cost, source_code, closed_at })), error: null };
  }
  let query = createAdminClient().from(ACTIVITIES)
    .select("round,activity_no,product_name,product_info,product_url,product_image_version,size_options,color_options,additional_products,unit_cost,source_code,published,closed_at").eq("round", round).order("activity_no", { ascending: false });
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

export async function getMateActivityImage(round: number, activity: number, access: "admin" | "participant" | { publicVersion: string }) {
  const publicVersion = typeof access === "object" ? access.publicVersion : null;
  if (localMatePreview) {
    const preview = readMatePreview();
    if (publicVersion && !preview.rounds.some((cohort) => cohort.round === round && cohort.published)) return null;
    const item = preview.activities.find((entry) => entry.round === round && entry.activity_no === activity
      && (access === "admin" || entry.published) && (!publicVersion || entry.product_image_version === publicVersion));
    return item?.product_image_webp ?? null;
  }
  let query = createAdminClient().from(ACTIVITIES).select("product_image_webp,mate_rounds!inner(published)")
    .eq("round", round).eq("activity_no", activity);
  if (access !== "admin") query = query.eq("published", true);
  if (publicVersion) query = query.eq("mate_rounds.published", true).eq("product_image_version", publicVersion);
  const { data, error } = await query.maybeSingle();
  if (error) throw error;
  return data?.product_image_webp ?? null;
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
    .select("round,activity_no,application_id,choice,size,color,result_instagram_url,result_submitted_at,additional_selections,updated_at")
    .eq("round", round).eq("activity_no", activity).in("application_id", ids);
  return { data: data as MateResponse[] | null, error };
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
      return own ? [{ choice: response.choice, size: response.size, color: response.color,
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
    : await createAdminClient().from(RESPONSES).select("activity_no,choice,size,color,result_instagram_url,result_submitted_at,additional_selections,updated_at").eq("round", round).eq("application_id", id);
  const activities = await listMateActivities(round);
  if (activities.error || answers.error) throw activities.error || answers.error;
  const byNumber = new Map<number, MatePortalResponse>((answers.data ?? []).map((item) => [item.activity_no, {
    choice: item.choice, size: item.size, color: item.color ?? null,
    result_instagram_url: item.result_instagram_url ?? null, result_submitted_at: item.result_submitted_at ?? null,
    additional_selections: item.additional_selections ?? [], updated_at: item.updated_at,
  }]));
  const assignments = await listMateAssignments(round, undefined, id);
  if (assignments.error) throw assignments.error;
  const assigned = new Map(assignments.data.map((item) => [item.activity_no, item.product_ids]));
  // 제품을 지정받은 회차만 본인에게 보인다.
  const available = (activities.data ?? []).flatMap((activity) => mateActivityFor(activity, assigned.get(activity.activity_no)) ?? []);
  const stamp = createHash("sha256").update("workup-mate-number:" + id).digest("hex").slice(0, 12);
  const number = (Number.parseInt(stamp, 16) % 10_000_000_000).toString().padStart(10, "0");
  return {
    round,
    mate_no: number.slice(0, 5) + "-" + number.slice(5),
    profile: profileFrom(participant),
    history: available.flatMap(({ activity_no, product_name }) => {
      const response = byNumber.get(activity_no);
      return response ? [{ activity_no, product_name, response }] : [];
    }),
    activities: available.filter((activity) => activity.published).map(({ activity_no, product_name, product_info, product_url, product_image_version, size_options, color_options, additional_products, closed_at }) => ({
      activity_no, product_name, product_info, product_url, product_image_version, size_options, color_options, closed_at,
      additional_products: additional_products?.map(({ id, name, size_options, color_options, product_url }) =>
        ({ id, name, size_options, color_options, product_url })),
      response: byNumber.get(activity_no) ?? null,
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

export async function saveMateResponse(participant: Participant, activity: number, choice: MateResponse["choice"],
  size: string | null, color: string | null, additional: MateProductSelectionInput[]): Promise<MatePortalResponse | null> {
  if (localMatePreview) {
    const preview = readMatePreview();
    if (!preview.applications.some((item) => activeParticipant(item, participant.id, participant.link_version))) return null;
    const found = preview.activities.find((item) => item.round === participant.round && item.activity_no === activity && item.published);
    const available = found && mateActivityFor(found, preview.assignments?.find((item) => item.round === participant.round
      && item.activity_no === activity && item.application_id === participant.id)?.product_ids);
    if (!available) return null;
    if (available.closed_at) throw new MateActivityClosedError();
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
      choice, size, color, additional_selections: normalized, updated_at: new Date().toISOString() };
    const index = preview.responses.findIndex((item) => item.round === response.round && item.activity_no === activity && item.application_id === participant.id);
    if (index < 0) preview.responses.push(response);
    else preview.responses[index] = { ...preview.responses[index], ...response };
    writeMatePreview(preview);
    return { choice, size, color, additional_selections: normalized, updated_at: response.updated_at };
  }
  const db = createAdminClient();
  const { data, error } = await db.rpc("save_mate_activity_response", {
    p_round: participant.round, p_activity_no: activity, p_application_id: participant.id, p_choice: choice,
    p_size: size, p_color: color, p_link_version: participant.link_version, p_additional_selections: additional,
  });
  if (error?.code === "55000" && error.message === "mate_activity_closed") throw new MateActivityClosedError();
  if (error) throw error;
  if (!Array.isArray(data)) return null;

  const { data: saved } = await db.from(RESPONSES).select("choice,size,color,additional_selections,updated_at")
    .eq("round", participant.round).eq("activity_no", activity).eq("application_id", participant.id).maybeSingle();
  return saved as MatePortalResponse | null
    ?? { choice, size, color, additional_selections: data as MateProductSelection[], updated_at: null };
}
export async function submitMateActivityResult(participant: Participant, activity: number, instagramUrl: string) {
  if (localMatePreview) {
    const preview = readMatePreview();
    const available = preview.activities.find((item) => item.round === participant.round && item.activity_no === activity && item.published);
    if (!available || !preview.applications.some((item) => activeParticipant(item, participant.id, participant.link_version))) return null;
    if (available.closed_at) throw new MateActivityClosedError();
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
  const { data, error } = await createAdminClient().rpc("submit_mate_activity_result", {
    p_round: participant.round, p_activity_no: activity, p_application_id: participant.id,
    p_link_version: participant.link_version, p_instagram_url: instagramUrl,
  });
  if (error?.code === "55000" && error.message === "mate_activity_closed") throw new MateActivityClosedError();
  if (error) throw error;
  return typeof data === "string" ? data : null;
}
