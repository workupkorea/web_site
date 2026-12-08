"use client";
// 내부 공유용 엑셀 — W주문 값을 기본으로 채우고, 포함 SKU·입수량·출고지점·총입고수량을 고친 뒤 내려받는다.
import { useEffect, useState } from "react";
import type { WjumunItem } from "@/lib/wjumun-sync";
import { buildShareSheet } from "@/lib/pass-share-excel";

export type ShareNotice = { id: string; name: string; storeCount: number };

type Sku = WjumunItem & { checked: boolean; qtyInput: string; manual?: boolean };
type Block = {
  id: string;
  title: string;
  query: string;
  storeCount: string;
  arrivalQty: string;
  consignment: boolean;
  maker: string; // W주문 제조사명 — 사입/위탁 판단 근거로 화면에 보여준다
  skus: Sku[];
  loading: boolean;
  error: string;
};

// W주문 제조사명에 [사입]이 있거나 본사 센터면 사입, 그 밖의 업체명은 위탁으로 기본 선택한다.
const isConsignment = (maker: string) => !!maker && !/\[사입\]|워크업본사/.test(maker);
// 공지명에 품번(예: BA6WUGAH100)이 있으면 품번으로, 없으면 공지명으로 검색한다.
const PRODUCT_CODE = /[A-Z]{2}\d[A-Z]{3,5}\d{3}/;
const toNumber = (s: string) => Number(s.replace(/[^0-9]/g, "")) || 0;
// W주문에 없는 상품(등록 전 신상품 등)을 직접 적는 행.
const MANUAL_FIELDS = [
  ["name", "상품명"],
  ["barcode", "바코드"],
  ["cost", "매입가"],
  ["supply", "공급가"],
  ["price", "판매가"],
] as const;
const emptySku = (name: string): Sku => ({
  name, barcode: "", tagCode: "", posCode: "", qty: "", cost: 0, supply: 0, price: 0, stock: null, imageUrl: "", adminUrl: "",
  checked: true, qtyInput: "", manual: true,
});
const input = "h-11 min-w-0 border border-[var(--admin-line)] bg-white px-2 text-[13px] focus-visible:outline-2 focus-visible:outline-[var(--admin-accent)] md:h-8";
const button = "h-11 whitespace-nowrap border border-[var(--admin-line)] bg-white px-3 text-[12px] font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50 md:h-8";
// 상품 행: 모바일은 2열로 접히고, 데스크톱은 표처럼 한 줄에 맞춘다.
const columns = "grid grid-cols-2 items-center gap-2 md:grid-cols-[minmax(0,1fr)_104px_64px_96px_80px] md:gap-3";

export default function ShareExcelModal({ date, notices, onClose }: { date: string; notices: ShareNotice[]; onClose: () => void }) {
  const [blocks, setBlocks] = useState<Block[]>(() =>
    notices.map((n) => ({
      id: n.id,
      title: n.name,
      query: n.name.match(PRODUCT_CODE)?.[0] ?? n.name.slice(0, 60),
      storeCount: String(n.storeCount),
      arrivalQty: "",
      consignment: false,
      maker: "",
      skus: [],
      loading: true,
      error: "",
    }))
  );
  const [downloading, setDownloading] = useState(false);
  const [openIds, setOpenIds] = useState<string[]>(() => notices.map((n) => n.id));
  const toggle = (id: string) => setOpenIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const patch = (id: string, change: Partial<Block>) => setBlocks((prev) => prev.map((b) => (b.id === id ? { ...b, ...change } : b)));
  const patchSku = (id: string, index: number, change: Partial<Sku>) =>
    setBlocks((prev) => prev.map((b) => (b.id === id ? { ...b, skus: b.skus.map((s, i) => (i === index ? { ...s, ...change } : s)) } : b)));

  // 입고 스케쥴의 입고수량 — 조회한 품번(it_tag_code 앞 11자)과 일치하는 행을 합산해 기본값으로 쓴다.
  const arrivalTotals = async (): Promise<Map<string, number>> => {
    const totals = new Map<string, number>();
    try {
      const res = await fetch("/api/admin/arrival");
      for (const p of (await res.json()) as { productCode: string; quantity: number }[]) {
        totals.set(p.productCode, (totals.get(p.productCode) ?? 0) + (Number(p.quantity) || 0));
      }
    } catch {
      // 입고수량은 직접 입력할 수 있으므로 실패해도 진행한다.
    }
    return totals;
  };

  const search = async (id: string, query: string, totals: Map<string, number>) => {
    patch(id, { loading: true, error: "" });
    try {
      const res = await fetch(`/api/admin/wjumun/item?name=${encodeURIComponent(query.trim())}&maker=1`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "조회에 실패했습니다.");
      const items = data.items as WjumunItem[];
      const codes = [...new Set(items.map((i) => i.tagCode.slice(0, 11)))];
      const arrival = codes.reduce((a, c) => a + (totals.get(c) ?? 0), 0);
      // 다시 조회해도 직접 입력한 행과 입고수량은 지우지 않는다.
      setBlocks((prev) =>
        prev.map((b) =>
          b.id !== id
            ? b
            : {
                ...b,
                skus: [...items.map((i) => ({ ...i, checked: true, qtyInput: String(toNumber(i.qty)) })), ...b.skus.filter((s) => s.manual)],
                arrivalQty: arrival > 0 ? String(arrival) : b.arrivalQty,
                maker: data.maker ?? "",
                consignment: data.maker ? isConsignment(data.maker) : b.consignment,
                error: items.length ? "" : "W주문에서 찾지 못했습니다. 검색어를 바꾸거나 아래에서 직접 추가해 주세요.",
                loading: false,
              }
        )
      );
    } catch (e) {
      const message = e instanceof Error ? e.message : "조회에 실패했습니다.";
      setBlocks((prev) => prev.map((b) => (b.id === id ? { ...b, error: message, skus: b.skus.filter((s) => s.manual), loading: false } : b)));
    }
  };

  useEffect(() => {
    // W주문 로그인 부담을 줄이려고 한 건씩 순서대로 조회한다.
    (async () => {
      const totals = await arrivalTotals();
      for (const b of blocks) await search(b.id, b.query, totals);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const ready = blocks.filter((b) => b.skus.some((s) => s.checked));
  const busy = blocks.some((b) => b.loading);
  const loadingCount = blocks.filter((b) => b.loading).length;
  const missing = blocks.filter((b) => !b.loading && !b.skus.some((s) => s.checked)).length;
  const noArrival = ready.filter((b) => !b.consignment && !toNumber(b.arrivalQty)).length;

  const download = async () => {
    setDownloading(true);
    try {
      const ExcelJS = (await import("exceljs")).default;
      const wb = new ExcelJS.Workbook();
      buildShareSheet(
        wb,
        ready.map((b) => ({
          title: b.title,
          storeCount: toNumber(b.storeCount),
          arrivalQty: toNumber(b.arrivalQty),
          consignment: b.consignment,
          skus: b.skus
            .filter((s) => s.checked)
            .map((s) => ({ barcode: s.barcode, name: s.name, supply: s.supply, price: s.price, cost: s.cost, qty: toNumber(s.qtyInput) })),
        })),
        date
      );
      const url = URL.createObjectURL(new Blob([await wb.xlsx.writeBuffer()]));
      const a = document.createElement("a");
      a.href = url;
      a.download = `출고현황_${date}.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-2" role="dialog" aria-modal="true" aria-label="공유용 엑셀">
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col bg-white">
        <div className="flex items-center justify-between border-b border-[var(--admin-line)] px-4 py-2">
          <h2 className="text-sm font-bold text-gray-900">
            공유용 엑셀 · {date} <span className="font-normal text-gray-500">상품 {blocks.length}개</span>
          </h2>
          <button type="button" onClick={onClose} className="min-h-11 px-3 text-[13px] text-gray-500">닫기</button>
        </div>

        <div className="flex-1 overflow-y-auto">
          <div className={`${columns} sticky top-0 z-10 hidden border-b border-[var(--admin-line)] bg-gray-50 px-4 py-2 text-[12px] font-semibold text-gray-500 md:grid`}>
            <span>상품</span>
            <span className="text-center">구분</span>
            <span className="text-right">출고지점</span>
            <span className="text-right">총입고수량</span>
            <span className="text-center">SKU</span>
          </div>

          {blocks.map((b) => {
            const open = openIds.includes(b.id);
            const checked = b.skus.filter((s) => s.checked).length;
            return (
              <section key={b.id} className="border-b border-[var(--admin-line)]">
                <div className={`${columns} px-4 py-2`}>
                  <div className="col-span-2 min-w-0 md:col-span-1">
                    <p className="break-words text-[13px] font-semibold leading-snug text-gray-900">{b.title}</p>
                    <p className={`truncate text-[11px] ${b.error ? "text-red-600" : "text-gray-400"}`}>
                      {b.loading ? "W주문 조회 중..." : b.error ? "W주문에서 확인 필요" : b.maker}
                    </p>
                  </div>
                  <div className="grid grid-cols-2 border border-[var(--admin-line)]" role="group" aria-label={`${b.title} 거래 구분`}>
                    {([[false, "사입"], [true, "위탁"]] as const).map(([value, label]) => (
                      <button
                        key={label}
                        type="button"
                        aria-pressed={b.consignment === value}
                        onClick={() => patch(b.id, { consignment: value })}
                        className={`h-11 text-[12px] font-semibold md:h-[30px] ${b.consignment === value ? "bg-[#303236] text-white" : "bg-white text-gray-500"}`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <label className="flex items-center gap-1 text-[11px] text-gray-500">
                    <span className="whitespace-nowrap md:sr-only">출고지점</span>
                    <input className={`${input} w-full text-right`} inputMode="numeric" value={b.storeCount} onChange={(e) => patch(b.id, { storeCount: e.target.value })} />
                  </label>
                  {b.consignment ? (
                    <span className="text-right text-[12px] text-gray-400">위탁 동일</span>
                  ) : (
                    <label className="flex items-center gap-1 text-[11px] text-gray-500">
                      <span className="whitespace-nowrap md:sr-only">총입고수량</span>
                      <input
                        className={`${input} w-full text-right placeholder:text-amber-600 ${!b.loading && !toNumber(b.arrivalQty) ? "border-amber-400 bg-amber-50" : ""}`}
                        inputMode="numeric"
                        placeholder="입력필요"
                        value={b.arrivalQty}
                        onChange={(e) => patch(b.id, { arrivalQty: e.target.value })}
                      />
                    </label>
                  )}
                  <button type="button" aria-expanded={open} onClick={() => toggle(b.id)} className={`${button} ${!b.loading && !checked ? "border-red-300 text-red-600" : ""}`}>
                    {open ? "접기" : checked ? `${checked}개 보기` : "입력하기"}
                  </button>
                </div>

                {open && (
                  <div className="bg-gray-50 px-4 py-3">
                    <form
                      className="flex flex-wrap gap-2"
                      onSubmit={async (e) => {
                        e.preventDefault();
                        await search(b.id, b.query, await arrivalTotals());
                      }}
                    >
                      <input className={`${input} w-full sm:w-72`} aria-label="W주문 검색어" value={b.query} onChange={(e) => patch(b.id, { query: e.target.value })} />
                      <button type="submit" disabled={b.loading} className={button}>{b.loading ? "조회 중..." : "다시 조회"}</button>
                      <button type="button" onClick={() => patch(b.id, { skus: [...b.skus, emptySku(b.title)] })} className={button}>SKU 직접 추가</button>
                    </form>
                    {b.error && <p className="mt-2 text-[12px] text-red-600">{b.error}</p>}

                    {b.skus.length > 0 && (
                      <ul className="mt-2 divide-y divide-gray-100 border border-[var(--admin-line)] bg-white">
                        {b.skus.map((s, i) => s.manual ? (
                          <li key={`manual-${i}`} className="flex flex-wrap items-end gap-2 px-2 py-2">
                            <input type="checkbox" className="mb-3.5 md:mb-2.5" aria-label="직접 입력한 SKU 포함" checked={s.checked} onChange={(e) => patchSku(b.id, i, { checked: e.target.checked })} />
                            {MANUAL_FIELDS.map(([key, label]) => (
                              <label key={key} className={`flex flex-col text-[11px] text-gray-500 ${key === "name" ? "min-w-[180px] flex-1" : key === "barcode" ? "w-36" : "w-20"}`}>
                                {label}
                                <input
                                  className={input}
                                  inputMode={key === "name" ? "text" : "numeric"}
                                  value={s[key] || ""}
                                  onChange={(e) => patchSku(b.id, i, { [key]: key === "name" || key === "barcode" ? e.target.value : toNumber(e.target.value) })}
                                />
                              </label>
                            ))}
                            <label className="flex w-16 flex-col text-[11px] text-gray-500">
                              입수량
                              <input className={`${input} text-right`} inputMode="numeric" value={s.qtyInput} onChange={(e) => patchSku(b.id, i, { qtyInput: e.target.value })} />
                            </label>
                          </li>
                        ) : (
                          <li key={`${s.barcode}-${i}`} className="flex items-center gap-3 px-2 py-0.5">
                            <label className="flex min-h-11 min-w-0 flex-1 items-center gap-2 text-[12px] md:min-h-8">
                              <input type="checkbox" checked={s.checked} onChange={(e) => patchSku(b.id, i, { checked: e.target.checked })} />
                              <span className={`break-words ${s.checked ? "text-gray-800" : "text-gray-400 line-through"}`}>{s.name}</span>
                            </label>
                            <span className="hidden w-24 text-right text-[12px] tabular-nums text-gray-400 sm:block">매입 {s.cost.toLocaleString("ko-KR")}</span>
                            <label className="flex items-center gap-1 text-[11px] text-gray-500">
                              입수량
                              <input className={`${input} w-14 text-right`} inputMode="numeric" value={s.qtyInput} onChange={(e) => patchSku(b.id, i, { qtyInput: e.target.value })} />
                            </label>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </section>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--admin-line)] px-4 py-3">
          <p className="text-[12px] text-gray-500" role="status">
            {loadingCount > 0 ? (
              `W주문 조회 중 ${blocks.length - loadingCount}/${blocks.length}`
            ) : (
              <>
                {missing > 0 && <span className="mr-3 text-red-600">조회 안 된 상품 {missing}개 (파일에서 빠짐)</span>}
                {noArrival > 0 ? <span className="text-amber-600">총입고수량 입력필요 {noArrival}개</span> : "총입고수량은 입고 스케쥴 값입니다."}
              </>
            )}
          </p>
          <button
            type="button"
            onClick={download}
            disabled={busy || downloading || ready.length === 0}
            className="h-11 w-full bg-[var(--admin-accent)] px-6 text-[13px] font-semibold text-white disabled:opacity-50 sm:w-auto md:h-9"
          >
            {downloading ? "만드는 중..." : `엑셀 다운로드 (${ready.length}개 상품)`}
          </button>
        </div>
      </div>
    </div>
  );
}
