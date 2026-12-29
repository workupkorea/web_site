"use client";

// 입고 스케쥴 제목 옆 시즌 선택. 현재 시즌은 기존 관리 화면, 지난 시즌은 DB 보관본(조회 전용)을 보여준다.
import { useEffect, useState } from "react";
import ArrivalTab from "./ArrivalTab";
import SeasonSnapshot from "./SeasonSnapshot";
import AddSeasonDialog from "./AddSeasonDialog";

type Meta = { current: string; seasons: string[]; defaultSeason: string; canAddSeason: boolean; syncClosed: boolean };

export default function ArrivalScreen() {
  const [meta, setMeta] = useState<Meta | null>(null);
  const [season, setSeason] = useState("");
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    fetch("/api/admin/arrival/season")
      .then(async res => {
        if (!res.ok) throw new Error();
        const data: Meta = await res.json();
        setMeta(data);
        setSeason(data.defaultSeason);
      })
      .catch(() => setFailed(true));
  }, []);

  // 시즌 정보를 못 읽어도 현재 입고 스케쥴은 그대로 쓸 수 있게 한다
  if (failed) return <ArrivalTab />;
  if (!meta) return <div className="py-20 text-center text-gray-400">불러오는 중...</div>;

  const saveDefault = async () => {
    setSaving(true);
    try {
      const res = await fetch("/api/admin/arrival/season", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ season }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? String(res.status));
      setMeta({ ...meta, defaultSeason: season });
    } catch (e) {
      alert(`기본 시즌 저장 실패\n${e instanceof Error ? e.message : e}`);
    } finally {
      setSaving(false);
    }
  };

  const picker = (
    <div className="flex items-center gap-2">
      <select aria-label="시즌 선택" value={season} onChange={e => setSeason(e.target.value)}
        className="min-h-11 rounded-lg border border-gray-300 bg-white px-3 text-[13px] font-bold text-gray-700 md:min-h-0 md:py-2">
        {meta.seasons.map(s => <option key={s} value={s}>{s}</option>)}
      </select>
      {season === meta.defaultSeason ? (
        <span className="text-[12px] text-gray-400 whitespace-nowrap">기본 시즌</span>
      ) : (
        <button type="button" onClick={saveDefault} disabled={saving}
          className="min-h-11 rounded-lg border border-gray-300 bg-white px-3 text-[12px] font-bold text-gray-700 hover:bg-gray-50 disabled:opacity-50 whitespace-nowrap md:min-h-0 md:py-2">
          기본값으로 저장
        </button>
      )}
      {meta.canAddSeason && (
        <button type="button" onClick={() => setAdding(true)}
          className="min-h-11 rounded-lg border border-gray-300 bg-white px-3 text-[12px] font-bold text-gray-700 hover:bg-gray-50 whitespace-nowrap md:min-h-0 md:py-2">
          시즌 추가
        </button>
      )}
    </div>
  );

  return (
    <>
      {season === meta.current
        ? <ArrivalTab seasonPicker={picker} syncClosedSeason={meta.syncClosed ? meta.current : undefined} />
        : <SeasonSnapshot key={season} season={season} seasonPicker={picker} />}
      {adding && <AddSeasonDialog current={meta.current} defaultSeason={meta.defaultSeason} onClose={() => setAdding(false)} />}
    </>
  );
}
