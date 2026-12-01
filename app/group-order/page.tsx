import type { Metadata } from "next";
import GroupOrderPage from "./GroupOrderPage";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "단체복·작업복 대량구매 견적 문의",
  description: "회사·현장·동호회 단체복과 작업복 대량구매 견적을 워크업에서 상담받으세요.",
  path: "/group-order",
});

export const dynamic = "force-dynamic";

// 주소의 값은 입력칸의 글자 수 제한에 맞춰 자른다.
const text = (value: string | string[] | undefined, max: number) => (typeof value === "string" ? value.slice(0, max) : "");

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const query = await searchParams;
  const fileIds = [query.file ?? []].flat().slice(0, 20);
  const prefill = {
    type: query.type === "logo_print" || query.type === "bulk_purchase" ? query.type : null,
    quantity: text(query.quantity, 50),
    product: text(query.product, 300),
    message: text(query.message, 1500),
    fileIds,
  } as const;
  // 실제 접수(운영 DB·담당자 알림)는 Vercel 운영(production) 배포에서만 켠다.
  // 로컬·Preview(보고용 링크)에서는 접수 함수가 모의 응답을 쓰므로 테스트 문의가 운영 접수처로 가지 않는다.
  // 로컬에서 관리자 화면 연동을 확인할 때만 .env.local 에 GROUP_ORDER_LIVE=1 을 넣어 실제 접수를 켠다(커밋하지 않음).
  const submitMode = process.env.VERCEL_ENV === "production" || process.env.GROUP_ORDER_LIVE === "1" ? "live" : "mock";
  return <GroupOrderPage submitMode={submitMode} prefill={prefill} />;
}
