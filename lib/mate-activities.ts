import { MATE_STYLES, type MateApplication } from "./mate";

export type MateActivityProduct = {
  id: string;
  name: string;
  size_options: string[];
  color_options: string[];
  product_url: string | null;
};

export type MateAdminActivityProduct = MateActivityProduct & {
  source_code: string | null;
  unit_cost: number | null;
};

export type MateProductSelection = {
  product_id: string;
  product_name: string;
  size: string;
  color: string | null;
};

export type MateProductSelectionInput = Omit<MateProductSelection, "product_name">;

export type MateInventoryProduct = {
  id: number;
  product_name: string;
  product_code: string;
  brand: string;
  cost_price: number | null;
  size: string;
  color: string;
  detail_url: string | null;
};
export type MateActivity = {
  round: number;
  /** Internal group key. URLs, assignments and responses use this value. */
  activity_no: number;
  display_no?: number | null;
  target_feed_styles?: (keyof typeof MATE_STYLES)[] | null;
  product_name: string;
  product_info: string;
  product_url: string | null;
  product_image_version?: string | null;
  /** 두 번째 사진부터의 버전. 첫 사진은 product_image_version */
  product_image_versions?: string[];
  /** 사진 버전 → 제품 id. 없으면 회차 공통 사진 */
  product_image_owners?: Record<string, string>;
  size_options?: string[];
  color_options?: string[];
  additional_products?: MateAdminActivityProduct[];
  source_code?: string | null;
  unit_cost?: number | null;
  published: boolean;
  closed_at?: string | null;
  /** 응답 접수 마감일(서울 기준 해당 일자 끝까지). 없으면 기한 없음 */
  response_deadline?: string | null;
  /** 결과물(인스타그램 링크) 제출 마감일 */
  result_deadline?: string | null;
  /** 제품이 여러 개일 때 메이트가 고르는 개수. 없으면 지정한 제품을 모두 받는다 */
  product_pick_count?: number | null;
};

export type MateActivityProgress = {
  activity_no: number;
  eligible: number;
  joined: number;
  declined: number;
  submitted: number;
  /** 참여자에게 나간 제품 원가 합계. 원가가 빠진 제품이 있으면 null */
  products_cost: number | null;
};

export const MATE_MAIN_PRODUCT = "main";

export function mateActivityNumber(activity: Pick<MateActivity, "activity_no" | "display_no">) {
  return activity.display_no ?? activity.activity_no;
}

export function mateActivityLabel(activity: Pick<MateActivity, "activity_no" | "display_no" | "target_feed_styles">) {
  const styles = activity.target_feed_styles?.map((style) => MATE_STYLES[style]).filter(Boolean);
  return `${mateActivityNumber(activity)}회차${styles?.length ? ` · ${styles.join(" / ")}` : ""}`;
}
/** 컬러를 고르지 않고 랜덤으로 보내는 제품. 컬러 옵션이 이 값 하나뿐이면 메이트는 컬러를 고르지 않는다. */
export const MATE_RANDOM_COLOR = "랜덤 발송";
export const mateRandomColor = (options: readonly string[]) => options.length === 1 && options[0] === MATE_RANDOM_COLOR;

export type MateAssignment = { activity_no: number; application_id: string; product_ids: string[] };

export function mateActivityProducts(activity: MateActivity): MateAdminActivityProduct[] {
  return [
    { id: MATE_MAIN_PRODUCT, name: activity.product_name, size_options: activity.size_options ?? [], color_options: activity.color_options ?? [],
      product_url: activity.product_url, source_code: activity.source_code ?? null, unit_cost: activity.unit_cost ?? null },
    ...(activity.additional_products ?? []),
  ];
}

/** 한 사람에게 지정된 제품만 담은 회차. 첫 제품이 기본 제품 자리에 오며, 지정이 없으면 null */
/** 메이트가 고르는 개수. 제품이 둘 이상이고 개수가 전체보다 적을 때만 선택 방식이다. */
export function matePickCount(activity: MateActivity) {
  const count = Number(activity.product_pick_count ?? 0);
  return Number.isInteger(count) && count > 0 && count < mateActivityProducts(activity).length ? count : 0;
}

export function mateActivityFor(activity: MateActivity, productIds: string[] | undefined): MateActivity | null {
  const [first, ...rest] = mateActivityProducts(activity).filter((product) => productIds?.includes(product.id));
  if (!first) return null;
  return {
    ...activity, product_name: first.name, size_options: first.size_options, color_options: first.color_options,
    source_code: first.source_code, unit_cost: first.unit_cost, additional_products: rest,
    // 공통 사진과, 지정받은 제품의 사진만 남긴다.
    product_image_versions: (activity.product_image_versions ?? []).filter((version) => {
      const owner = activity.product_image_owners?.[version];
      return !owner || owner === first.id || rest.some((product) => product.id === owner);
    }),
  };
}

export const MATE_SHIPPING_COST = 2600;

export function mateActivityCosts({ joined, products_cost }: MateActivityProgress) {
  const shipping = joined * MATE_SHIPPING_COST;
  const products = joined === 0 ? 0 : products_cost;
  return { products, shipping, total: products === null ? null : products + shipping };
}

export function hasMateActivityStarted(activity: MateActivity, progress?: MateActivityProgress) {
  return activity.published || Boolean(activity.closed_at || (progress && (progress.joined || progress.declined || progress.submitted)));
}

/** 마감일(YYYY-MM-DD)이 오늘(서울) 이전이면 응답 접수가 끝난 것 */
export function mateDeadlinePassed(deadline: string | null | undefined, today: string) {
  return Boolean(deadline) && today > (deadline as string);
}

export function mateDeadlineLabel(deadline: string) {
  const [, month, day] = deadline.split("-");
  return `${Number(month)}/${Number(day)}`;
}

export function mateActivityStatus(activity: MateActivity) {
  return activity.closed_at ? "종료" : activity.published ? "공개 중" : "비공개";
}

export function summarizeMateActivities(rows: { activity: MateActivity; progress: MateActivityProgress }[]) {
  const counts = { eligible: 0, joined: 0, declined: 0, submitted: 0 };
  const costs: ReturnType<typeof mateActivityCosts> = { products: 0, shipping: 0, total: 0 };
  for (const { progress } of rows) {
    counts.eligible += progress.eligible;
    counts.joined += progress.joined;
    counts.declined += progress.declined;
    counts.submitted += progress.submitted;

    const row = mateActivityCosts(progress);
    costs.products = costs.products === null || row.products === null ? null : costs.products + row.products;
    costs.shipping += row.shipping;
  }
  costs.total = costs.products === null ? null : costs.products + costs.shipping;
  return { counts, costs };
}

export function formatMateWon(value: number | null) {
  return value === null ? "미확정" : value.toLocaleString("ko-KR") + "원";
}

export type MateResponse = {
  round: number;
  activity_no: number;
  application_id: string;
  choice: "yes" | "no";
  size: string | null;
  color?: string | null;
  result_instagram_url?: string | null;
  result_submitted_at?: string | null;
  /** 처음 응답한 시각(송장 접수순 기준) */
  first_responded_at?: string | null;
  invoice_printed_at?: string | null;
  invoice_reprinted_at?: string | null;
  additional_selections?: MateProductSelection[];
  /** 불참을 선택한 메이트가 남긴 사유 */
  decline_reason?: string | null;
  updated_at: string;
};

export function mateResponseProducts(productName: string, response?: Pick<MateResponse, "choice" | "size" | "color" | "additional_selections">) {
  if (response?.choice !== "yes") return [];
  return [
    { name: productName, size: response.size ? formatMateSize(response.size) : "", color: response.color ?? "" },
    ...(response.additional_selections ?? []).map(({ product_name, size, color }) => ({
      name: product_name, size: formatMateSize(size), color: color ?? "",
    })),
  ];
}

export type MateProfile = Pick<MateApplication, "name" | "sns_id" | "phone" | "address" | "gender" | "height_cm" | "feed_styles">;

export type MatePortalResponse = Pick<MateResponse, "choice" | "size" | "color" | "result_instagram_url" | "result_submitted_at" | "additional_selections" | "decline_reason">
  & { updated_at?: string | null };

export type MatePortalHistory = Pick<MateActivity, "activity_no" | "display_no" | "target_feed_styles" | "product_name"> & { response: MatePortalResponse };

export type MatePortal = {
  round: number;
  mate_no: string;
  profile: MateProfile;
  history: MatePortalHistory[];
  activities: (Omit<MateActivity, "round" | "published" | "additional_products" | "source_code" | "unit_cost"> & { additional_products?: MateActivityProduct[]; response: MatePortalResponse | null;
    /** 메이트가 제품 중에서 고르는 회차: 고를 개수, 전체 제품, 이미 고른 제품 */
    pick?: { count: number; products: MateActivityProduct[]; picked: string[] } })[];
};

export function validMateProductUrl(value: string) {
  try {
    const url = new URL(value);
    return value.length <= 500 && (url.protocol === "https:" || url.protocol === "http:") && !url.username && !url.password;
  } catch {
    return false;
  }
}
export const MATE_IMAGE_MAX = 8;
/** 제품 사진 버전 목록(첫 사진 + 추가 사진 순서) */
export function mateActivityImageVersions(activity: { product_image_version?: string | null; product_image_versions?: string[] }) {
  return [activity.product_image_version, ...(activity.product_image_versions ?? [])].filter((version): version is string => Boolean(version));
}
/** 한 제품(productId) 또는 공통(null)에 속한 사진 버전. 첫 사진(기존 등록분)은 공통이다. */
export function mateActivityImagesOf(activity: { product_image_version?: string | null; product_image_versions?: string[]; product_image_owners?: Record<string, string> }, productId: string | null) {
  return mateActivityImageVersions(activity).filter((version) => (activity.product_image_owners?.[version] ?? null) === productId);
}
export function mateActivityImageHref(round: number, activity: number, version: string, view?: "recruitment") {
  const query = new URLSearchParams({ round: String(round), activity: String(activity), v: version });
  if (view) query.set("view", view);
  return `/api/mate/activity-image?${query}`;
}
export function mateInstagramResultUrl(value: string) {
  try {
    const url = new URL(value);
    if (value.length > 500 || url.protocol !== "https:" || url.username || url.password || url.port
      || !["instagram.com", "www.instagram.com", "m.instagram.com"].includes(url.hostname)
      || !/^\/(p|reel|reels|tv|stories|share|s)\/.+/.test(url.pathname)) return null;
    return url.href;
  } catch {
    return null;
  }
}
const apparelSizes = ["XXS", "XS", "S", "M", "L", "XL", "2XL", "3XL", "4XL", "5XL", "6XL", "7XL", "8XL"];

export function formatMateSize(value: string) {
  const size = value.trim().toUpperCase().replace(/^0+(?=X{0,4}[SL]$|M$|\d+XL$)/, "");
  if (/^\d+(?:\.\d+)?\s*N$/.test(size)) return size.replace(/\s*N$/, "");
  if (/^X{2,4}L$/.test(size)) return size.length - 1 + "XL";
  if (/^0*\d+XL$/.test(size)) return Number.parseInt(size, 10) + "XL";
  return apparelSizes.includes(size) ? size : value.trim();
}

function expandMateSize(value: string) {
  const parts = value.split(/[~～–—-]/);
  if (parts.length !== 2) return [formatMateSize(value)];
  const [first, last] = parts.map(formatMateSize);
  const start = apparelSizes.indexOf(first);
  const end = apparelSizes.indexOf(last);
  if (start >= 0 && end >= start) return apparelSizes.slice(start, end + 1);
  if (/^\d{2}$/.test(first) && /^\d{2}$/.test(last)) {
    const lower = Number(first);
    const upper = Number(last);
    if (lower >= 20 && upper <= 60 && upper >= lower) {
      const step = (upper - lower) % 2 === 0 ? 2 : 1;
      return Array.from({ length: (upper - lower) / step + 1 }, (_, index) => String(lower + index * step));
    }
  }
  return [value.trim()];
}

export function mateSizeLabels(value: string) {
  return [...new Set(value.replace(/\s*([~～–—-])\s*/g, "$1")
    .split(/[\n,/|]+|\s+(?=\d+(?:\.\d+)?N?\b)/i).flatMap(expandMateSize).filter(Boolean))];
}
