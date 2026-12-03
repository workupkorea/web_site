// 워크업 유니폼(/uniform) 설정 구조·기본값과 예상 견적 계산.
// 상품 정보(이름·가격·사진)는 DB의 실제 등록 상품이다. 품번(code)만 임의 값이다.
// 설정값은 관리자 화면(/admin/uniform)에서 고치며 site_settings.uniform_page 에 저장된다.
// 여기의 DEFAULT 값은 저장본이 없을 때만 쓰인다.

export const UNIFORM_SECTION = "uniform_page";
/** 수량 입력의 절대 상한. 상담 가능한 최대 수량은 설정(rules.maxQuantity)에서 정한다. */
export const UNIFORM_QUANTITY_LIMIT = 100000;
export const UNIFORM_HERO_MODEL_LIMIT = 6;
export const UNIFORM_MIN_TOKEN = "{최소수량}";

export const UNIFORM_CATEGORIES = [
  { id: "tee", name: "티셔츠·맨투맨" },
  { id: "shirt", name: "셔츠·집업" },
  { id: "outer", name: "아우터·조끼" },
  { id: "pants", name: "팬츠" },
] as const;

export type UniformCategoryId = (typeof UNIFORM_CATEGORIES)[number]["id"];

export type UniformGarment = "top" | "bottom";

/** 목적별 보기의 항목. 이름과 개수는 관리자가 바꾼다. */
export type UniformPurpose = { id: string; name: string };

/** 로고 방식의 종류는 커스텀 에디터와 묶여 있어 고정이고, 이름·설명·작업비만 설정한다. */
export const UNIFORM_CUSTOM_IDS = ["embroidery", "digital", "screen"] as const;
export const UNIFORM_METHOD_IDS = ["none", ...UNIFORM_CUSTOM_IDS] as const;
export type UniformLogoMethodId = (typeof UNIFORM_METHOD_IDS)[number];
export const UNIFORM_NO_LOGO = { id: "none", name: "로고 없음", feeMin: 0, feeMax: 0 } as const;

export type UniformProduct = {
  id: string;
  category: UniformCategoryId;
  garment: UniformGarment;
  name: string;
  sku: string | null;
  price: number;
  consumerPrice: number | null;
  images: string[];
  colors: { name: string; hex: string }[];
  sizes: string[];
  soldOutSizes: string[];
  stock?: UniformStock[];
  purposes?: string[];
};

/** 재고 미입력 조합은 상담 확인. 빈 컬러와 FREE는 옵션이 없는 상품에 사용한다. */
export type UniformStock = { color: string; size: string; quantity: number };
export type UniformPick = { id: string; code: string; category: UniformCategoryId; garment: UniformGarment; soldOutSizes: string[]; stock?: UniformStock[]; storeLimit?: number; purposes?: string[] };

/** 조합별 수량이 기존 사이즈 단위 품절보다 우선한다. null은 미설정이다. */
export function uniformStockQuantity(product: Pick<UniformPick, "stock" | "soldOutSizes">, color: string, size: string): number | null {
  const entry = product.stock?.find((item) => item.color === color && item.size === size);
  return entry ? entry.quantity : product.soldOutSizes.includes(size) ? 0 : null;
}

/** feeMin~feeMax: 장당, 가공 위치 1곳 기준 작업비 금액대 */
export type UniformMethod = { id: (typeof UNIFORM_CUSTOM_IDS)[number]; name: string; desc: string; feeMin: number; feeMax: number; image: string };

/** 구간별 상품가 할인율(%). min 은 기준에 따라 벌 수 또는 원. 로고 작업비에는 적용하지 않는다. */
export type UniformTier = { min: number; rate: number };

export type UniformRules = { minQuantity: number; maxQuantity: number; tiers: UniformTier[]; discountBy: "quantity" | "amount"; amountTiers: UniformTier[]; methods: UniformMethod[] };

/** sample: 실제 사례가 아닌 화면 구성용 예시 */
export type UniformCase = { id: string; productId: string; image: string; title: string; method: string; quantity: number; visible: boolean; sample: boolean };

export type UniformCopy = {
  heroTitle1: string;
  heroTitle2: string;
  heroSubtitle: string;
  heroModels: string[]; // 상품 id, 왼쪽부터
  benefits: { label: string; desc: string; value?: string }[]; // value 가 비면 견적 규칙에서 자동 // 최소 수량 · 최대 할인 · 로고 방식 · 견적서 순서
  steps: { title: string; desc: string }[];
  faq: { q: string; a: string }[];
  closingTitle: string;
  closingText: string;
};

/** 메인 화면의 영역. 순서와 표시 여부를 관리자 화면에서 바꾼다. */
export const UNIFORM_SECTIONS = [
  { id: "hero", label: "상단 배너" },
  { id: "benefits", label: "안내 4칸" },
  { id: "products", label: "단체복 상품" },
  { id: "cases", label: "제작사례" },
  { id: "methods", label: "로고 작업 방식" },
  { id: "steps", label: "진행 순서" },
  { id: "faq", label: "자주 묻는 질문" },
  { id: "closing", label: "하단 안내" },
] as const;

export type UniformSectionId = (typeof UNIFORM_SECTIONS)[number]["id"];
export type UniformLayoutItem = { id: UniformSectionId; visible: boolean };

export type UniformConfig = {
  ordersOpen: boolean; // 지점 주문 접수
  layout: UniformLayoutItem[];
  showCategories: boolean; // 상품 영역의 종류 선택 줄
  purposes: UniformPurpose[];
  published: boolean;
  rulesConfirmed: boolean;
  notice: string; // 공개 화면 상단 안내(비워 두면 견적함 링크만)
  products: UniformPick[];
  rules: UniformRules;
  cases: UniformCase[];
  copy: UniformCopy;
};

const pick = (id: string, code: string, category: UniformCategoryId, garment: UniformGarment = "top"): UniformPick =>
  ({ id, code, category, garment, soldOutSizes: [] });

// 기본 제작사례는 실제 사례가 아니라 화면 구성을 보기 위한 "예시"다(사진은 AI 생성).
const sampleCase = (key: string, productId: string, title: string, method: string, quantity: number): UniformCase =>
  ({ id: key, productId, image: `/images/uniform/case-${key}.webp`, title, method, quantity, visible: true, sample: true });

// 할인율·작업비·최소수량은 "예시" 값이다. 공개 전에 확정해야 한다.
export const DEFAULT_UNIFORM_CONFIG: UniformConfig = {
  layout: UNIFORM_SECTIONS.map((section) => ({ id: section.id, visible: true })),
  ordersOpen: false,
  showCategories: true,
  purposes: [
    { id: "company", name: "회사 단체복" },
    { id: "club", name: "모임 단체복" },
    { id: "event", name: "행사·체육대회" },
    { id: "work", name: "매장·현장 유니폼" },
  ],
  published: false,
  rulesConfirmed: false,
  notice: "",
  products: [
    pick("c640c77cb4dcd544b4dcc790cf13", "WU-OT-001", "outer"), // 와일드필드자켓
    pick("d074b7a8d504-cfe8-c2a4d2b8b9c1-ce74ace0-d32cce20", "WU-PT-001", "pants", "bottom"), // 클램프 쿨 스트링 카고 팬츠
    pick("c18cb85cb098c640d50c-d3f4b85c-d2f0c154ce20", "WU-TS-001", "tee"), // 소로나와플 폴로 티셔츠
    pick("b9bdc2a4d0d1-c6b0be10-bca0c2a4d2b8", "WU-OT-002", "outer"), // 립스탑 우븐 베스트
    pick("c2dcd2f0-c640d50c-b9e8d22cb9e8", "WU-TS-002", "tee"), // 시티 와플 맨투맨
    pick("d2b8b9accf54d2b8-cfe8b9c1-14-c9d1c5c5-d2f0", "WU-ZP-001", "shirt"), // 트리코트 쿨링 1/4 집업 티
    pick("c624bc84d54f-d2f0c154ce20", "WU-TS-003", "tee"), // 오버핏 티셔츠
    pick("c774ae00c11cd50cb77cc774-bc14b78cb9c9c774-c790cf13", "WU-OT-003", "outer"), // 바람막이 자켓
  ],
  rules: {
    minQuantity: 10,
    maxQuantity: 10000,
    tiers: [{ min: 100, rate: 5 }, { min: 300, rate: 10 }, { min: 500, rate: 15 }],
    discountBy: "quantity",
    amountTiers: [{ min: 1_000_000, rate: 5 }, { min: 2_000_000, rate: 10 }, { min: 3_000_000, rate: 15 }],
    methods: [
      { id: "embroidery", name: "자수", desc: "입체감이 있고 세탁에 강한 방식", feeMin: 4900, feeMax: 5900, image: "/images/uniform/logo-embroidery.webp" },
      { id: "digital", name: "디지털 프린팅", desc: "여러 색과 세밀한 그래픽에 적합", feeMin: 3900, feeMax: 4900, image: "/images/uniform/logo-digital.webp" },
      { id: "screen", name: "나염", desc: "단순한 도안을 많이 만들 때 적합", feeMin: 2900, feeMax: 3900, image: "/images/uniform/logo-screen.webp" },
    ],
  },
  cases: [
    sampleCase("logistics", "c640c77cb4dcd544b4dcc790cf13", "물류센터 현장 근무복", "자수", 60),
    sampleCase("cafe", "c18cb85cb098c640d50c-d3f4b85c-d2f0c154ce20", "카페 매장 단체복", "자수", 24),
    sampleCase("workshop", "c624bc84d54f-d2f0c154ce20", "사내 워크숍 단체 티셔츠", "나염", 120),
    sampleCase("welcome", "c2dcd2f0-c640d50c-b9e8d22cb9e8", "신규 입사자 웰컴 맨투맨", "디지털 프린팅", 40),
  ],
  copy: {
    heroTitle1: "우리 팀의 단체복,",
    heroTitle2: `${UNIFORM_MIN_TOKEN}벌부터 간편하게`,
    heroSubtitle: "워크업 단체복 · 로고를 더해 예상 견적을 확인하세요.",
    heroModels: [
      "c774ae00c11cd50cb77cc774-bc14b78cb9c9c774-c790cf13",
      "c18cb85cb098c640d50c-d3f4b85c-d2f0c154ce20",
      "c640c77cb4dcd544b4dcc790cf13",
      "b9bdc2a4d0d1-c6b0be10-bca0c2a4d2b8",
      "c2dcd2f0-c640d50c-b9e8d22cb9e8",
      "d2b8b9accf54d2b8-cfe8b9c1-14-c9d1c5c5-d2f0",
    ],
    benefits: [
      { label: "최소 상담 수량", desc: "상품별 수량 합계 기준" },
      { label: "최대 수량 할인", desc: "수량 구간별 자동 적용" },
      { label: "로고 작업 방식", desc: "자수·프린팅·나염" },
      { label: "상세 견적서", desc: "견적함에서 바로 확인" },
    ],
    steps: [
      { title: "상품 선택", desc: "필요한 상품을 고릅니다." },
      { title: "견적 확인", desc: "견적함에서 로고 방식과 수량별 예상 금액을 봅니다." },
      { title: "상담·실물 확인", desc: "문의하거나 매장에서 소재와 착용감을 확인합니다." },
      { title: "시안 확정·제작", desc: "시안과 확정 견적을 확인한 뒤 제작합니다." },
    ],
    faq: [
      { q: "최소 몇 벌부터 가능한가요?", a: `${UNIFORM_MIN_TOKEN}벌부터 상담합니다. 사이즈를 섞어 수량을 합산합니다.` },
      { q: "화면의 금액이 확정 금액인가요?", a: "아니요. 예상 금액이며 재고, 로고 크기와 위치에 따라 상담 후 확정합니다." },
      { q: "실물을 먼저 볼 수 있나요?", a: "가까운 매장에서 확인할 수 있습니다. 방문 전에 취급 여부를 문의해 주세요." },
      { q: "납기는 얼마나 걸리나요?", a: "수량과 로고 작업에 따라 달라집니다. 필요한 날짜를 문의에 적어 주세요." },
    ],
    closingTitle: "직접 입어 보고 결정하세요",
    closingText: "방문 전에 원하는 상품의 취급 여부를 문의해 주세요.",
  },
};

export const fillUniformText = (text: string, rules: UniformRules) => text.replaceAll(UNIFORM_MIN_TOKEN, String(rules.minQuantity));

/** 지금 적용하는 할인 기준의 구간 */
export const uniformActiveTiers = (rules: UniformRules) => (rules.discountBy === "amount" ? rules.amountTiers : rules.tiers);

export const uniformDiscountLabel = (rules: UniformRules) => (rules.discountBy === "amount" ? "금액 할인" : "수량 할인");

/** 화면 안내용. 예: 100벌 이상 5% · 300벌 이상 10% */
export const describeUniformTiers = (rules: UniformRules) =>
  uniformActiveTiers(rules)
    .map((tier) => `${rules.discountBy === "amount" ? formatWon(tier.min) : `${tier.min.toLocaleString("ko-KR")}벌`} 이상 ${tier.rate}%`)
    .join(" · ");

/** 배너 아래 안내의 큰 글자. 숫자는 견적 규칙에서 가져온다. */
export const uniformBenefitValues = (rules: UniformRules) => [
  { value: String(rules.minQuantity), unit: "벌~" },
  { value: String(Math.max(0, ...uniformActiveTiers(rules).map((tier) => tier.rate))), unit: "%" },
  { value: String(rules.methods.length), unit: "종" },
  { value: "PDF", unit: "" },
];

/** amount: 할인 전 상품가 합계(작업비 제외) */
export const uniformTierRate = (quantity: number, amount: number, rules: UniformRules) => {
  const value = rules.discountBy === "amount" ? amount : quantity;
  return uniformActiveTiers(rules).reduce((applied, tier) => (value >= tier.min ? tier.rate : applied), 0);
};

export const uniformDiscountedPrice = (price: number, rate: number) => Math.round((price * (100 - rate)) / 100);

/** 최소 수량 미만이거나 정수가 아니면 null */
export function calculateUniformQuote(price: number, fee: { feeMin: number; feeMax: number }, quantity: number, rules: UniformRules) {
  if (!Number.isInteger(quantity) || quantity < rules.minQuantity || quantity > rules.maxQuantity) return null;
  const rate = uniformTierRate(quantity, price * quantity, rules);
  const goods = uniformDiscountedPrice(price, rate);
  const unitMin = goods + fee.feeMin;
  const unitMax = goods + fee.feeMax;
  return { rate, unitMin, unitMax, totalMin: unitMin * quantity, totalMax: unitMax * quantity };
}

/** 선택한 조건을 단체복 문의서(/group-order)에 미리 채우는 주소. quantity 를 넘기면 커스텀 여부도 함께 전달한다. */
export function uniformInquiryHref({ product, color, sizes, methodId, methods = [], quantity }: {
  product?: UniformProduct;
  color?: string;
  sizes?: string[];
  methodId?: UniformLogoMethodId;
  methods?: UniformMethod[];
  quantity?: string;
}) {
  const params = new URLSearchParams();
  if (product) params.set("product", [product.name, product.sku].filter(Boolean).join(" / "));
  const method = methodId === "none" ? UNIFORM_NO_LOGO : methods.find((item) => item.id === methodId);
  if (method) params.set("type", method.id === "none" ? "bulk_purchase" : "logo_print");
  if (quantity?.trim()) params.set("quantity", `${quantity.trim()}벌`);
  const lines = [
    color && `색상: ${color}`,
    sizes?.length && `사이즈: ${sizes.join(", ")}`,
    method && `로고 작업: ${method.id === "none" ? "커스텀 없음" : method.name}`,
  ].filter(Boolean);
  if (lines.length) params.set("message", lines.join("\n"));
  const query = params.toString();
  return query ? `/group-order?${query}` : "/group-order";
}

export const formatWon = (value: number) => `${value.toLocaleString("ko-KR")}원`;

/** 금액대 표시. 예: 4,900~5,900원 */
export const formatWonRange = (min: number, max: number) =>
  min === max ? formatWon(min) : `${min.toLocaleString("ko-KR")}~${formatWon(max)}`;
