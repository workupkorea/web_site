// 상품을 담을 때 분류·상하의·품번의 초깃값을 정한다. 관리 화면에서 고칠 수 있다.
import type { UniformCategoryId, UniformGarment, UniformPick } from "./uniform";

const PREFIX: Record<UniformCategoryId, string> = { tee: "WU-TS", shirt: "WU-ZP", outer: "WU-OT", pants: "WU-PT" };

/** 상품명·카테고리의 낱말로 분류를 짐작한다. 어디에도 맞지 않으면 티셔츠·맨투맨 */
export function guessUniformCategory(text: string): { category: UniformCategoryId; garment: UniformGarment } {
  if (/팬츠|바지|슬랙스|반바지|하의/.test(text)) return { category: "pants", garment: "bottom" };
  if (/자켓|재킷|점퍼|잠바|아우터|조끼|베스트|패딩|바람막이|코트$/.test(text)) return { category: "outer", garment: "top" };
  if (/집업|남방|(?<!티)셔츠/.test(text)) return { category: "shirt", garment: "top" };
  return { category: "tee", garment: "top" };
}

/** 분류별로 가장 큰 번호의 다음 품번 */
export function nextUniformCode(category: UniformCategoryId, used: string[]) {
  const pattern = new RegExp(`^${PREFIX[category]}-(\\d+)$`, "i");
  const last = Math.max(0, ...used.map((code) => Number(pattern.exec(code.trim())?.[1] ?? 0)));
  return `${PREFIX[category]}-${String(last + 1).padStart(3, "0")}`;
}

/** 검색에서 고른 상품을 노출 목록 끝에 담는다. 이미 있는 상품은 건너뛴다. */
export function appendUniformPicks(picks: UniformPick[], items: { id: string; name: string; keywords: string }[]) {
  const next = [...picks];
  for (const item of items) {
    if (next.some((pick) => pick.id === item.id)) continue;
    const guessed = guessUniformCategory(`${item.name} ${item.keywords}`);
    next.push({ id: item.id, code: nextUniformCode(guessed.category, next.map((pick) => pick.code)), ...guessed, soldOutSizes: [] });
  }
  return next;
}
