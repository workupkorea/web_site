// 관리자 화면과 미리보기 틀(/uniform/preview) 사이의 메시지
import type { UniformConfig, UniformProduct, UniformSectionId } from "./uniform";

export const UNIFORM_PREVIEW = { ready: "uniform-preview:ready", data: "uniform-preview:data", select: "uniform-preview:select" } as const;

export type UniformPreviewMessage =
  | { type: typeof UNIFORM_PREVIEW.ready }
  | { type: typeof UNIFORM_PREVIEW.data; config: UniformConfig; products: UniformProduct[]; selected: UniformSectionId | null }
  | { type: typeof UNIFORM_PREVIEW.select; id: UniformSectionId };
