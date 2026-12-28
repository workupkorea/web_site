"use client";

// 지난 시즌 보관본 — 시트 연결을 끊은 시즌의 입고 자료를 읽기 전용으로 본다.
import { useEffect, useMemo, useState, type ReactNode } from "react";
import type { ArrivalProduct } from "@/lib/arrival";

const num = (v?: number) => (v == null ? "-" : v.toLocaleString("ko-KR"));
const HEADS = ["사진", "브랜드", "상품명 / 코드", "컬러", "사이즈", "입고일", "상태", "입고", "주문", "판매", "재고", "가격", "비고"];

export default function SeasonSnapshot({ season, seasonPicker }: { season: string; seasonPicker: ReactNode }) {
  const [products, setProducts] = useState<ArrivalProduct[]>([]);
  const [keyword, setKeyword] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // 시즌이 바뀌면 key로 새로 마운트되므로 한 번만 불러온다
  useEffect(() => {
    fetch(`/api/admin/arrival/season?season=${encodeURIComponent(season)}`)
      .then(async res => {
        const json = await res.json();
        if (!res.ok) throw new Error(json.error);
        setProducts(json.products);
      })
      .catch(e => setError(e instanceof Error ? e.message : String(e)))
      .finally(() => setLoading(false));
  }, [season]);

  const shown = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    if (!q) return products;
    return products.filter(p => `${p.brand} ${p.productName} ${p.productCode} ${p.color}`.toLowerCase().includes(q));
  }, [products, keyword]);

  return (
    <div data-fit-screen className="space-y-4 w-full md:flex md:flex-col">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-black text-[#1a1a1a]">입고 스케쥴</h1>
        {seasonPicker}
        <p className="text-sm text-gray-400">보관 자료라 조회만 할 수 있습니다.</p>
      </div>

      {error ? (
        <div className="p-5 bg-amber-50 border border-amber-200 rounded-xl text-base font-semibold text-amber-800">{error}</div>
      ) : (
        <>
          <div className="flex items-center gap-3 flex-wrap">
            <input aria-label="검색" value={keyword} onChange={e => setKeyword(e.target.value)} placeholder="브랜드·상품명·코드·컬러 검색" className="border border-gray-300 rounded px-3 min-h-[44px] w-full md:w-80" />
            <span className="text-sm text-gray-500">{shown.length.toLocaleString("ko-KR")}개</span>
          </div>

          {loading ? (
            <div className="py-20 text-center text-gray-400">불러오는 중...</div>
          ) : shown.length === 0 ? (
            <div className="py-20 text-center text-gray-400">{products.length ? "검색 결과가 없습니다." : "보관된 자료가 없습니다."}</div>
          ) : (
            <div className="overflow-auto bg-white border border-gray-200 rounded-xl md:min-h-0 md:flex-1">
              <table className="w-full text-sm whitespace-nowrap">
                <thead className="sticky top-0 bg-gray-50 text-gray-500 text-left">
                  <tr>{HEADS.map(h => <th key={h} className="px-3 py-2 font-semibold">{h}</th>)}</tr>
                </thead>
                <tbody>
                  {shown.map(p => {
                    const img = (p.image ?? "").split(",")[0].trim();
                    return (
                      <tr key={`${p.productCode}::${p.arrivalDate}`} className="border-t border-gray-100">
                        <td className="px-3 py-2">
                          {img && (
                            <a href={img} target="_blank" rel="noreferrer">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img src={img} alt={p.productName} loading="lazy" className="w-14 h-14 object-cover rounded" />
                            </a>
                          )}
                        </td>
                        <td className="px-3 py-2">{p.brand}</td>
                        <td className="px-3 py-2">{p.productName}<div className="text-gray-400">{p.productCode}</div></td>
                        <td className="px-3 py-2">{p.color}</td>
                        <td className="px-3 py-2">{p.size}</td>
                        <td className="px-3 py-2">{p.arrivalDate || "-"}</td>
                        <td className="px-3 py-2">{p.status}</td>
                        <td className="px-3 py-2">{num(p.quantity)}</td>
                        <td className="px-3 py-2">{num(p.orderQuantity)}</td>
                        <td className="px-3 py-2">{num(p.salesQuantity)}</td>
                        <td className="px-3 py-2">{num(p.stockQuantity)}</td>
                        <td className="px-3 py-2">{num(p.price)}</td>
                        <td className="px-3 py-2">{p.note}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}
