// 유니폼 설정의 정리(normalize)와 검증. 관리자 화면과 저장 API 가 함께 쓴다.
import {
  DEFAULT_UNIFORM_CONFIG,
  UNIFORM_CATEGORIES,
  UNIFORM_HERO_MODEL_LIMIT,
  UNIFORM_QUANTITY_LIMIT,
  UNIFORM_SECTIONS,
  type UniformCategoryId,
  type UniformConfig,
  type UniformPick,
  type UniformLayoutItem,
} from "./uniform";

const MAX_TEXT = 500;

type Raw = Record<string, unknown>;
const asObject = (value: unknown): Raw => (value && typeof value === "object" && !Array.isArray(value) ? (value as Raw) : {});
const text = (value: unknown, fallback = "") => (typeof value === "string" ? value.slice(0, MAX_TEXT) : fallback);
const num = (value: unknown, fallback = 0) => (typeof value === "number" && Number.isFinite(value) ? value : fallback);
const flag = (value: unknown, fallback = false) => (typeof value === "boolean" ? value : fallback);
const list = <T,>(value: unknown, fallback: T[], map: (item: Raw, index: number) => T): T[] =>
  Array.isArray(value) ? value.map((item, index) => map(asObject(item), index)) : fallback;
const strings = (value: unknown, fallback: string[]) =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : fallback;
/** 사이트 안의 경로이거나 https 주소만 사진으로 인정한다. */
const imageUrl = (value: unknown) => {
  const url = text(value).trim();
  return /^https:\/\//.test(url) || /^\/(?!\/)/.test(url) ? url : "";
};

/** 목적을 한 번도 지정하지 않았을 때 나눠 담는 임시 값. 관리자에서 바꿔 저장하면 그 값을 쓴다.
 *  n 은 같은 종류 안에서의 순번(0부터). */
const defaultPurposes: Record<UniformCategoryId, (n: number) => string[]> = {
  tee: (n) => [...(n < 2 ? ["company"] : []), "club", ...(n < 3 ? ["event"] : [])],
  shirt: () => ["company", "club"],
  outer: (n) => ["company", ...(n < 2 ? ["work"] : [])],
  pants: () => ["work"],
};
const withDefaultPurposes = (picks: UniformPick[]) =>
  picks.some((pick) => pick.purposes?.length)
    ? picks
    : picks.map((pick, i) => ({ ...pick, purposes: defaultPurposes[pick.category](picks.slice(0, i).filter((p) => p.category === pick.category).length) }));

/** 저장한 순서를 지키고, 모르는 영역은 버리며, 빠진 영역은 끝에 붙인다. */
function normalizeLayout(value: unknown): UniformLayoutItem[] {
  const result: UniformLayoutItem[] = [];
  for (const item of Array.isArray(value) ? value.map(asObject) : []) {
    const section = UNIFORM_SECTIONS.find((s) => s.id === item.id);
    if (section && !result.some((r) => r.id === section.id)) result.push({ id: section.id, visible: flag(item.visible, true) });
  }
  for (const section of UNIFORM_SECTIONS) {
    if (!result.some((r) => r.id === section.id)) result.push({ id: section.id, visible: true });
  }
  return result;
}

/** 저장본에 빠진 항목은 기본값으로 채운다. 값이 있으면 틀려도 그대로 두어 검증에서 걸리게 한다. */
export function normalizeUniformConfig(raw: unknown): UniformConfig {
  const base = DEFAULT_UNIFORM_CONFIG;
  const source = asObject(raw);
  const rules = asObject(source.rules);
  const copy = asObject(source.copy);
  const savedMethods = Array.isArray(rules.methods) ? rules.methods.map(asObject) : [];

  return {
    ordersOpen: flag(source.ordersOpen),
    layout: normalizeLayout(source.layout),
    showCategories: flag(source.showCategories, true),
    purposes: list(source.purposes, base.purposes, (item, index) => ({ id: text(item.id) || `purpose-${index}`, name: text(item.name) })),
    published: flag(source.published),
    rulesConfirmed: flag(source.rulesConfirmed),
    notice: text(source.notice),
    products: withDefaultPurposes(list(source.products, base.products, (item): UniformPick => ({
      id: text(item.id),
      code: text(item.code).trim(),
      category: UNIFORM_CATEGORIES.find((c) => c.id === item.category)?.id ?? "tee",
      garment: item.garment === "bottom" ? "bottom" : "top",
      soldOutSizes: strings(item.soldOutSizes, []),
      purposes: strings(item.purposes, []),
      stock: list(item.stock, [], (entry) => ({ color: text(entry.color), size: text(entry.size), quantity: num(entry.quantity, -1) })),
      ...(num(item.storeLimit) ? { storeLimit: num(item.storeLimit) } : {}),
    }))),
    rules: {
      minQuantity: num(rules.minQuantity, base.rules.minQuantity),
      maxQuantity: num(rules.maxQuantity, base.rules.maxQuantity),
      tiers: list(rules.tiers, base.rules.tiers, (item) => ({ min: num(item.min), rate: num(item.rate) })),
      discountBy: rules.discountBy === "amount" ? "amount" : "quantity",
      amountTiers: list(rules.amountTiers, base.rules.amountTiers, (item) => ({ min: num(item.min), rate: num(item.rate) })),
      // 방식의 종류와 순서는 고정
      methods: base.rules.methods.map((method) => {
        const saved = savedMethods.find((item) => item.id === method.id);
        if (!saved) return method;
        return {
          id: method.id,
          name: text(saved.name, method.name),
          desc: text(saved.desc, method.desc),
          feeMin: num(saved.feeMin, method.feeMin),
          feeMax: num(saved.feeMax, method.feeMax),
          image: imageUrl(saved.image),
        };
      }),
    },
    cases: list(source.cases, base.cases, (item, index) => ({
      id: text(item.id) || `case-${index}`,
      productId: text(item.productId),
      image: imageUrl(item.image),
      title: text(item.title),
      method: text(item.method),
      quantity: num(item.quantity),
      visible: flag(item.visible, true),
      sample: flag(item.sample),
    })),
    copy: {
      heroTitle1: text(copy.heroTitle1, base.copy.heroTitle1),
      heroTitle2: text(copy.heroTitle2, base.copy.heroTitle2),
      heroSubtitle: text(copy.heroSubtitle, base.copy.heroSubtitle),
      heroModels: strings(copy.heroModels, base.copy.heroModels),
      benefits: base.copy.benefits.map((benefit, index) => {
        const saved = asObject(Array.isArray(copy.benefits) ? copy.benefits[index] : undefined);
        return { label: text(saved.label, benefit.label), desc: text(saved.desc, benefit.desc), value: text(saved.value) };
      }),
      steps: list(copy.steps, base.copy.steps, (item) => ({ title: text(item.title), desc: text(item.desc) })),
      faq: list(copy.faq, base.copy.faq, (item) => ({ q: text(item.q), a: text(item.a) })),
      closingTitle: text(copy.closingTitle, base.copy.closingTitle),
      closingText: text(copy.closingText, base.copy.closingText),
    },
  };
}

/** 공개 전환을 막는 이유. 비어 있으면 공개할 수 있다. */
export function uniformPublishBlockers(config: UniformConfig): string[] {
  const samples = config.cases.filter((item) => item.visible && item.sample).length;
  return [
    config.products.length === 0 && "노출할 상품이 없습니다.",
    !config.rulesConfirmed && "견적 규칙 탭에서 ‘할인율·작업비·수량을 확정했습니다’를 체크해 주세요.",
    samples > 0 && `노출 중인 ‘예시’ 제작사례가 ${samples}건 있습니다. 실제 사례로 바꾸거나 숨겨 주세요.`,
  ].filter((item): item is string => !!item);
}

const isInt = (value: number, min: number, max: number) => Number.isInteger(value) && value >= min && value <= max;

/** 저장을 막는 오류 목록 */
export function validateUniformConfig(config: UniformConfig): string[] {
  const errors: string[] = [];
  const { rules, copy } = config;

  const codes = new Map<string, number>();
  const ids = new Set<string>();
  config.products.forEach((item, i) => {
    if (!item.id || ids.has(item.id)) errors.push(`상품 ${i + 1}번이 중복되었거나 올바르지 않습니다.`);
    ids.add(item.id);
    if (item.storeLimit !== undefined && !isInt(item.storeLimit, 0, UNIFORM_QUANTITY_LIMIT)) errors.push(`상품 ${i + 1}번의 지점당 한도를 확인해 주세요.`);
    const variants = new Set<string>();
    for (const entry of item.stock ?? []) {
      const key = JSON.stringify([entry.color, entry.size]);
      if (!entry.size || variants.has(key) || !isInt(entry.quantity, 0, UNIFORM_QUANTITY_LIMIT)) {
        errors.push(`상품 ${i + 1}번의 재고를 확인해 주세요. 컬러·사이즈별로 0~${UNIFORM_QUANTITY_LIMIT.toLocaleString("ko-KR")} 사이의 정수를 입력해 주세요.`);
      }
      variants.add(key);
    }
    if (!item.code) errors.push(`상품 ${i + 1}번의 품번을 입력해 주세요.`);
    else codes.set(item.code.toUpperCase(), (codes.get(item.code.toUpperCase()) ?? 0) + 1);
  });
  for (const [code, count] of codes) if (count > 1) errors.push(`품번 ${code} 이(가) ${count}번 사용됐습니다.`);

  if (!isInt(rules.minQuantity, 1, UNIFORM_QUANTITY_LIMIT)) errors.push("최소 수량은 1 이상의 정수여야 합니다.");
  if (!isInt(rules.maxQuantity, rules.minQuantity, UNIFORM_QUANTITY_LIMIT)) {
    errors.push(`최대 수량은 최소 수량 이상, ${UNIFORM_QUANTITY_LIMIT.toLocaleString("ko-KR")} 이하여야 합니다.`);
  }
  rules.tiers.forEach((tier, i) => {
    const previous = rules.tiers[i - 1];
    if (!isInt(tier.min, (previous?.min ?? rules.minQuantity) + 1, rules.maxQuantity)) {
      errors.push(`할인 구간 ${i + 1}: 수량은 앞 구간보다 크고 최대 수량 이하여야 합니다.`);
    }
    if (!isInt(tier.rate, previous?.rate ?? 0, 90)) errors.push(`할인 구간 ${i + 1}: 할인율은 앞 구간 이상, 90% 이하의 정수여야 합니다.`);
  });
  rules.amountTiers.forEach((tier, i) => {
    const previous = rules.amountTiers[i - 1];
    if (!isInt(tier.min, (previous?.min ?? 0) + 1, Number.MAX_SAFE_INTEGER)) errors.push(`금액 할인 구간 ${i + 1}: 금액은 앞 구간보다 커야 합니다.`);
    if (!isInt(tier.rate, previous?.rate ?? 0, 90)) errors.push(`금액 할인 구간 ${i + 1}: 할인율은 앞 구간 이상, 90% 이하의 정수여야 합니다.`);
  });
  for (const method of rules.methods) {
    if (!method.name.trim()) errors.push("로고 작업 방식의 이름을 입력해 주세요.");
    if (!isInt(method.feeMin, 0, 10_000_000) || !isInt(method.feeMax, 0, 10_000_000)) errors.push(`${method.name}: 작업비는 0 이상의 정수여야 합니다.`);
    else if (method.feeMin > method.feeMax) errors.push(`${method.name}: 최소 작업비가 최대 작업비보다 큽니다.`);
  }

  config.cases.forEach((item, i) => {
    if (!item.title.trim()) errors.push(`제작사례 ${i + 1}번의 제목을 입력해 주세요.`);
    if (!item.image) errors.push(`제작사례 ${i + 1}번의 사진을 올려 주세요.`);
    if (!isInt(item.quantity, 1, UNIFORM_QUANTITY_LIMIT)) errors.push(`제작사례 ${i + 1}번의 수량을 입력해 주세요.`);
  });

  if (config.purposes.some((item) => !item.name.trim())) errors.push("목적 이름을 모두 입력해 주세요.");
  if (!copy.heroTitle1.trim()) errors.push("배너 제목 첫 줄을 입력해 주세요.");
  if (copy.heroModels.length > UNIFORM_HERO_MODEL_LIMIT) errors.push(`배너 모델은 ${UNIFORM_HERO_MODEL_LIMIT}명까지입니다.`);
  if (copy.steps.some((step) => !step.title.trim())) errors.push("진행 순서의 제목을 모두 입력해 주세요.");
  if (copy.faq.some((item) => !item.q.trim() || !item.a.trim())) errors.push("자주 묻는 질문의 질문과 답을 모두 입력해 주세요.");

  if (config.published) errors.push(...uniformPublishBlockers(config));
  return errors;
}
