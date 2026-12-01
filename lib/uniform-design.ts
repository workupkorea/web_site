// 로고 커스텀 — 가공 위치와 위치별 디자인 규칙.
// 주의: 위치 수 제한·크기 규격·색상표는 확정 전 "예시" 값이다.
import type { UniformGarment, UniformLogoMethodId } from "./uniform";

export type UniformCustomMethodId = Exclude<UniformLogoMethodId, "none">;

export const UNIFORM_METHOD_SPECS: Record<UniformCustomMethodId, {
  maxPositions: number;
  /** 색상 수(도수)를 지정하는 방식인지 */
  usesColors: boolean;
  feature: string;
  sizes: { id: string; label: string; desc: string }[];
}> = {
  embroidery: {
    maxPositions: 4,
    usesColors: true,
    feature: "입체적인 표현 · 높은 내구성 · 형태 안정성",
    sizes: [
      { id: "flat-10", label: "10×10cm 이내", desc: "평자수" },
      { id: "3d-10", label: "10×10cm 이내", desc: "3D 입체자수" },
    ],
  },
  digital: {
    maxPositions: 1,
    usesColors: false,
    feature: "균일한 품질 · 선명한 발색 · 우수한 내구성",
    sizes: [
      { id: "dtf-10", label: "10×10cm 이내", desc: "가슴·소매용" },
      { id: "dtf-a4", label: "A4 이내", desc: "21×29.7cm" },
      { id: "dtf-a3", label: "A3 이내", desc: "29.7×42cm" },
    ],
  },
  screen: {
    maxPositions: 4,
    usesColors: true,
    feature: "선명한 단색 표현 · 빠른 샘플링 · 비용 효율",
    sizes: [
      { id: "screen-10", label: "10×10cm 이내", desc: "가슴·소매용" },
      { id: "screen-30", label: "30×40cm 이내", desc: "등판용" },
    ],
  },
};

/** dot = 옷 그림(100×100) 위의 표시 좌표 */
export const UNIFORM_POSITIONS: Record<UniformGarment, { id: string; name: string; back?: boolean; dot: [number, number] }[]> = {
  top: [
    { id: "front-left", name: "앞판 좌측", dot: [39, 40] },
    { id: "front-right", name: "앞판 우측", dot: [61, 40] },
    { id: "front-center", name: "앞판 중앙", dot: [50, 52] },
    { id: "back-center", name: "뒷판 중앙", back: true, dot: [50, 45] },
    { id: "sleeve-left", name: "왼쪽 소매", dot: [17, 37] },
    { id: "sleeve-right", name: "오른쪽 소매", dot: [83, 37] },
    { id: "neck-back", name: "목 뒷면", back: true, dot: [50, 23] },
  ],
  bottom: [
    { id: "thigh-left", name: "앞판 좌측", dot: [38, 42] },
    { id: "thigh-right", name: "앞판 우측", dot: [62, 42] },
    { id: "back-pocket", name: "뒷주머니", back: true, dot: [62, 30] },
    { id: "hem", name: "밑단", dot: [35, 84] },
  ],
};

export const UNIFORM_THREAD_COLORS = [
  { name: "화이트", hex: "#ffffff" }, { name: "블랙", hex: "#1f1f1f" }, { name: "레드", hex: "#e6002d" },
  { name: "오렌지", hex: "#f96a00" }, { name: "옐로", hex: "#fbc400" }, { name: "그린", hex: "#00a05a" },
  { name: "블루", hex: "#1f6fe0" }, { name: "네이비", hex: "#26334d" }, { name: "베이지", hex: "#d9c6a3" },
  { name: "그레이", hex: "#9aa0a6" },
];

export const UNIFORM_MAX_COLORS = 5;

export const UNIFORM_FONTS = [
  { id: "gothic", name: "고딕", family: "'Noto Sans KR', sans-serif" },
  { id: "serif", name: "명조", family: "'Noto Serif KR', serif" },
  { id: "round", name: "둥근", family: "'Jua', sans-serif" },
  { id: "hand", name: "손글씨", family: "'Nanum Pen Script', cursive" },
];

export const UNIFORM_FILE_EXT = ["ai", "png"];
export const UNIFORM_FILE_MAX_MB = 10;
export const UNIFORM_TEXT_MAX = 30;

export type UniformDesign = {
  positionId: string;
  kind: "image" | "text";
  fileName: string;
  fileId?: string; // 브라우저에 보관한 로고 파일(lib/uniform-files)
  text: string;
  fontId: string;
  sizeId: string;
  colors: { name: string; part: string }[];
};

export function validateUniformFile(name: string, size: number): string | null {
  if (!UNIFORM_FILE_EXT.includes(name.split(".").pop()?.toLowerCase() ?? "")) return "AI 또는 PNG 파일만 선택할 수 있습니다.";
  if (size <= 0) return "빈 파일입니다.";
  if (size >= UNIFORM_FILE_MAX_MB * 1024 * 1024) return `${UNIFORM_FILE_MAX_MB}MB 미만의 파일을 선택해 주세요.`;
  return null;
}

export const uniformPositionName = (positionId: string) =>
  Object.values(UNIFORM_POSITIONS).flat().find((p) => p.id === positionId)?.name ?? positionId;

/** 위치 카드에 쓰는 짧은 설명. 예: 자수 · 문자 "WORKUP" · 고딕 · 평자수 10×10cm 이내 · 1도 */
export function summarizeUniformDesign(design: UniformDesign, methodId: UniformCustomMethodId, methodName: string) {
  const size = UNIFORM_METHOD_SPECS[methodId].sizes.find((s) => s.id === design.sizeId);
  return [
    methodName,
    design.kind === "image" ? `파일 ${design.fileName}` : `문자 "${design.text}"`,
    design.kind === "text" && UNIFORM_FONTS.find((f) => f.id === design.fontId)?.name,
    size && `${size.desc} ${size.label}`,
    design.colors.length > 0 && `${design.colors.length}도`,
  ].filter(Boolean).join(" · ");
}

/** 견적함의 커스텀 정보 표(라벨·값) */
export function uniformDesignFields(design: UniformDesign, methodId: UniformCustomMethodId, methodName: string) {
  const size = UNIFORM_METHOD_SPECS[methodId].sizes.find((s) => s.id === design.sizeId);
  const font = UNIFORM_FONTS.find((f) => f.id === design.fontId)?.name;
  return [
    { label: "방식", value: methodName },
    { label: "세부 방식", value: size?.desc },
    { label: "위치", value: uniformPositionName(design.positionId) },
    { label: "규격", value: size?.label },
    { label: "도수", value: design.colors.length > 0 ? `${design.colors.length}도` : undefined },
    { label: "색", value: design.colors.map((c) => (c.part ? `${c.name} (${c.part})` : c.name)).join(", ") },
    { label: "내용", value: design.kind === "image" ? design.fileName : design.text },
    { label: "글꼴", value: design.kind === "text" ? font : undefined },
  ].filter((field): field is { label: string; value: string } => !!field.value);
}

/** 견적함·견적서·문의서에 쓰는 한 줄 설명 */
export function describeUniformDesign(design: UniformDesign, methodId: UniformLogoMethodId) {
  const size = methodId === "none" ? undefined : UNIFORM_METHOD_SPECS[methodId].sizes.find((s) => s.id === design.sizeId);
  const font = UNIFORM_FONTS.find((f) => f.id === design.fontId)?.name;
  return [
    `${uniformPositionName(design.positionId)}: ${design.kind === "image" ? `파일 ${design.fileName}` : `문구 "${design.text}" (${font})`}`,
    size && `${size.label} ${size.desc}`,
    design.colors.length > 0 && `${design.colors.length}도 ${design.colors.map((c) => (c.part ? `${c.name}(${c.part})` : c.name)).join(", ")}`,
  ].filter(Boolean).join(" / ");
}
