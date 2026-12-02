// 지점 단체주문의 공통 타입과 수량 계산 (화면·서버 공용)

export type OrderStatus = "pending" | "approved" | "rejected" | "canceled";

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = { pending: "승인 대기", approved: "승인", rejected: "반려", canceled: "취소" };

export type OrderItem = {
  id: number; product_id: string; product_name: string; product_code: string;
  color: string; size: string; requested: number; approved: number;
};

export type Order = {
  id: string; store_id: number; store_name: string; status: OrderStatus; memo: string; reason: string;
  created_at: string; decided_at: string | null; items: OrderItem[];
};

/** 지점 주문 화면에 보여줄 상품. 총 재고를 입력한 칸만 주문할 수 있다. */
export type BranchProduct = {
  id: string; name: string; code: string; image: string;
  limit: number; // 지점당 최대 수량. 0 은 제한 없음
  used: number; // 이 지점의 대기+승인 수량
  colors: { name: string; hex: string; sizes: { size: string; left: number | null; waiting: number }[] }[];
};

export type BranchOrderData = { storeName: string; open: boolean; products: BranchProduct[]; orders: Order[] };

export const variantKey = (productId: string, color: string, size: string) => JSON.stringify([productId, color, size]);

/** 컬러·사이즈별 점유(승인)와 대기 수량 */
export function sumByVariant(orders: Order[]) {
  const result = new Map<string, { approved: number; pending: number }>();
  for (const order of orders) {
    if (order.status !== "approved" && order.status !== "pending") continue;
    for (const item of order.items) {
      const key = variantKey(item.product_id, item.color, item.size);
      const sum = result.get(key) ?? { approved: 0, pending: 0 };
      if (order.status === "approved") sum.approved += item.approved;
      else sum.pending += item.requested;
      result.set(key, sum);
    }
  }
  return result;
}

export const orderQuantity = (order: Order, field: "requested" | "approved") => order.items.reduce((sum, item) => sum + item[field], 0);

export const formatOrderDate = (value: string) =>
  new Date(value).toLocaleString("ko-KR", { timeZone: "Asia/Seoul", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false });
