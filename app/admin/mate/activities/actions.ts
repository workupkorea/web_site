"use server";
import sharp from "sharp";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isAdmin } from "@/lib/admin-auth";
import { MATE_STYLES, parseRound, readMateField, type MateActionState } from "@/lib/mate";
import { listMateApplications } from "@/lib/mate-server";
import { listMateActivities } from "@/lib/mate-activity-server";
import { mateInstagramResultUrl, mateSizeLabels, validMateProductUrl, type MateAdminActivityProduct, type MateInventoryProduct } from "@/lib/mate-activities";
import { createAdminClient } from "@/lib/supabase-server";
import { addMateActivityImage, removeMateActivityImage, setMateActivityClosed, storeMateActivity, setMateAssignments, onlyLinkIssued, extendMateAssignments, adminSetMateResponse, setMateInvoiceState, adminAddMateProduct, adminSetMateResult, excludeMateFromActivity } from "@/lib/mate-activity-server";
import { saveMateComment, saveMateRating } from "@/lib/mate-rating-server";
import { MATE_COMMENT_MAX, validMateRating } from "@/lib/mate-ratings";
import { deleteMateActivity } from "@/lib/mate-activity-server";

export async function deleteMateActivityByAdmin(round: number, activity: number): Promise<MateActionState> {
  if (!(await isAdmin())) return { error: "관리자 로그인이 필요합니다." };
  if (!parseRound(String(round)) || !parseRound(String(activity))) return { error: "삭제할 회차를 확인해 주세요." };
  if (!(await deleteMateActivity(round, activity))) return { error: "회차를 삭제하지 못했습니다. 새로고침 후 다시 시도해 주세요." };
  revalidatePath("/admin/mate", "layout");
  revalidatePath(`/mate/${round}`, "layout");
  return { success: "회차를 삭제했습니다." };
}

export async function searchMateInventory(value: string): Promise<{ items: MateInventoryProduct[]; error?: string }> {
  if (!(await isAdmin())) return { items: [], error: "관리자 로그인이 필요합니다." };
  const query = typeof value === "string" ? value.slice(0, 60).replace(/[^\p{L}\p{N}\s-]/gu, "").trim() : "";
  if (query.length < 2) return { items: [], error: "검색어를 2자 이상 입력해 주세요." };
  const { data, error } = await createAdminClient().from("arrival_products")
    .select("id,product_name,product_code,brand,cost_price,size,color,detail_url")
    .or(`product_name.ilike.%${query}%,product_code.ilike.%${query}%`)
    .order("arrival_date", { ascending: false }).limit(16);
  if (error) return { items: [], error: "입출고 리스트를 불러오지 못했습니다." };
  return { items: (data ?? []).map((item) => ({ ...item, cost_price: item.cost_price > 0 ? item.cost_price : null })) };
}
import { MATE_IMPORT_LIMIT } from "@/lib/mate-import";

function parseOptions(value: string, sizes = false) {
  const options = sizes ? mateSizeLabels(value) : [...new Set(value.split(/[\n,]+/).map((entry) => entry.trim()).filter(Boolean))];
  return options.length <= 30 && options.every((entry) => entry.length <= 60) ? options : null;
}

function parseCost(value: string) {
  if (!value) return null;
  return /^\d{1,9}$/.test(value) && Number(value) <= 100_000_000 ? Number(value) : undefined;
}

function parseAdditionalProducts(value: string): MateAdminActivityProduct[] | null {
  let drafts: unknown;
  try { drafts = JSON.parse(value || "[]"); } catch { return null; }
  if (!Array.isArray(drafts) || drafts.length > 19) return null;
  const products: MateAdminActivityProduct[] = [];
  const ids = new Set<string>();
  for (const draft of drafts) {
    if (!draft || typeof draft !== "object") return null;
    const read = (key: string) => typeof draft[key] === "string" ? draft[key].trim() as string : "";
    const id = read("id");
    const name = read("name");
    const source = read("code");
    const url = read("url");
    const cost = parseCost(read("cost"));
    const sizes = parseOptions(read("sizes"), true);
    const colors = parseOptions(read("colors"));
    if (!/^[0-9a-f-]{36}$/.test(id) || ids.has(id) || !name || name.length > 120 || source.length > 100
      || (url && !validMateProductUrl(url)) || cost === undefined || !sizes || !colors) return null;
    ids.add(id);
    products.push({ id, name, source_code: source || null, unit_cost: cost, size_options: sizes, color_options: colors, product_url: url || null });
  }
  return products;
}

async function saveActivity(form: FormData, inline: boolean): Promise<MateActionState> {
  if (!(await isAdmin())) return { error: "관리자 로그인이 필요합니다." };
  const round = parseRound(form.get("round"));
  let activity = parseRound(form.get("activity_no"));
  const displayNumber = activity;
  const name = readMateField(form, "product_name");
  const info = readMateField(form, "product_info");
  const url = readMateField(form, "product_url");
  if (!round || !activity || !name || name.length > 120 || info.length > 2000) {
    return { error: "회차 번호와 제품 정보를 확인해 주세요." };
  }
  if (url && !validMateProductUrl(url)) return { error: "제품 링크는 http 또는 https 주소로 입력해 주세요." };

  const sizes = parseOptions(readMateField(form, "size_options"), true);
  const colors = parseOptions(readMateField(form, "color_options"));
  if (!sizes || !colors) return { error: "사이즈와 컬러는 각각 최대 30개, 항목당 60자까지 입력할 수 있습니다." };
  const source = readMateField(form, "source_code");
  const cost = parseCost(readMateField(form, "unit_cost"));
  const additional = parseAdditionalProducts(readMateField(form, "additional_products"));
  const pickRaw = Number.parseInt(readMateField(form, "product_pick_count"), 10);
  const pickCount = Number.isInteger(pickRaw) && additional && pickRaw > 0 && pickRaw <= additional.length ? pickRaw : 0;
  if (source.length > 100 || cost === undefined || !additional) return { error: "제품의 옵션과 원가를 확인해 주세요." };
  const create = form.get("mode") === "create";
  const styles = form.getAll("target_feed_styles");
  const targetIds: string[] = [];
  if (create) {
    if (!styles.length || styles.some((style) => typeof style !== "string" || !Object.hasOwn(MATE_STYLES, style))) {
      return { error: "대상 피드 스타일을 하나 이상 선택해 주세요." };
    }
    for (let offset = 0; ; offset += 500) {
      const roster = await listMateApplications(round, "selected", offset, 500);
      if (roster.error || !roster.data) return { error: "선정 메이트를 불러오지 못했습니다. 다시 시도해 주세요." };
      targetIds.push(...roster.data.filter((person) => person.feed_styles.some((style) => styles.includes(style))).map((person) => person.id));
      if (roster.data.length < 500) break;
    }
  }
  const published = form.get("published") === "yes";
  const deadlineText = readMateField(form, "response_deadline");
  const resultDeadlineText = readMateField(form, "result_deadline");
  if ((deadlineText && !/^\d{4}-\d{2}-\d{2}$/.test(deadlineText)) || (resultDeadlineText && !/^\d{4}-\d{2}-\d{2}$/.test(resultDeadlineText))) return { error: "마감 기한을 확인해 주세요." };
  if (deadlineText && resultDeadlineText && resultDeadlineText < deadlineText) return { error: "결과마감일은 접수마감일보다 빠를 수 없습니다." };
  let result: Awaited<ReturnType<typeof storeMateActivity>> = "failed";
  for (let attempt = 0; attempt < 3; attempt++) {
    if (create) {
      const existing = await listMateActivities(round);
      if (existing.error) return { error: "회차 목록을 불러오지 못했습니다. 다시 시도해 주세요." };
      const used = new Set((existing.data ?? []).map((item) => item.activity_no));
      activity = Array.from({ length: 999 }, (_, index) => index + 1).find((key) => !used.has(key)) ?? null;
      if (!activity) return { error: "등록 가능한 회차 그룹 수를 초과했습니다." };
    }
    result = await storeMateActivity({
    round, activity_no: activity, product_name: name, product_info: info, product_url: url || null,
    ...(create ? { display_no: displayNumber, target_feed_styles: styles as (keyof typeof MATE_STYLES)[] } : {}),
    size_options: sizes, color_options: colors, source_code: source || null, unit_cost: cost,
    additional_products: additional, published, response_deadline: deadlineText || null, result_deadline: resultDeadlineText || null,
    product_pick_count: pickCount || null,
  }, create, undefined, {
    link: form.get("product_link_edit") !== "yes",
    info: form.get("product_info_edit") !== "yes",
  });
    if (!create || result !== "duplicate") break;
  }
  if (!activity) return { error: "회차를 확인해 주세요." };
  if (result === "duplicate") return { error: "다른 등록 작업과 겹쳤습니다. 다시 등록해 주세요." };
  if (result !== "saved") return { error: "활동 회차를 저장하지 못했습니다." };
  if (create && targetIds.length) {
    const assigned = await setMateAssignments(round, activity, [...new Set(targetIds)], ["main", ...additional.map((product) => product.id)]);
    if (!assigned) {
      revalidatePath("/admin/mate");
      return { error: "회차는 등록했지만 대상 인원 자동 등록에 실패했습니다. 등록된 회차에서 인원을 추가해 주세요." };
    }
  }
  if (!create) await extendMateAssignments(round, activity);
  revalidatePath("/admin/mate");
  revalidatePath("/admin/mate/activities");
  revalidatePath("/admin/mate/results");
  revalidatePath(`/mate/${round}`);
  const path = `/admin/mate/activities/${round}/${activity}`;
  revalidatePath(path);
  if (create) redirect(inline ? `/admin/mate?round=${round}&stage=operations&activity=${activity}` : path);
  return { success: published ? "저장했습니다. 제품을 지정한 메이트에게 이 회차가 보입니다." : "비공개 상태로 저장했습니다." };
}
export async function saveMateActivity(_: MateActionState, form: FormData): Promise<MateActionState> {
  return saveActivity(form, false);
}

export async function saveInlineMateActivity(_: MateActionState, form: FormData): Promise<MateActionState> {
  return saveActivity(form, true);
}

export async function assignMateProducts(round: number, activity: number, ids: string[], productIds: string[]): Promise<MateActionState> {
  if (!(await isAdmin())) return { error: "관리자 로그인이 필요합니다." };
  if (!parseRound(String(round)) || !parseRound(String(activity))
    || !Array.isArray(ids) || !ids.length || ids.length > MATE_IMPORT_LIMIT
    || ids.some((id) => typeof id !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id))
    || !Array.isArray(productIds) || productIds.length > 20
    || productIds.some((id) => typeof id !== "string" || !/^(main|[0-9a-f-]{36})$/.test(id))) {
    return { error: "메이트와 제품을 다시 선택해 주세요." };
  }
  // 추가할 때는 개인 링크를 발급한 메이트만 받는다(제외는 그대로 허용).
  const target = productIds.length ? await onlyLinkIssued(round, [...new Set(ids)]) : [...new Set(ids)];
  if (!target.length) return { error: "개인 링크를 발급한 메이트만 회차에 추가할 수 있습니다." };
  const result = await setMateAssignments(round, activity, target, [...new Set(productIds)]);
  if (!result) return { error: "제품을 지정하지 못했습니다. 회차가 종료되었거나 제품이 바뀌었을 수 있습니다." };
  revalidatePath("/admin/mate");
  revalidatePath("/admin/mate/overview");
  revalidatePath(`/admin/mate/activities/${round}/${activity}`);
  const action = productIds.length ? "이 회차에 추가" : "회차에서 제외";
  const skipped = result.skipped ? ` 결과물을 제출한 ${result.skipped}명은 그대로 두었습니다.` : "";
  return { success: `${result.changed}명을 ${action}했습니다.${skipped}` };
}

export async function removeMateFromActivity(round: number, activity: number, id: string, reason: string): Promise<MateActionState> {
  if (!(await isAdmin())) return { error: "관리자 로그인이 필요합니다." };
  const text = typeof reason === "string" ? reason.trim() : "";
  if (!parseRound(String(round)) || !parseRound(String(activity))
    || typeof id !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id)) return { error: "메이트를 다시 선택해 주세요." };
  if (!text || text.length > 200) return { error: "제외 사유를 200자 이내로 입력해 주세요." };
  const result = await excludeMateFromActivity(round, activity, id, text);
  if (result === "submitted") return { error: "결과물을 제출한 메이트는 제외할 수 없습니다." };
  if (result !== "removed") return { error: "제외하지 못했습니다. 회차가 종료되었을 수 있습니다." };
  revalidatePath("/admin/mate");
  revalidatePath("/admin/mate/overview");
  revalidatePath(`/admin/mate/activities/${round}/${activity}`);
  return { success: "회차에서 제외했습니다." };
}

export async function changeMateActivityClosure(_: MateActionState, form: FormData): Promise<MateActionState> {
  if (!(await isAdmin())) return { error: "관리자 로그인이 필요합니다." };
  const round = parseRound(form.get("round"));
  const activity = parseRound(form.get("activity_no"));
  const mode = form.get("mode");
  if (!round || !activity || (mode !== "close" && mode !== "open")) return { error: "활동 회차를 확인해 주세요." };
  if (!(await setMateActivityClosed(round, activity, mode === "close"))) return { error: "회차 상태를 저장하지 못했습니다." };
  revalidatePath("/admin/mate");
  revalidatePath("/admin/mate/overview");
  revalidatePath(`/admin/mate/activities/${round}/${activity}`);
  return { success: mode === "close" ? "회차를 종료했습니다." : "접수 마감을 해제했습니다." };
}

function validResultTarget(round: number, activity: number, applicationId: string) {
  return Boolean(parseRound(String(round)) && parseRound(String(activity))) && typeof applicationId === "string"
    && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(applicationId);
}

function revalidateMateResults() {
  revalidatePath("/admin/mate");
  revalidatePath("/admin/mate/results");
  revalidatePath("/admin/mate/activities/[round]/[activity]", "page");
}

export async function commentMateResult(round: number, activity: number, applicationId: string, comment: string): Promise<MateActionState> {
  if (!(await isAdmin())) return { error: "관리자 로그인이 필요합니다." };
  if (!validResultTarget(round, activity, applicationId) || typeof comment !== "string") return { error: "코멘트 정보를 확인해 주세요." };
  const text = comment.replace(/\r\n/g, "\n").trim();
  if (text.length > MATE_COMMENT_MAX) return { error: `코멘트는 ${MATE_COMMENT_MAX}자까지 입력할 수 있습니다.` };
  if (!(await saveMateComment(round, activity, applicationId, text))) return { error: "코멘트를 저장하지 못했습니다." };
  revalidateMateResults();
  return { success: "코멘트를 저장했습니다." };
}

export async function rateMateResult(round: number, activity: number, applicationId: string, score: number | null): Promise<MateActionState> {
  if (!(await isAdmin())) return { error: "관리자 로그인이 필요합니다." };
  if (!validResultTarget(round, activity, applicationId) || !validMateRating(score)) {
    return { error: "평가결과 정보를 확인해 주세요." };
  }
  if (!(await saveMateRating(round, activity, applicationId, score))) return { error: "평가결과를 저장하지 못했습니다." };
  revalidateMateResults();
  return { success: "평가결과를 저장했습니다." };
}

/** 제품 사진 한 장을 올린다(여러 장은 화면에서 한 장씩 호출). */
export async function uploadMateActivityImage(round: number, activity: number, encoded: string, productId: string | null = null): Promise<MateActionState & { version?: string }> {
  if (!(await isAdmin())) return { error: "관리자 로그인이 필요합니다." };
  if (!parseRound(String(round)) || !parseRound(String(activity))) return { error: "회차를 다시 선택해 주세요." };
  if (typeof encoded !== "string" || encoded.length > 880_000 || !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) return { error: "이미지 크기나 형식을 확인해 주세요." };
  try {
    const source = Buffer.from(encoded, "base64");
    if (source.toString("ascii", 0, 4) !== "RIFF" || source.toString("ascii", 8, 12) !== "WEBP") return { error: "이미지 형식을 확인해 주세요." };
    const output = await sharp(source, { limitInputPixels: 1280 * 1280 }).webp({ quality: 80 }).toBuffer();
    const webp = output.toString("base64");
    if (webp.length > 880_000) return { error: "이미지가 너무 큽니다. 더 작은 사진을 선택해 주세요." };
    if (productId !== null && !/^(main|[0-9a-f-]{36})$/.test(productId)) return { error: "제품을 다시 선택해 주세요." };
    const result = await addMateActivityImage(round, activity, webp, productId);
    if (result === "full") return { error: "사진은 회차당 최대 8장까지 올릴 수 있습니다." };
    if (result === "missing") return { error: "회차를 찾지 못했습니다." };
    revalidatePath("/admin/mate");
    revalidatePath(`/mate/${round}`);
    return { success: "등록했습니다.", version: result };
  } catch {
    return { error: "이미지를 열 수 없습니다. 다른 사진을 선택해 주세요." };
  }
}

export async function deleteMateActivityImage(round: number, activity: number, version: string): Promise<MateActionState> {
  if (!(await isAdmin())) return { error: "관리자 로그인이 필요합니다." };
  if (!parseRound(String(round)) || !parseRound(String(activity)) || typeof version !== "string" || !/^[0-9a-f-]{36}$/i.test(version)) return { error: "사진을 다시 선택해 주세요." };
  if (!(await removeMateActivityImage(round, activity, version))) return { error: "사진을 삭제하지 못했습니다." };
  revalidatePath("/admin/mate");
  revalidatePath(`/mate/${round}`);
  return { success: "삭제했습니다." };
}

export async function updateMateResultByAdmin(round: number, activity: number, id: string, rawUrl: string): Promise<MateActionState> {
  if (!(await isAdmin())) return { error: "관리자 로그인이 필요합니다." };
  if (!Number.isInteger(round) || !Number.isInteger(activity) || !/^[0-9a-f-]{36}$/.test(id)) return { error: "입력 내용을 확인해 주세요." };
  const text = rawUrl.trim();
  const url = text ? mateInstagramResultUrl(text) : null;
  if (text && !url) return { error: "인스타그램 게시물 또는 릴스 링크를 확인해 주세요." };
  const result = await adminSetMateResult(round, activity, id, url);
  if (result === "closed") return { error: "종료된 회차의 결과물은 고칠 수 없습니다." };
  if (result !== "saved") return { error: "참여 응답이 있는 메이트만 고칠 수 있습니다." };
  revalidatePath("/admin/mate");
  revalidatePath("/admin/mate/activities");
  revalidatePath("/admin/mate/results");
  revalidatePath(`/mate/${round}`);
  return { success: "결과물을 수정했습니다." };
}

export async function setMateInvoicePrinted(round: number, activity: number, ids: string[], printed: boolean): Promise<MateActionState> {
  if (!(await isAdmin())) return { error: "관리자 로그인이 필요합니다." };
  if (!Number.isInteger(round) || !Number.isInteger(activity) || !ids.length || ids.length > 1000 || !ids.every((id) => /^[0-9a-f-]{36}$/.test(id))) {
    return { error: "대상을 확인해 주세요." };
  }
  const saved = await setMateInvoiceState(round, activity, ids, printed);
  if (!saved) return { error: "송장 출력 상태를 저장하지 못했습니다." };
  revalidatePath("/admin/mate");
  revalidatePath("/admin/mate/activities");
  if (!printed) return { success: "송장 출력 상태를 취소했습니다." };
  const first = ids.length - saved.again;
  return { success: !saved.again ? "송장 다운 완료" : !first ? "송장 재출력" : `송장 다운 완료 ${first}명 · 재출력 ${saved.again}명` };
}

export async function updateMateResponseByAdmin(round: number, activity: number, id: string,
  input: { choice: "yes" | "no"; reason?: string; selections?: { product_id: string; size: string; color: string | null }[] }): Promise<MateActionState> {
  if (!(await isAdmin())) return { error: "관리자 로그인이 필요합니다." };
  if (!Number.isInteger(round) || !Number.isInteger(activity) || !/^[0-9a-f-]{36}$/.test(id) || (input.choice !== "yes" && input.choice !== "no")) {
    return { error: "입력 내용을 확인해 주세요." };
  }
  const reason = input.choice === "no" ? (input.reason ?? "").trim() : null;
  if (input.choice === "no" && (!reason || reason.length > 300)) return { error: "불참 사유를 입력해 주세요. (300자 이내)" };
  const selections = (input.selections ?? []).map(({ product_id, size, color }) => ({
    product_id: String(product_id), size: String(size ?? "").trim().slice(0, 60), color: color ? String(color).trim().slice(0, 60) : null,
  }));
  const result = await adminSetMateResponse(round, activity, id, { choice: input.choice, reason, selections });
  if (result === "closed") return { error: "종료된 회차의 응답은 고칠 수 없습니다." };
  if (result !== "saved") return { error: "응답을 저장하지 못했습니다. 제품과 옵션을 확인해 주세요." };
  revalidatePath("/admin/mate");
  revalidatePath("/admin/mate/activities");
  revalidatePath(`/mate/${round}`);
  return { success: "응답을 수정했습니다." };
}

/** 이미 접수한 메이트에게 제품 1개를 더 붙이고 옵션을 관리자가 넣는다(송장에 추가 품목으로 나간다). */
export async function addMateProductByAdmin(round: number, activity: number, id: string,
  input: { product_id: string; size: string; color: string | null }): Promise<MateActionState> {
  if (!(await isAdmin())) return { error: "관리자 로그인이 필요합니다." };
  if (!Number.isInteger(round) || !Number.isInteger(activity) || !/^[0-9a-f-]{36}$/.test(id) || !/^[0-9a-f-]{36}$/.test(String(input.product_id))) {
    return { error: "입력 내용을 확인해 주세요." };
  }
  const size = String(input.size ?? "").trim().slice(0, 60);
  const color = input.color ? String(input.color).trim().slice(0, 60) : null;
  if (!size) return { error: "사이즈를 입력해 주세요." };
  const result = await adminAddMateProduct(round, activity, id, { product_id: input.product_id, size, color });
  if (result === "closed") return { error: "종료된 회차는 고칠 수 없습니다." };
  if (result !== "saved") return { error: "제품을 추가하지 못했습니다. 제품과 옵션을 확인해 주세요." };
  revalidatePath("/admin/mate");
  revalidatePath("/admin/mate/activities");
  revalidatePath(`/mate/${round}`);
  return { success: "제품을 추가했습니다." };
}
