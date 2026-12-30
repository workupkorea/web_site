import { NextResponse } from "next/server";
import { getArrivalProducts, type ArrivalProduct } from "@/lib/arrival";
import { isAdmin } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

// 원가·공급가·수량(입고/주문/판매/재고)·비율·마케팅 용도는 관리자 로그인일 때만 내려준다.
// 화면에서 숨기는 것만으로는 이 API 주소를 직접 열어 볼 수 있으므로 서버에서 뺀다.
const ADMIN_ONLY_FIELDS = [
  "costPrice", "supplyPrice", "quantity", "orderQuantity", "salesQuantity",
  "stockQuantity", "orderRate", "salesRate", "marketingUsage",
] as const;

function toPublicProduct(product: ArrivalProduct): ArrivalProduct {
  const publicProduct = { ...product };
  for (const field of ADMIN_ONLY_FIELDS) delete publicProduct[field];
  return publicProduct;
}

export async function GET() {
  const [products, admin] = await Promise.all([getArrivalProducts(), isAdmin()]);
  // 내부활용용(매장입고 아님)은 점주 화면에 노출하지 않는다.
  const visible = products.filter(p => !(p.note ?? "").includes("내부활용"));
  return NextResponse.json(admin ? visible : visible.map(toPublicProduct));
}
