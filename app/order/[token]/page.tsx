import type { Metadata } from "next";
import { notFound } from "next/navigation";
import OrderScreen from "./OrderScreen";
import { getOrderStore } from "@/lib/uniform-order-server";

type Props = { params: Promise<{ token: string }> };

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const store = await getOrderStore((await params).token);
  return { title: store ? `${store.name} — 단체주문` : "링크를 찾을 수 없음", robots: { index: false, follow: false } };
}

export default async function Page({ params }: Props) {
  const { token } = await params;
  if (!(await getOrderStore(token))) notFound();
  return <OrderScreen token={token} />;
}
