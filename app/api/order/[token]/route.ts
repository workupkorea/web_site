// 지점 단체주문 API. 로그인 없이 지점 전용 링크의 토큰으로 지점을 확인한다.
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase-server";
import { getUniformConfig } from "@/lib/uniform-server";
import { ORDER_TABLE_MISSING, getBranchProducts, getOrderStore, isMissingSchema } from "@/lib/uniform-order-server";

type Params = { params: Promise<{ token: string }> };

const MAX_ITEMS = 300;
const fail = (error: string, status: number) => NextResponse.json({ error }, { status });
const notFound = () => fail("링크를 찾을 수 없습니다.", 404);

/** DB 함수가 안내한 문장(P0001)은 그대로, 그 밖의 오류는 감춘다. */
function dbFail(error: { code?: string; message?: string }) {
  if (error.code === "P0001") return fail(error.message ?? "처리할 수 없습니다.", 409);
  if (isMissingSchema(error)) return fail(ORDER_TABLE_MISSING, 503);
  console.error("[order] 처리 실패:", error.message);
  return fail("처리하지 못했습니다. 잠시 후 다시 시도해 주세요.", 500);
}

export async function GET(_req: Request, { params }: Params) {
  const store = await getOrderStore((await params).token);
  if (!store) return notFound();
  const config = await getUniformConfig();
  try {
    const data = await getBranchProducts(config, store.id);
    return NextResponse.json({ storeName: store.name, open: config.ordersOpen, ...data }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return dbFail(error as { code?: string; message?: string });
  }
}

export async function POST(req: Request, { params }: Params) {
  const store = await getOrderStore((await params).token);
  if (!store) return notFound();
  const body = await req.json().catch(() => null);
  const requested: { productId: string; color: string; size: string; quantity: number }[] = Array.isArray(body?.items) ? body.items : [];
  if (requested.length === 0 || requested.length > MAX_ITEMS) return fail("주문할 수량을 확인해 주세요.", 400);
  const valid = requested.every((item) =>
    typeof item?.productId === "string" && typeof item.color === "string" && typeof item.size === "string" &&
    Number.isInteger(item.quantity) && item.quantity > 0 && item.quantity <= 100000);
  if (!valid) return fail("주문할 수량을 확인해 주세요.", 400);

  const config = await getUniformConfig();
  if (!config.ordersOpen) return fail("지금은 주문을 받지 않습니다.", 409);

  try {
    // 상품명·품번은 요청값을 믿지 않고 현재 상품에서 가져온다.
    const { products } = await getBranchProducts(config, store.id);
    const items = [];
    for (const item of requested) {
      const product = products.find((p) => p.id === item.productId);
      if (!product?.colors.some((c) => c.name === item.color && c.sizes.some((s) => s.size === item.size))) {
        return fail("주문할 수 없는 상품이 있습니다. 화면을 새로 열어 주세요.", 409);
      }
      items.push({ product_id: product.id, product_name: product.name, product_code: product.code, color: item.color, size: item.size, quantity: item.quantity });
    }
    const { error } = await createAdminClient().rpc("uniform_create_order", {
      p_store_id: store.id, p_memo: typeof body.memo === "string" ? body.memo : "", p_items: items,
    });
    if (error) return dbFail(error);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return dbFail(error as { code?: string; message?: string });
  }
}

/** 지점은 자기 지점의 승인 대기 주문만 취소할 수 있다. */
export async function DELETE(req: Request, { params }: Params) {
  const store = await getOrderStore((await params).token);
  if (!store) return notFound();
  const id = new URL(req.url).searchParams.get("id") ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(id)) return fail("주문을 찾을 수 없습니다.", 400);
  const { data, error } = await createAdminClient()
    .from("uniform_orders")
    .update({ status: "canceled", decided_at: new Date().toISOString(), decided_by: "지점" })
    .eq("id", id).eq("store_id", store.id).eq("status", "pending")
    .select("id");
  if (error) return dbFail(error);
  if (!data?.length) return fail("이미 처리된 주문은 취소할 수 없습니다.", 409);
  return NextResponse.json({ ok: true });
}
