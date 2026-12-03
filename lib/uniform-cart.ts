// 유니폼 견적함 — 결제 없이 견적을 모으는 목록. 로그인·DB 없이 해당 브라우저(localStorage)에만 저장한다.
// 상품명·가격은 저장하지 않고, 화면을 열 때 DB의 현재 값을 사용한다.
import { useSyncExternalStore } from "react";
import {
  UNIFORM_METHOD_IDS,
  UNIFORM_NO_LOGO,
  UNIFORM_QUANTITY_LIMIT,
  uniformDiscountedPrice,
  uniformDiscountLabel,
  uniformTierRate,
  uniformStockQuantity,
  type UniformLogoMethodId,
  type UniformProduct,
  type UniformRules,
} from "./uniform";
import { describeUniformDesign, type UniformDesign } from "./uniform-design";

export const UNIFORM_FREE_SIZE = "FREE";
/** 문의서 입력칸의 글자 수 제한(app/group-order) */
const INQUIRY_MESSAGE_LIMIT = 1500;
const INQUIRY_PRODUCT_LIMIT = 300;

export type UniformCartItem = {
  productId: string;
  color: string;
  methodId: UniformLogoMethodId;
  designs?: UniformDesign[]; // 커스텀 위치별 디자인(없으면 위치 1곳 미정)
  quantities: Record<string, number>; // 사이즈별 수량
};

export const cartItemKey = (item: Omit<UniformCartItem, "quantities">) =>
  `${item.productId}|${item.color}|${item.methodId}|${JSON.stringify(item.designs ?? [])}`;

export const cartItemQuantity = (item: UniformCartItem) => Object.values(item.quantities).reduce((sum, n) => sum + n, 0);

export const isCustomItem = (item: UniformCartItem) => item.methodId !== "none";

export const clampQuantity = (value: number, max = UNIFORM_QUANTITY_LIMIT) =>
  Number.isFinite(value) ? Math.min(max, Math.max(0, Math.floor(value))) : 0;

// ── 저장소 ──────────────────────────────────────────────────────────────────
const STORAGE_KEY = "wu-uniform-cart";
const CHANGE_EVENT = "wu-uniform-cart-change";
const EMPTY: UniformCartItem[] = [];
let memory: string | null = null; // localStorage 를 쓸 수 없는 환경의 대체 저장
let cachedRaw: string | null = null;
let cachedItems: UniformCartItem[] = EMPTY;

function readRaw() {
  try {
    return window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return memory;
  }
}

function parse(raw: string | null): UniformCartItem[] {
  try {
    const data: unknown = JSON.parse(raw ?? "[]");
    if (!Array.isArray(data)) return EMPTY;
    return data.filter((item): item is UniformCartItem =>
      !!item && typeof item.productId === "string" && typeof item.color === "string" &&
      (UNIFORM_METHOD_IDS as readonly string[]).includes(item.methodId) &&
      (item.designs === undefined || (Array.isArray(item.designs) && item.designs.every((d: UniformDesign) => !!d && typeof d.positionId === "string" && Array.isArray(d.colors)))) &&
      !!item.quantities && Object.values(item.quantities).every((n) => Number.isInteger(n) && (n as number) >= 0));
  } catch {
    return EMPTY;
  }
}

function getSnapshot() {
  const raw = readRaw();
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cachedItems = parse(raw);
  }
  return cachedItems;
}

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(CHANGE_EVENT, onChange);
  };
}

export function saveUniformCart(items: UniformCartItem[]) {
  memory = JSON.stringify(items);
  try {
    window.localStorage.setItem(STORAGE_KEY, memory);
  } catch {}
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

/** 상품·색상·로고 방식·디자인이 모두 같으면 수량을 합친다. */
export function addToUniformCart(item: UniformCartItem) {
  const items = getSnapshot();
  const key = cartItemKey(item);
  if (!items.some((saved) => cartItemKey(saved) === key)) return saveUniformCart([...items, item]);
  saveUniformCart(items.map((saved) => {
    if (cartItemKey(saved) !== key) return saved;
    const quantities = { ...saved.quantities };
    for (const [size, n] of Object.entries(item.quantities)) quantities[size] = clampQuantity((quantities[size] ?? 0) + n);
    return { ...saved, quantities };
  }));
}

export const useUniformCart = () => useSyncExternalStore(subscribe, getSnapshot, () => EMPTY);

/** 수량을 선택한 사이즈에 고르게 나눈다(나머지는 앞 사이즈부터). 선택이 없으면 비워 둔다. */
export function splitQuantity(total: number, sizes: string[]): Record<string, number> {
  const amount = clampQuantity(total);
  return Object.fromEntries(sizes.map((size, i) => [size, Math.floor(amount / sizes.length) + (i < amount % sizes.length ? 1 : 0)]));
}

// ── 견적 계산 ───────────────────────────────────────────────────────────────
export type UniformCartLine = { item: UniformCartItem; product: UniformProduct };

/** 최소 수량·수량 할인은 같은 상품의 수량 합계, 금액 할인은 선택한 전체 상품가 합계로 적용한다. */
export function summarizeUniformCart(lines: UniformCartLine[], rules: UniformRules) {
  const perProduct = new Map<string, number>();
  for (const { item } of lines) perProduct.set(item.productId, (perProduct.get(item.productId) ?? 0) + cartItemQuantity(item));

  const goodsTotal = lines.reduce((acc, { item, product }) => acc + product.price * cartItemQuantity(item), 0);

  const rows = lines.map(({ item, product }) => {
    const quantity = cartItemQuantity(item);
    const rate = uniformTierRate(perProduct.get(item.productId) ?? 0, goodsTotal, rules);
    const method = rules.methods.find((m) => m.id === item.methodId) ?? UNIFORM_NO_LOGO;
    const discounted = uniformDiscountedPrice(product.price, rate);
    // 작업비는 가공 위치 수만큼 계산한다.
    const places = Math.max(1, item.designs?.length ?? 0);
    const feeMin = method.feeMin * places;
    const feeMax = method.feeMax * places;
    return {
      item, product, method, quantity, rate,
      designs: (item.designs ?? []).map((design) => describeUniformDesign(design, item.methodId)),
      unitMin: discounted + feeMin,
      unitMax: discounted + feeMax,
      goods: product.price * quantity,
      discount: (product.price - discounted) * quantity,
      feeMin: feeMin * quantity,
      feeMax: feeMax * quantity,
      totalMin: (discounted + feeMin) * quantity,
      totalMax: (discounted + feeMax) * quantity,
    };
  });
  const sum = (pick: (row: (typeof rows)[number]) => number) => rows.reduce((acc, row) => acc + pick(row), 0);
  const invalidProducts = [...perProduct].filter(([, n]) => n < rules.minQuantity || n > rules.maxQuantity).map(([id]) => id);
  // 같은 컬러·사이즈를 여러 디자인에 나눠 담아도 실제 재고는 합산해 확인한다.
  const variants = new Map<string, { product: UniformProduct; color: string; size: string; quantity: number }>();
  for (const { item, product } of lines) for (const [size, quantity] of Object.entries(item.quantities)) {
    const key = JSON.stringify([product.id, item.color, size]);
    const previous = variants.get(key);
    variants.set(key, { product, color: item.color, size, quantity: (previous?.quantity ?? 0) + quantity });
  }
  const stockErrors: string[] = [];
  for (const { product, color, size, quantity } of variants.values()) {
    const stock = uniformStockQuantity(product, color, size);
    if (stock !== null && quantity > stock) stockErrors.push(`${product.name} ${color} ${size}: 재고 ${stock}벌보다 선택 수량(${quantity}벌)이 많습니다.`);
  }

  return {
    rows,
    count: rows.length,
    discountLabel: uniformDiscountLabel(rules),
    quantity: sum((r) => r.quantity),
    goods: sum((r) => r.goods),
    discount: sum((r) => r.discount),
    feeMin: sum((r) => r.feeMin),
    feeMax: sum((r) => r.feeMax),
    totalMin: sum((r) => r.totalMin),
    totalMax: sum((r) => r.totalMax),
    invalidProducts,
    stockErrors,
    ready: rows.length > 0 && invalidProducts.length === 0 && stockErrors.length === 0,
  };
}

export type UniformCartSummary = ReturnType<typeof summarizeUniformCart>;

export const formatSizes = (quantities: Record<string, number>) =>
  Object.entries(quantities).filter(([, n]) => n > 0).map(([size, n]) => `${size} ${n}`).join(", ");

/** 견적 내용을 문의서에 미리 채우는 주소. truncated 면 요청사항이 길어 일부만 담긴 것이다. */
export function uniformCartInquiry(summary: UniformCartSummary, custom: boolean) {
  const names = [...new Set(summary.rows.map((row) => [row.product.name, row.product.sku].filter(Boolean).join(" / ")))];
  const full = summary.rows
    .map((row, i) => `${i + 1}) ${row.product.name}${row.item.color ? ` / ${row.item.color}` : ""} / ${custom ? row.method.name : "커스텀 없음"} / ${row.quantity}벌 (${formatSizes(row.item.quantities)})${row.designs.map((line) => `\n - ${line}`).join("")}`)
    .join("\n");
  const truncated = full.length > INQUIRY_MESSAGE_LIMIT;
  const notice = "\n(이하 생략 — 전체 내용은 PDF 견적서를 전달드리겠습니다.)";
  const fileIds = [...new Set(summary.rows.flatMap((row) => (row.item.designs ?? []).flatMap((d) => (d.fileId ? [d.fileId] : []))))];
  const params = new URLSearchParams({
    type: custom ? "logo_print" : "bulk_purchase",
    quantity: `${summary.quantity}벌`,
    product: names.join(", ").slice(0, INQUIRY_PRODUCT_LIMIT),
    message: truncated ? full.slice(0, INQUIRY_MESSAGE_LIMIT - notice.length) + notice : full,
  });
  for (const id of fileIds) params.append("file", id);
  return { href: `/group-order?${params}`, truncated };
}
