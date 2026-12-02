"use client";

// 지점 주문: 접수 처리, 상품별 점유, 지점별 현황, 내려받기
import { Fragment, useCallback, useEffect, useState } from "react";
import type { TabProps } from "./UniformAdmin";
import styles from "./uniform-admin.module.css";
import { BUTTON, CommaInput, INPUT } from "./ui";
import { uniformStockQuantity } from "@/lib/uniform";
import {
  ORDER_STATUS_LABEL, formatOrderDate, orderQuantity, sumByVariant, variantKey,
  type Order, type OrderStatus,
} from "@/lib/uniform-order";

type Store = { id: number; name: string; token: string | null };
type Data = { ready: boolean; orders: Order[]; stores: Store[] };
type View = "pending" | "history" | "products" | "stores" | "links";

const number = (value: number) => value.toLocaleString("ko-KR");

const readJson = async (response: Response) => {
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new Error(body?.error ?? `요청에 실패했습니다. (${response.status})`);
  return body;
};

/** 엑셀에서 수식으로 실행되지 않게 하고 따옴표로 감싼다. */
const csvCell = (value: string | number) => {
  const text = String(value);
  return `"${(/^[=+\-@\t\r]/.test(text) ? `'${text}` : text).replace(/"/g, '""')}"`;
};

const orderUrl = (token: string) => `${window.location.origin}/order/${token}`;

function saveCsv(name: string, rows: (string | number)[][]) {
  const csv = rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `${name}_${new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Seoul" })}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

function downloadCsv(orders: Order[]) {
  const header = ["상태", "접수일시", "지점", "상품", "품번", "컬러", "사이즈", "요청", "승인"];
  const rows = orders.flatMap((order) => order.items.map((item) => [
    ORDER_STATUS_LABEL[order.status], formatOrderDate(order.created_at), order.store_name,
    item.product_name, item.product_code, item.color, item.size, item.requested, order.status === "approved" ? item.approved : 0,
  ]));
  saveCsv("지점주문", [header, ...rows]);
}

export default function OrdersTab({ config, catalog, update }: TabProps) {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [view, setView] = useState<View>("pending");

  const load = useCallback(async () => {
    setError("");
    try {
      setData(await fetch("/api/admin/uniform/orders", { cache: "no-store" }).then(readJson));
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const pending = data?.orders.filter((order) => order.status === "pending") ?? [];
  const views: { id: View; label: string }[] = [
    { id: "pending", label: `접수 대기 ${pending.length}` },
    { id: "history", label: "처리 내역" },
    { id: "products", label: "상품별 점유" },
    { id: "stores", label: "지점별 현황" },
    { id: "links", label: "지점 링크" },
  ];

  return (
    <>
      <div className={styles.productToolbar}>
        <label className="flex min-h-9 items-center gap-2 border-r border-slate-300 pr-3 text-sm font-bold text-slate-900" title="바꾼 뒤 저장해야 적용됩니다. 재고·한도는 상품·재고 탭에서 저장한 값을 씁니다.">
          <input type="checkbox" className="h-5 w-5" checked={config.ordersOpen} onChange={(event) => update({ ordersOpen: event.target.checked })} />
          지점 주문 받기
        </label>
        <div className="flex flex-wrap gap-1" role="group" aria-label="보기 선택">
          {views.map((item) => (
            <button type="button" key={item.id} aria-pressed={view === item.id} onClick={() => setView(item.id)} className={`${BUTTON} ${view === item.id ? "!border-slate-900 !bg-slate-900 !text-white" : ""}`}>
              {item.label}
            </button>
          ))}
        </div>
        <div className="ml-auto flex gap-2">
          <button type="button" className={BUTTON} onClick={load}>새로 고침</button>
          <button type="button" className={BUTTON} disabled={!data?.orders.length} onClick={() => data && downloadCsv(data.orders)}>엑셀(CSV) 내려받기</button>
        </div>
      </div>

      {error ? <p className="py-8 text-center text-sm text-red-600" role="alert">{error}</p>
        : !data ? <p className="py-8 text-center text-sm text-slate-500">불러오는 중…</p>
        : !data.ready ? (
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
            <p className="font-bold">데이터베이스 준비가 필요합니다.</p>
            <p className="mt-1">시스템 관리의 DB 상태 &gt; SQL 에디터에서 지점 주문용 SQL(migrate_add_uniform_orders)을 한 번 실행한 뒤 새로 고침해 주세요.</p>
          </div>
        )
        : view === "pending" ? <PendingList orders={pending} all={data.orders} config={config} onDone={load} />
        : view === "history" ? <History orders={data.orders.filter((order) => order.status !== "pending")} onDone={load} />
        : view === "products" ? <ByProduct orders={data.orders} config={config} catalog={catalog} />
        : view === "stores" ? <ByStore orders={data.orders} stores={data.stores} />
        : <Links stores={data.stores} />}
    </>
  );
}

async function decide(body: object, onDone: () => void) {
  try {
    await fetch("/api/admin/uniform/orders", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then(readJson);
  } catch (e) {
    window.alert((e as Error).message);
  }
  onDone();
}

function PendingList({ orders, all, config, onDone }: { orders: Order[]; all: Order[]; config: TabProps["config"]; onDone: () => void }) {
  if (orders.length === 0) return <p className="py-10 text-center text-sm text-slate-500">승인을 기다리는 주문이 없습니다.</p>;
  const sums = sumByVariant(all);
  /** 저장 전 재고를 보고 있을 수 있어, 최종 확인은 서버가 한다. */
  const leftOf = (productId: string, color: string, size: string) => {
    const pick = config.products.find((p) => p.id === productId);
    const total = pick ? uniformStockQuantity(pick, color, size) : null;
    return Math.max(0, (total ?? 0) - (sums.get(variantKey(productId, color, size))?.approved ?? 0));
  };
  // 먼저 접수한 주문부터
  return <ul className="space-y-2">{[...orders].reverse().map((order) => <PendingOrder key={order.id} order={order} leftOf={leftOf} onDone={onDone} />)}</ul>;
}

function PendingOrder({ order, leftOf, onDone }: { order: Order; leftOf: (productId: string, color: string, size: string) => number; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const [edited, setEdited] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState(false);
  // 고치지 않은 칸은 요청 수량과 남은 수량 중 작은 값
  const valueOf = (item: Order["items"][number]) => edited[item.id] ?? String(Math.min(item.requested, leftOf(item.product_id, item.color, item.size)));
  const total = order.items.reduce((sum, item) => sum + Number(valueOf(item) || 0), 0);

  const run = async (body: object) => {
    setBusy(true);
    await decide({ id: order.id, ...body }, onDone);
    setBusy(false);
  };
  const reject = () => {
    const reason = window.prompt(`${order.store_name} 주문을 반려합니다. 지점에 보여줄 사유를 적어 주세요(선택).`, "");
    if (reason !== null) run({ action: "reject", reason });
  };

  return (
    <li className="rounded-lg border border-slate-300 bg-white">
      <button type="button" className="flex min-h-11 w-full flex-wrap items-center gap-3 px-3 py-2 text-left text-sm" aria-expanded={open} onClick={() => setOpen(!open)}>
        <b className="text-slate-900">{order.store_name}</b>
        <span className="text-slate-500">{formatOrderDate(order.created_at)} · {order.items.length}품목 · 요청 {number(orderQuantity(order, "requested"))}벌</span>
        {order.memo && <span className="min-w-0 flex-1 truncate text-xs text-slate-500">{order.memo}</span>}
        <span className="ml-auto text-xs font-bold text-blue-700">{open ? "접기" : "열기"}</span>
      </button>
      {open && (
        <div className="border-t border-slate-200 p-3">
          {order.memo && <p className="mb-2 text-xs text-slate-600">요청사항: {order.memo}</p>}
          <div className="overflow-x-auto">
            <table className={styles.reportTable}>
              <thead><tr><th>상품</th><th>컬러</th><th>사이즈</th><th>요청</th><th>남은 수량</th><th>승인 수량</th></tr></thead>
              <tbody>
                {order.items.map((item) => {
                  const left = leftOf(item.product_id, item.color, item.size);
                  return (
                    <tr key={item.id}>
                      <td>{item.product_name}</td><td>{item.color || "기본"}</td><td>{item.size}</td><td>{number(item.requested)}</td>
                      <td className={left < item.requested ? styles.danger : undefined}>{number(left)}</td>
                      <td>
                        <CommaInput className={`${INPUT} !w-24 text-center`} value={valueOf(item)} aria-label={`${item.product_name} ${item.size} 승인 수량`} onChange={(digits) => setEdited((prev) => ({ ...prev, [item.id]: digits }))} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="mt-3 flex justify-end gap-2">
            <button type="button" className={`${BUTTON} text-red-600`} disabled={busy} onClick={reject}>반려</button>
            <button
              type="button" className={`${BUTTON} !border-blue-700 !bg-blue-700 !text-white`} disabled={busy || total === 0}
              onClick={() => window.confirm(`${order.store_name}에 ${number(total)}벌을 승인할까요?`) && run({ action: "approve", approved: Object.fromEntries(order.items.map((item) => [item.id, Number(valueOf(item) || 0)])) })}
            >
              {number(total)}벌 승인
            </button>
          </div>
        </div>
      )}
    </li>
  );
}

const STATUS_BADGE: Record<OrderStatus, string> = {
  pending: "bg-amber-100 text-amber-800",
  approved: "bg-emerald-100 text-emerald-800",
  rejected: "bg-red-100 text-red-800",
  canceled: "bg-slate-200 text-slate-700",
};

/** 처리한 주문을 한 줄씩 표로 보여주고, 줄을 누르면 상품·사이즈별 요청 → 승인 수량이 펼쳐진다. */
function History({ orders, onDone }: { orders: Order[]; onDone: () => void }) {
  const [status, setStatus] = useState<OrderStatus | "all">("all");
  const [keyword, setKeyword] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const options: (OrderStatus | "all")[] = ["all", "approved", "rejected", "canceled"];
  const shown = orders.filter((order) => (status === "all" || order.status === status) && order.store_name.includes(keyword.trim()));

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <input className={`${INPUT} !w-56`} type="search" value={keyword} onChange={(event) => setKeyword(event.target.value)} placeholder="지점명 찾기" aria-label="지점 찾기" />
        <div className="flex flex-wrap gap-1" role="group" aria-label="처리 상태">
          {options.map((option) => (
            <button type="button" key={option} aria-pressed={status === option} onClick={() => setStatus(option)} className={`${BUTTON} ${status === option ? "!border-slate-900 !bg-slate-900 !text-white" : ""}`}>
              {option === "all" ? "전체" : ORDER_STATUS_LABEL[option]} {orders.filter((order) => option === "all" || order.status === option).length}
            </button>
          ))}
        </div>
      </div>

      <div className={styles.report}>
        <table className={styles.reportTable}>
          <colgroup><col className={styles.colStatus} /><col className={styles.colStore} /><col className={styles.colDate} /><col className={styles.colDate} /><col className={styles.colQty} /><col className={styles.colQty} /><col /><col className={styles.colToggle} /></colgroup>
          <thead><tr><th>상태</th><th className="!text-left">지점</th><th>접수</th><th>처리</th><th>요청</th><th>승인</th><th className="!text-left">사유·요청사항</th><th></th></tr></thead>
          {shown.map((order) => {
            const expanded = open === order.id;
            const approved = order.status === "approved";
            const note = [order.reason && `사유 ${order.reason}`, order.memo].filter(Boolean).join(" · ");
            // 같은 상품·컬러의 사이즈를 한 줄로 묶는다.
            const groups = new Map<string, { name: string; code: string; color: string; sizes: Order["items"] }>();
            for (const item of order.items) {
              const key = `${item.product_id}|${item.color}`;
              const group = groups.get(key) ?? { name: item.product_name, code: item.product_code, color: item.color, sizes: [] };
              group.sizes.push(item);
              groups.set(key, group);
            }
            return (
              <tbody key={order.id} className={styles.accordion} data-open={expanded}>
                <tr onClick={() => setOpen(expanded ? null : order.id)}>
                  <td><span className={`rounded px-2 py-0.5 text-xs font-bold ${STATUS_BADGE[order.status]}`}>{ORDER_STATUS_LABEL[order.status]}</span></td>
                  <th scope="row">
                    <button type="button" className="min-h-9 w-full text-left font-semibold md:min-h-0" aria-expanded={expanded} aria-controls={`order-${order.id}`} onClick={(event) => { event.stopPropagation(); setOpen(expanded ? null : order.id); }}>
                      {order.store_name}
                    </button>
                  </th>
                  <td>{formatOrderDate(order.created_at)}</td>
                  <td>{order.decided_at ? formatOrderDate(order.decided_at) : "—"}</td>
                  <td>{number(orderQuantity(order, "requested"))}</td>
                  <td className={approved ? "font-bold !text-emerald-700" : ""}>{approved ? number(orderQuantity(order, "approved")) : "—"}</td>
                  <td className="max-w-0 truncate !text-left text-xs text-slate-500" title={note}>{note}</td>
                  <td className="text-xs font-bold text-blue-700">{expanded ? "접기" : "열기"}</td>
                </tr>
                {expanded && (
                  <tr id={`order-${order.id}`} className={styles.accordionBody}>
                    <td colSpan={8}>
                      <table className={styles.reportTable}>
                        <thead><tr><th className="!text-left">상품</th><th className="!text-left">컬러</th><th className="!text-left">사이즈별 수량{approved ? " (요청 → 승인)" : " (요청)"}</th></tr></thead>
                        <tbody>
                          {[...groups.values()].map((group) => (
                            <tr key={`${group.name}|${group.color}`}>
                              <td className="!text-left">{group.name}<span className="ml-2 text-xs text-slate-500">{group.code}</span></td>
                              <td className="!text-left">{group.color || "기본"}</td>
                              <td className="!text-left">
                                <span className="flex flex-wrap gap-1">
                                  {group.sizes.map((item) => (
                                    <span key={item.id} className="rounded border border-slate-200 bg-white px-2 py-0.5 text-xs tabular-nums">
                                      <b className="mr-1 text-slate-500">{item.size}</b>
                                      {approved && item.approved !== item.requested
                                        ? <><s className="text-slate-400">{number(item.requested)}</s> <b className="text-emerald-700">{number(item.approved)}</b></>
                                        : <b>{number(approved ? item.approved : item.requested)}</b>}
                                    </span>
                                  ))}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      {(order.reason || order.memo) && (
                        <p className="mt-2 text-xs text-slate-600">
                          {order.reason && <span className="mr-3 font-semibold text-red-700">사유 {order.reason}</span>}
                          {order.memo && <span>요청사항 {order.memo}</span>}
                        </p>
                      )}
                      {approved && (
                        <div className="mt-2 flex justify-end">
                          <button
                            type="button" className={`${BUTTON} text-red-600`}
                            onClick={() => window.confirm(`${order.store_name}의 승인을 취소할까요? 점유한 수량이 남은 재고로 돌아옵니다.`) && decide({ id: order.id, action: "cancel" }, onDone)}
                          >
                            승인 취소
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                )}
              </tbody>
            );
          })}
        </table>
        {shown.length === 0 && <p className="py-8 text-center text-sm text-slate-500">처리한 주문이 없습니다.</p>}
      </div>
    </>
  );
}

function ByProduct({ orders, config, catalog }: { orders: Order[]; config: TabProps["config"]; catalog: TabProps["catalog"] }) {
  const [keyword, setKeyword] = useState("");
  const [open, setOpen] = useState<string>("");
  const sums = sumByVariant(orders);
  const query = keyword.trim().toLowerCase();
  const rows = config.products.flatMap((pick) => {
    const item = catalog.find((c) => c.id === pick.id);
    if (!item || (query && !`${item.name} ${pick.code}`.toLowerCase().includes(query))) return [];
    return (item.colors.length ? item.colors : [{ name: "", hex: "" }]).map((color) => ({ pick, name: item.name, color: color.name, sizes: item.sizes.length ? item.sizes : ["FREE"] }));
  });

  return (
    <>
      <input className={`${INPUT} !w-64`} type="search" value={keyword} onChange={(event) => setKeyword(event.target.value)} placeholder="상품명·품번 찾기" aria-label="상품 찾기" />
      {rows.map(({ pick, name, color, sizes }) => {
        const key = `${pick.id}|${color}`;
        const cells = sizes.map((size) => ({ size, total: uniformStockQuantity(pick, color, size), ...(sums.get(variantKey(pick.id, color, size)) ?? { approved: 0, pending: 0 }) }));
        // 이 상품·컬러를 가져갔거나 신청한 지점
        const byStore = new Map<string, Record<string, { approved: number; pending: number }>>();
        for (const order of orders) {
          if (order.status !== "approved" && order.status !== "pending") continue;
          for (const item of order.items) {
            if (item.product_id !== pick.id || item.color !== color) continue;
            const store = byStore.get(order.store_name) ?? {};
            const value = (store[item.size] ??= { approved: 0, pending: 0 });
            if (order.status === "approved") value.approved += item.approved;
            else value.pending += item.requested;
            byStore.set(order.store_name, store);
          }
        }
        const lines: { label: string; of: (cell: (typeof cells)[number]) => number | null }[] = [
          { label: "총 재고", of: (cell) => cell.total },
          { label: "점유 (승인)", of: (cell) => cell.approved },
          { label: "승인 대기", of: (cell) => cell.pending },
          { label: "남은 수량", of: (cell) => (cell.total === null ? null : cell.total - cell.approved) },
        ];
        return (
          <section key={key} className="rounded-lg border border-slate-300 bg-white">
            <div className="flex flex-wrap items-center gap-2 px-3 py-2">
              <h3 className="text-sm font-bold text-slate-900">{name} · {color || "기본"}</h3>
              <span className="text-xs text-slate-500">{pick.code}</span>
              <button type="button" className={`${BUTTON} ml-auto`} disabled={byStore.size === 0} aria-expanded={open === key} onClick={() => setOpen(open === key ? "" : key)}>
                지점 {byStore.size}곳 {open === key ? "접기" : "보기"}
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className={styles.reportTable}>
                <thead><tr><th>구분</th>{cells.map((cell) => <th key={cell.size}>{cell.size}</th>)}<th>합계</th></tr></thead>
                <tbody>
                  {lines.map((line) => (
                    <tr key={line.label}>
                      <th scope="row">{line.label}</th>
                      {cells.map((cell) => {
                        const value = line.of(cell);
                        return <td key={cell.size} className={line.label === "남은 수량" && value !== null && value <= 0 ? styles.danger : undefined}>{value === null ? "—" : number(value)}</td>;
                      })}
                      <td><b>{number(cells.reduce((sum, cell) => sum + (line.of(cell) ?? 0), 0))}</b></td>
                    </tr>
                  ))}
                  {open === key && [...byStore].map(([store, values]) => (
                    <tr key={store}>
                      <th scope="row" className="!font-normal">ㄴ {store}</th>
                      {cells.map((cell) => {
                        const value = values[cell.size];
                        return (
                          <td key={cell.size}>
                            {value?.approved ? number(value.approved) : ""}
                            {value?.pending ? <span className="text-amber-700"> (대기 {number(value.pending)})</span> : ""}
                            {!value?.approved && !value?.pending && "—"}
                          </td>
                        );
                      })}
                      <td>{number(Object.values(values).reduce((sum, value) => sum + value.approved, 0))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        );
      })}
      {rows.length === 0 && <p className="py-8 text-center text-sm text-slate-500">표시할 상품이 없습니다.</p>}
    </>
  );
}

function ByStore({ orders, stores }: { orders: Order[]; stores: { id: number; name: string }[] }) {
  const [keyword, setKeyword] = useState("");
  const [open, setOpen] = useState<number | null>(null);
  const rows = stores.map((store) => {
    const mine = orders.filter((order) => order.store_id === store.id && (order.status === "approved" || order.status === "pending"));
    return {
      ...store, mine,
      approved: mine.filter((o) => o.status === "approved").reduce((sum, o) => sum + orderQuantity(o, "approved"), 0),
      pending: mine.filter((o) => o.status === "pending").reduce((sum, o) => sum + orderQuantity(o, "requested"), 0),
    };
  });
  // 주문(대기·승인)이 있는 지점만 보여준다.
  const ordered = rows.filter((row) => row.mine.length > 0);
  const shown = ordered
    .filter((row) => row.name.includes(keyword.trim()))
    .sort((a, b) => b.approved + b.pending - (a.approved + a.pending) || a.name.localeCompare(b.name, "ko"));

  return (
    <>
      <div className="flex flex-wrap gap-2">
        <input className={`${INPUT} !w-56`} type="search" value={keyword} onChange={(event) => setKeyword(event.target.value)} placeholder="지점명 찾기" aria-label="지점 찾기" />
        <span className="flex min-h-9 items-center text-sm font-semibold text-slate-700">주문한 지점 {ordered.length}곳</span>
      </div>
      <div className={styles.report}>
        <table className={styles.reportTable}>
          <thead><tr><th>지점</th><th>점유 (승인)</th><th>승인 대기</th><th></th></tr></thead>
          <tbody>
            {shown.map((row) => (
              <Fragment key={row.id}>
                <tr>
                  <th scope="row">{row.name}</th>
                  <td>{number(row.approved)}</td>
                  <td>{number(row.pending)}</td>
                  <td><button type="button" className={BUTTON} aria-expanded={open === row.id} onClick={() => setOpen(open === row.id ? null : row.id)}>{open === row.id ? "접기" : "내역"}</button></td>
                </tr>
                {open === row.id && row.mine.flatMap((order) => order.items.map((item) => (
                  <tr key={item.id} className="bg-slate-50">
                    <td className="!text-left">ㄴ {item.product_name} · {item.color || "기본"} · {item.size}</td>
                    <td>{order.status === "approved" ? number(item.approved) : "—"}</td>
                    <td>{order.status === "pending" ? number(item.requested) : "—"}</td>
                    <td className="text-xs text-slate-500">{formatOrderDate(order.created_at)}</td>
                  </tr>
                )))}
              </Fragment>
            ))}
          </tbody>
        </table>
        {shown.length === 0 && <p className="py-8 text-center text-sm text-slate-500">주문한 지점이 없습니다.</p>}
      </div>
    </>
  );
}

/** 지점별 주문 주소. 토큰은 매장 목록의 지점 전용 링크를 그대로 쓰며, 발급·재발급은 매장 관리에서 한다. */
function Links({ stores }: { stores: Store[] }) {
  const [keyword, setKeyword] = useState("");
  const [copied, setCopied] = useState<number | null>(null);
  const issued = stores.filter((store) => store.token);
  const shown = stores.filter((store) => store.name.includes(keyword.trim()));

  const copy = async (store: Store) => {
    try {
      await navigator.clipboard.writeText(orderUrl(store.token!));
      setCopied(store.id);
    } catch {
      window.prompt("아래 주소를 복사해 주세요.", orderUrl(store.token!));
    }
  };

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <input className={`${INPUT} !w-56`} type="search" value={keyword} onChange={(event) => setKeyword(event.target.value)} placeholder="지점명 찾기" aria-label="지점 찾기" />
        <button
          type="button" className={BUTTON} disabled={issued.length === 0}
          onClick={() => saveCsv("지점주문링크", [["지점", "주문 링크"], ...issued.map((s) => [s.name, orderUrl(s.token!)])])}
        >
          링크 목록 내려받기
        </button>
        <span className="text-xs text-slate-500">링크를 가진 사람은 그 지점으로 주문할 수 있습니다. 해당 지점에만 전달해 주세요.</span>
      </div>
      <div className={styles.report}>
        <table className={styles.reportTable}>
          <thead><tr><th>지점</th><th>주문 링크</th><th></th></tr></thead>
          <tbody>
            {shown.map((store) => (
              <tr key={store.id}>
                <th scope="row">{store.name}</th>
                <td className="!text-left text-slate-500">{store.token ? `/order/${store.token.slice(0, 4)}…` : "매장 관리에서 링크를 발급해 주세요"}</td>
                <td>{store.token && <button type="button" className={BUTTON} onClick={() => copy(store)}>{copied === store.id ? "복사됨" : "복사"}</button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
