"use client";
import { useEffect, useMemo, useState, useCallback } from "react";
import { useShipNameMode, ShipNameToggleButton } from "@/lib/useShipNameMode";

type PassRow = { store_id: number; store_name: string; store_code: string | null; ship_name?: string | null; status: "출고" | "패스"; updated_at: string | null };

function fmtTime(iso: string | null) {
  if (!iso) return "—";
  const d = new Date(iso);
  const m = d.getMonth() + 1;
  const day = d.getDate();
  const h = String(d.getHours()).padStart(2, "0");
  const min = String(d.getMinutes()).padStart(2, "0");
  return `${m}/${day} ${h}:${min}`;
}

// header: 상태·상품명 줄 — 같은 카드 맨 위에 붙여 그 아래에 전체/출고/패스를 둔다.
// query: 바깥(상단 줄)에서 지점 검색을 하는 화면은 넘긴다. 없으면 카드 안에 검색칸을 둔다.
export default function PassEntriesTable({ noticeId, noticeDate, header, query: outerQuery }: { noticeId: string; noticeDate: string; header?: React.ReactNode; query?: string }) {
  const [rows, setRows] = useState<PassRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [innerQuery, setQuery] = useState("");
  const query = outerQuery ?? innerQuery;
  const [searchOpen, setSearchOpen] = useState(false); // 검색칸은 기본 닫힘
  const [filter, setFilter] = useState<"전체" | "출고" | "패스">("출고");
  // 제목줄 클릭 시 택배 기준 이름(W지점명)으로 전환 — 지점코드로 지점.xlsx 가맹점명과 매칭
  const { showShip, toggle, displayName: dn } = useShipNameMode();
  const displayName = useCallback((r: PassRow) => dn(r.store_name, r.store_code, r.ship_name), [dn]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/notices/${noticeId}/pass-entries`);
      const data = await res.json();
      if (res.ok) setRows(Array.isArray(data) ? data : []);
    } finally {
      setLoading(false);
    }
  }, [noticeId]);

  useEffect(() => {
    load();
  }, [load]);

  const stats = useMemo(
    () => ({
      total: rows.length,
      출고: rows.filter((r) => r.status === "출고").length,
      패스: rows.filter((r) => r.status === "패스").length,
    }),
    [rows]
  );

  const filteredRows = useMemo(() => {
    let list = rows;
    if (filter !== "전체") list = list.filter((r) => r.status === filter);
    if (query.trim()) list = list.filter((r) => r.store_name.includes(query.trim()) || displayName(r).includes(query.trim()));
    // 패스 우선 → 가나다순
    return [...list].sort((a, b) => {
      if (a.status === "패스" && b.status !== "패스") return -1;
      if (a.status !== "패스" && b.status === "패스") return 1;
      return a.store_name.localeCompare(b.store_name, "ko");
    });
  }, [rows, filter, query, displayName]);

  return (
    <div className="bg-white border border-gray-200 rounded-xl shadow-sm">
      {header && <div className="px-4 pt-4 pb-1">{header}</div>}
      {loading ? (
        <div className="py-16 text-center text-sm text-gray-400">불러오는 중...</div>
      ) : (
        <>
      <div className={`border-b border-gray-100 px-4 pb-1 ${header ? "" : "pt-1"}`}>
        <div className="flex w-full items-center flex-wrap">
          {(["전체", "출고", "패스"] as const).map((f, i) => (
            <div key={f} className="flex items-center">
              {i > 0 && <span className="mx-3 text-gray-300" aria-hidden>|</span>}
              <button
                type="button"
                onClick={() => setFilter(f)}
                aria-pressed={filter === f}
                className={`min-h-[44px] text-sm whitespace-nowrap lg:min-h-9 ${filter === f ? "font-bold text-blue-600" : "font-medium text-slate-500 hover:text-slate-900"}`}
              >
                {f} {f === "전체" ? stats.total : stats[f]}
              </button>
            </div>
          ))}
          {outerQuery === undefined && (
            <>
              <button
                type="button"
                onClick={() => { setSearchOpen((v) => !v); setQuery(""); }}
                aria-expanded={searchOpen}
                className="ml-auto min-h-[44px] flex-shrink-0 px-1 text-[13px] font-semibold text-slate-500 hover:text-slate-900 lg:min-h-9"
              >
                {searchOpen ? "검색 닫기" : "지점 검색"}
              </button>
              {searchOpen && (
                <input
                  autoFocus
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="지점명 검색"
                  aria-label="지점명 검색"
                  className="mb-2 w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-[var(--admin-accent)]"
                />
              )}
            </>
          )}
        </div>
      </div>
      <div className="overflow-y-auto overflow-x-hidden max-h-[calc(100vh-420px)]">
        <table className="w-full">
          <thead className="bg-gray-50 border-b border-gray-200 sticky top-0">
            <tr>
              <th className="px-2 lg:px-3 py-2 text-left whitespace-nowrap text-[12px] font-bold text-gray-500 uppercase">
                <ShipNameToggleButton showShip={showShip} onToggle={toggle} />
              </th>
              <th className="px-2 lg:px-3 py-2 text-left whitespace-nowrap text-[12px] font-bold text-gray-500 uppercase">상태</th>
              <th className="px-2 lg:px-3 py-2 text-left whitespace-nowrap text-[12px] font-bold text-gray-500 uppercase">변경 시각</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {filteredRows.map((r) => (
              <tr key={r.store_id}>
                <td className="px-2 lg:px-3 py-1.5 text-[13px] text-gray-900 break-keep">{displayName(r)}</td>
                <td className="px-2 lg:px-3 py-1.5 whitespace-nowrap">
                  <span
                    className={`inline-block whitespace-nowrap px-2.5 py-0.5 text-[12px] font-semibold rounded-full ${
                      r.status === "패스" ? "bg-amber-100 text-amber-700" : "bg-emerald-100 text-emerald-700"
                    }`}
                  >
                    {r.status}
                  </span>
                </td>
                <td className="px-2 lg:px-3 py-1.5 text-[12px] text-gray-400 font-mono whitespace-nowrap">{fmtTime(r.updated_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
        </>
      )}
    </div>
  );
}
