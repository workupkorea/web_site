"use client";
import { useEffect, useMemo, useState } from "react";

type ArrivalRow = { productCode: string; productName: string; brand: string; arrivalDate?: string };

// 입고스케쥴 상품 검색 — 고른 상품을 "브랜드 품번 제품명" 형식의 이름으로 돌려준다.
export function formatNoticeProductName(p: { brand?: string; productCode?: string; productName?: string }) {
  return [p.brand, p.productCode, p.productName].map((v) => (v ?? "").trim()).filter(Boolean).join(" ");
}

export default function ArrivalProductSearchModal({
  onPick,
  onClose,
}: {
  onPick: (name: string) => void;
  onClose: () => void;
}) {
  const [rows, setRows] = useState<ArrivalRow[] | null>(null);
  const [q, setQ] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/admin/arrival")
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((data: ArrivalRow[]) => {
        // 색상별 행이 여러 개라 품번 기준으로 한 건만 남긴다.
        const seen = new Set<string>();
        const uniq: ArrivalRow[] = [];
        for (const p of Array.isArray(data) ? data : []) {
          if (!p.productCode || seen.has(p.productCode)) continue;
          seen.add(p.productCode);
          uniq.push(p);
        }
        setRows(uniq);
      })
      .catch(() => setError("입고스케쥴 상품을 불러오지 못했습니다."));
  }, []);

  const results = useMemo(() => {
    const key = q.trim().toLowerCase();
    const list = rows ?? [];
    if (!key) return list.slice(0, 50);
    return list
      .filter((p) => `${p.brand} ${p.productCode} ${p.productName}`.toLowerCase().includes(key))
      .slice(0, 50);
  }, [rows, q]);

  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" onClick={onClose}>
      <div
        className="bg-white rounded-xl shadow-xl w-full max-w-md max-h-[80vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 px-4 py-3 border-b border-gray-100">
          <h3 className="text-sm font-bold text-gray-800 flex-shrink-0">입고스케쥴 상품 검색</h3>
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="브랜드 · 품번 · 제품명"
            className="flex-1 min-w-0 border border-gray-200 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:border-[#303236]"
          />
          <button onClick={onClose} className="px-3 py-1.5 text-sm font-semibold border border-gray-200 rounded-lg hover:border-gray-300">
            닫기
          </button>
        </div>
        <div className="overflow-y-auto flex-1">
          {error && <p className="p-4 text-sm text-red-600">{error}</p>}
          {!error && rows === null && <p className="p-4 text-sm text-gray-400">불러오는 중...</p>}
          {rows && results.length === 0 && <p className="p-4 text-sm text-gray-400">검색 결과가 없습니다.</p>}
          {results.map((p) => (
            <button
              key={p.productCode}
              onClick={() => onPick(formatNoticeProductName(p))}
              className="w-full text-left px-4 py-2.5 border-b border-gray-50 hover:bg-gray-50"
            >
              <div className="text-sm font-semibold text-gray-800">{formatNoticeProductName(p)}</div>
              {p.arrivalDate && <div className="text-[12px] text-gray-400">입고 {p.arrivalDate}</div>}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
