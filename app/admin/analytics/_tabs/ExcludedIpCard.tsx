"use client";

import { useEffect, useState } from "react";
import type { ExcludedIp } from "@/lib/excluded-ip";

const API = "/api/admin/analytics/excluded-ips";
const INPUT = "min-h-11 min-w-0 rounded-lg border border-gray-200 bg-white px-3 text-[13px] focus:border-blue-600 focus:outline-none";
// 목록 머리글과 각 줄이 공유하는 열 폭
const ROW = "grid grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_4rem] items-center gap-3 px-3";

export default function ExcludedIpCard() {
  const [list, setList] = useState<ExcludedIp[]>([]);
  const [currentIp, setCurrentIp] = useState("");
  const [ip, setIp] = useState("");
  const [memo, setMemo] = useState("");
  const [msg, setMsg] = useState("");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    fetch(API)
      .then(async (r) => {
        if (!r.ok) throw new Error();
        const d = await r.json();
        setList(d.list);
        setCurrentIp(d.currentIp);
        setReady(true);
      })
      .catch(() => setMsg("목록을 불러오지 못했습니다."));
  }, []);

  const save = async (next: ExcludedIp[]) => {
    setReady(false);
    setMsg("");
    try {
      const r = await fetch(API, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ list: next }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error);
      setList(d.list);
      setIp("");
      setMemo("");
      setMsg("저장했습니다. 1분 안에 적용됩니다.");
    } catch (e) {
      setMsg((e as Error).message || "저장 실패");
    }
    setReady(true);
  };

  const add = () => {
    const value = ip.trim();
    if (!value || list.some((r) => r.ip === value)) return;
    save([...list, { ip: value, memo }]);
  };

  return (
    <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-b border-gray-200 px-4 py-3">
        <h2 className="text-[15px] font-bold text-gray-900">
          통계 제외 IP <span className="ml-1 rounded-full bg-blue-50 px-2 py-0.5 text-[12px] text-blue-700">{list.length}</span>
        </h2>
        <p className="text-[12px] text-gray-500">등록한 IP의 방문·클릭은 자체 통계, Vercel 분석, 광고 픽셀에 집계되지 않습니다.</p>
      </div>

      <div className="space-y-3 p-4">
        <form
          className="flex flex-wrap items-center gap-2"
          onSubmit={(e) => { e.preventDefault(); if (ready) add(); }}
        >
          {currentIp && (
            <div className="flex min-h-11 w-full items-center gap-2 whitespace-nowrap rounded-lg sm:w-auto border border-gray-200 bg-gray-50 pl-3 text-[13px] text-gray-600">
              <span>지금 접속한 IP</span>
              {/* 실제 IP(IPv6 포함)가 들어와도 폭이 변하지 않도록 고정 */}
              <span title={currentIp} className="min-w-0 flex-1 truncate rounded-md bg-white px-2 py-1 font-mono font-bold text-gray-800 sm:w-80 sm:flex-none">{currentIp}</span>
              {list.some((r) => r.ip === currentIp) ? (
                <span className="pr-3 text-[12px] font-semibold text-emerald-700">이미 제외 중</span>
              ) : (
                <button type="button" onClick={() => setIp(currentIp)} className="min-h-11 self-stretch whitespace-nowrap rounded-r-lg border-l border-gray-200 bg-white px-3 font-semibold text-blue-700 hover:bg-blue-50">
                  입력칸에 넣기
                </button>
              )}
            </div>
          )}
          <input aria-label="IP 주소" value={ip} onChange={(e) => setIp(e.target.value)} placeholder="IP 주소 직접 입력" className={`${INPUT} flex-1 basis-56 font-mono sm:w-56 sm:flex-none`} />
          <input aria-label="메모" value={memo} onChange={(e) => setMemo(e.target.value)} placeholder="메모 (예: 본사 사무실)" className={`${INPUT} flex-1 basis-32`} />
          <button type="submit" disabled={!ready || !ip.trim()} className="min-h-11 rounded-lg bg-[var(--admin-accent)] px-5 text-[13px] font-bold text-white hover:bg-[var(--admin-accent-hover)] disabled:bg-gray-100 disabled:text-gray-400">
            추가
          </button>
        </form>
        {msg && <p role="status" className="text-[13px] text-gray-600">{msg}</p>}

        {list.length > 0 && (
          <div className="overflow-hidden rounded-lg border border-gray-200">
            <div className={`${ROW} border-b border-gray-200 bg-gray-50 py-2 text-[12px] font-bold text-gray-500`} aria-hidden="true">
              <span>IP 주소</span><span>메모</span><span />
            </div>
            <ul className="divide-y divide-gray-100">
              {list.map((r) => (
                <li key={r.ip} className={`${ROW} text-[13px]`}>
                  <span className="break-all font-mono text-gray-900">{r.ip}</span>
                  <span className="break-all text-gray-600">{r.memo || "—"}</span>
                  <button type="button" aria-label={`${r.ip} 삭제`} disabled={!ready} onClick={() => save(list.filter((x) => x.ip !== r.ip))} className="min-h-11 justify-self-end font-semibold text-rose-600 hover:underline disabled:opacity-50">
                    삭제
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <p className="border-t border-gray-200 bg-gray-50 px-4 py-3 text-[12px] text-gray-600">
        휴대폰 데이터(LTE·5G)로 접속하는 직원 기기는 그 기기에서{" "}
        <a href="/api/track/opt-out" target="_blank" rel="noopener noreferrer" className="font-mono text-blue-700 hover:underline">
          /api/track/opt-out
        </a>{" "}
        주소를 한 번 열면 제외됩니다. 해제는 주소 뒤에 <span className="font-mono">?off=1</span>을 붙여 여세요.
      </p>
    </div>
  );
}
