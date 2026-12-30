import { getPassContextByToken } from "@/lib/notices";
import type { NoticeItem } from "./_components/NoticeViewToggle";

// 화면 확인용 임의 데이터. 최근 공지의 상품 사진·이름을 빌려 "오늘 진행중인 공지"처럼 만든다(읽기만 함).
export async function makeDemoItems(token: string, dates: string[]): Promise<NoticeItem[]> {
  const cards = [];
  for (const date of [...dates].sort().reverse()) {
    const ctx = await getPassContextByToken(token, date);
    cards.push(...(ctx?.notices ?? []));
    if (cards.length >= 6) break;
  }
  const badges = ["신상품", null];
  return cards.slice(0, 6).map((card, i) => ({
    noticeId: `demo-${i + 1}`,
    // 세 번째는 마감 카드 모양 확인용
    status: i === 2 ? "마감" : "진행중",
    productName: card.product?.name ?? `임의 상품 ${i + 1}`,
    badge: badges[i],
    images: card.product?.image_url ? [card.product.image_url] : [],
    taglineHtml: "<p>26-38 · 블랙, 베이지</p>",
    descriptionHtml: null,
    extraImages: [],
    imagePortrait: false,
    passStatus: i === 1 ? "패스" : "출고",
    updatedAt: null,
    closeTime: "23:59",
  }));
}
