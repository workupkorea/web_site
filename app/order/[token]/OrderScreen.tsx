"use client";

// 지점 단체주문 화면(결제 없음). 남은 수량을 보고 수량만 입력해 접수하고, 본사 승인 상태를 확인한다.
import { useCallback, useEffect, useState } from "react";
import styles from "./order.module.css";
import CommaInput from "@/components/CommaInput";
import { ikSrc } from "@/lib/imageSrc";
import { ORDER_STATUS_LABEL, formatOrderDate, orderQuantity, variantKey, type BranchOrderData } from "@/lib/uniform-order";

const number = (value: number) => value.toLocaleString("ko-KR");

const request = async (url: string, init?: RequestInit) => {
  const response = await fetch(url, { cache: "no-store", ...init });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.error ?? "처리하지 못했습니다. 잠시 후 다시 시도해 주세요.");
  return data;
};

export default function OrderScreen({ token }: { token: string }) {
  const api = `/api/order/${token}`;
  const [data, setData] = useState<BranchOrderData | null>(null);
  const [loadError, setLoadError] = useState("");
  const [tab, setTab] = useState<"order" | "history">("order");
  const [keyword, setKeyword] = useState("");
  const [quantities, setQuantities] = useState<Record<string, string>>({});
  const [memo, setMemo] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);

  const load = useCallback(async () => {
    setLoadError("");
    try {
      setData(await request(api));
    } catch (error) {
      setLoadError((error as Error).message);
    }
  }, [api]);

  useEffect(() => {
    load();
  }, [load]);

  if (loadError) {
    return (
      <main className={styles.page}>
        <p className={styles.state} role="alert">{loadError}</p>
        <button type="button" className={styles.secondary} onClick={load}>다시 불러오기</button>
      </main>
    );
  }
  if (!data) return <main className={styles.page}><p className={styles.state}>불러오는 중…</p></main>;

  // 입력한 칸을 상품 순서대로 모은다.
  const items = data.products.flatMap((product) => product.colors.flatMap((color) => color.sizes.flatMap((cell) => {
    const quantity = Number(quantities[variantKey(product.id, color.name, cell.size)] || 0);
    return quantity > 0 ? [{ productId: product.id, color: color.name, size: cell.size, quantity, left: cell.left ?? 0 }] : [];
  })));
  const total = items.reduce((sum, item) => sum + item.quantity, 0);
  const overStock = items.some((item) => item.quantity > item.left);
  const overLimit = data.products.some((product) =>
    product.limit > 0 && product.used + items.filter((i) => i.productId === product.id).reduce((sum, i) => sum + i.quantity, 0) > product.limit);

  const submit = async () => {
    if (!window.confirm(`${data.storeName}\n총 ${number(total)}벌을 주문할까요? 본사 승인 후 확정됩니다.`)) return;
    setBusy(true);
    setMessage(null);
    try {
      await request(api, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ memo, items: items.map((item) => ({ productId: item.productId, color: item.color, size: item.size, quantity: item.quantity })) }),
      });
      setQuantities({});
      setMemo("");
      setTab("history");
      setMessage({ text: "주문을 접수했습니다. 본사 승인 후 확정됩니다.", error: false });
      await load();
    } catch (error) {
      setMessage({ text: (error as Error).message, error: true });
      await load();
    } finally {
      setBusy(false);
    }
  };

  const cancel = async (id: string) => {
    if (!window.confirm("이 주문을 취소할까요?")) return;
    setBusy(true);
    setMessage(null);
    try {
      await request(`${api}?id=${id}`, { method: "DELETE" });
      setMessage({ text: "주문을 취소했습니다.", error: false });
    } catch (error) {
      setMessage({ text: (error as Error).message, error: true });
    } finally {
      await load();
      setBusy(false);
    }
  };

  const query = keyword.trim().toLowerCase();
  const products = data.products.filter((product) => !query || `${product.name} ${product.code}`.toLowerCase().includes(query));

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <div>
          <p>단체주문</p>
          <h1>{data.storeName}</h1>
        </div>
      </header>

      <div className={styles.tabs} role="tablist" aria-label="주문 화면">
        <button type="button" role="tab" aria-selected={tab === "order"} onClick={() => setTab("order")}>주문하기</button>
        <button type="button" role="tab" aria-selected={tab === "history"} onClick={() => setTab("history")}>내 주문 {data.orders.length}</button>
      </div>

      <p className={message?.error ? styles.error : styles.notice} role="status">{message?.text}</p>

      {tab === "order" ? (
        !data.open ? <p className={styles.state}>지금은 주문을 받지 않습니다.</p> : (
          <>
            <input className={styles.search} type="search" value={keyword} onChange={(event) => setKeyword(event.target.value)} placeholder="상품명·품번 찾기" aria-label="상품 찾기" />
            {products.length === 0 && <p className={styles.state}>주문할 수 있는 상품이 없습니다.</p>}
            <ul className={styles.products}>
              {products.map((product) => {
                const mine = items.filter((item) => item.productId === product.id).reduce((sum, item) => sum + item.quantity, 0);
                const exceeded = product.limit > 0 && product.used + mine > product.limit;
                return (
                  <li key={product.id}>
                    <div className={styles.product}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {product.image && <img src={ikSrc(product.image, 160)} alt="" loading="lazy" />}
                      <div>
                        <span>{product.code}</span>
                        <h2>{product.name}</h2>
                        {product.limit > 0 && (
                          <p className={exceeded ? styles.over : undefined}>지점당 {number(product.limit)}벌 · 신청·승인 {number(product.used)}벌{mine > 0 && ` · 이번 ${number(mine)}벌`}</p>
                        )}
                      </div>
                    </div>
                    {product.colors.map((color) => (
                      <fieldset key={color.name}>
                        <legend><i style={{ background: color.hex }} aria-hidden="true" />{color.name || "기본"}</legend>
                        <div className={styles.sizes}>
                          {color.sizes.map((cell) => {
                            const key = variantKey(product.id, color.name, cell.size);
                            const closed = cell.left === null || cell.left === 0;
                            const over = Number(quantities[key] || 0) > (cell.left ?? 0);
                            return (
                              <label key={cell.size}>
                                <b>{cell.size}</b>
                                <CommaInput
                                  value={quantities[key] ?? ""} disabled={closed} placeholder={closed ? "—" : "0"} data-over={over}
                                  aria-label={`${product.name} ${color.name || "기본"} ${cell.size} 주문 수량`}
                                  onChange={(digits) => setQuantities((prev) => ({ ...prev, [key]: digits }))}
                                />
                                <small className={over ? styles.over : undefined}>
                                  {cell.left === null ? "주문 불가" : cell.left === 0 ? "마감" : `남음 ${number(cell.left)}`}
                                  {cell.waiting > 0 && !closed && <em>대기 {number(cell.waiting)}</em>}
                                </small>
                              </label>
                            );
                          })}
                        </div>
                      </fieldset>
                    ))}
                  </li>
                );
              })}
            </ul>
            <div className={styles.bar}>
              <input value={memo} maxLength={500} onChange={(event) => setMemo(event.target.value)} placeholder="요청사항 (선택)" aria-label="요청사항" />
              <button type="button" disabled={busy || total === 0 || overStock || overLimit} onClick={submit}>
                {busy ? "접수 중…" : overStock ? "남은 수량을 넘었습니다" : overLimit ? "지점당 한도를 넘었습니다" : total === 0 ? "수량을 입력해 주세요" : `${number(total)}벌 주문하기`}
              </button>
            </div>
          </>
        )
      ) : data.orders.length === 0 ? (
        <p className={styles.state}>접수한 주문이 없습니다.</p>
      ) : (
        <ul className={styles.orders}>
          {data.orders.map((order) => (
            <li key={order.id}>
              <header>
                <b data-status={order.status}>{ORDER_STATUS_LABEL[order.status]}</b>
                <span>{formatOrderDate(order.created_at)} · 요청 {number(orderQuantity(order, "requested"))}벌{order.status === "approved" && ` · 승인 ${number(orderQuantity(order, "approved"))}벌`}</span>
                {order.status === "pending" && <button type="button" disabled={busy} onClick={() => cancel(order.id)}>주문 취소</button>}
              </header>
              {order.reason && <p className={styles.reason}>사유: {order.reason}</p>}
              <table>
                <thead><tr><th scope="col">상품</th><th scope="col">사이즈</th><th scope="col">요청</th><th scope="col">승인</th></tr></thead>
                <tbody>
                  {order.items.map((item) => (
                    <tr key={item.id}>
                      <td>{item.product_name}{item.color && ` / ${item.color}`}</td>
                      <td>{item.size}</td>
                      <td>{number(item.requested)}</td>
                      <td>{order.status === "approved" ? number(item.approved) : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {order.memo && <p className={styles.reason}>요청사항: {order.memo}</p>}
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
