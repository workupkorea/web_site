"use client";

import { useEffect, useState } from "react";
import type { ExcludedIp } from "@/lib/excluded-ip";

const API = "/api/admin/analytics/excluded-ips";
const INPUT = "border border-gray-200 px-4 py-2.5 text-[15px] rounded focus:outline-none focus:border-[#303236]";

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
    <div className="bg-white border border-gray-200 rounded-xl p-4 space-y-3">
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <h2 className="text-base font-bold text-gray-800">통계 제외 IP</h2>
        <p className="text-[13px] text-gray-400">
          등록한 IP의 방문·클릭은 자체 통계, Vercel 분석, 광고 픽셀에 집계되지 않습니다.
        </p>
      </div>

      {currentIp && (
        <p className="text-[14px] text-gray-600">
          지금 접속한 IP: <span className="font-mono font-bold">{currentIp}</span>
          <button type="button" onClick={() => setIp(currentIp)} className="ml-3 min-h-11 text-[#E5541B] font-semibold hover:underline">
            입력칸에 넣기
          </button>
        </p>
      )}

      <ul className="divide-y divide-gray-100">
        {list.map((r) => (
          <li key={r.ip} className="flex items-center gap-3 text-[14px]">
            <span className="font-mono">{r.ip}</span>
            <span className="text-gray-400 flex-1">{r.memo}</span>
            <button type="button" disabled={!ready} onClick={() => save(list.filter((x) => x.ip !== r.ip))} className="min-h-11 px-3 text-red-500 hover:underline disabled:opacity-50">
              삭제
            </button>
          </li>
        ))}
      </ul>

      <div className="flex flex-wrap gap-2">
        <input aria-label="IP 주소" value={ip} onChange={(e) => setIp(e.target.value)} placeholder="예: 211.234.10.20 또는 211.234.10.*" className={`${INPUT} font-mono flex-1 min-w-[240px]`} />
        <input aria-label="메모" value={memo} onChange={(e) => setMemo(e.target.value)} placeholder="메모 (예: 본사 사무실)" className={INPUT} />
        <button type="button" onClick={add} disabled={!ready || !ip.trim()} className="px-6 py-2.5 bg-[#303236] text-white text-[15px] font-bold rounded disabled:opacity-50">
          추가
        </button>
      </div>
      {msg && <p role="status" className="text-[13px] text-gray-600">{msg}</p>}

      <p className="text-[13px] text-gray-500 border-t border-gray-100 pt-3">
        휴대폰 데이터(LTE·5G)로 접속하는 직원 기기는 그 기기에서{" "}
        <a href="/api/track/opt-out" target="_blank" rel="noopener noreferrer" className="font-mono text-[#E5541B] hover:underline">
          /api/track/opt-out
        </a>{" "}
        주소를 한 번 열면 제외됩니다. 해제는 주소 뒤에 <span className="font-mono">?off=1</span>을 붙여 여세요.
      </p>
    </div>
  );
}
