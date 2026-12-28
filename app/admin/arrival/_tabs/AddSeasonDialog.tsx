"use client";

// 시즌 추가: 시즌명과 구글 시트 주소를 받아 바로 동기화한다. 직전 시즌은 서버가 교체 전에 보관한다.
import { useState, type FormEvent } from "react";

const INPUT = "mt-1 w-full min-h-11 rounded-lg border border-gray-300 px-3 text-sm";

type Props = { current: string; defaultSeason: string; onClose: () => void };

export default function AddSeasonDialog({ current, defaultSeason, onClose }: Props) {
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [makeDefault, setMakeDefault] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const season = name.trim().toUpperCase();
    if (season !== current && !confirm(`${current}은 보관(조회 전용)하고 ${season} 시트로 바꿉니다. 지점 입고 화면도 ${season}로 바뀝니다. 진행할까요?`)) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/admin/arrival/sync-sheet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ newSeason: { name: season, url } }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error ?? String(res.status));
      // 선택하지 않으면 기존 기본 시즌을 저장해 유지한다 (실패해도 시즌 추가는 끝난 상태)
      await fetch("/api/admin/arrival/season", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ season: makeDefault ? season : defaultSeason }),
      }).catch(() => {});
      alert(`${season} 시즌 ${json.total}개를 불러왔습니다.`);
      window.location.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <form onSubmit={submit} role="dialog" aria-modal="true" aria-label="시즌 추가" className="w-full max-w-md space-y-4 rounded-xl bg-white p-5">
        <h2 className="text-lg font-black text-[#1a1a1a]">시즌 추가</h2>
        <label className="block text-sm font-semibold text-gray-700">
          시즌명
          <input autoFocus required value={name} onChange={e => setName(e.target.value)} placeholder="27SS" className={INPUT} />
        </label>
        <label className="block text-sm font-semibold text-gray-700">
          구글 시트 주소
          <input required type="url" value={url} onChange={e => setUrl(e.target.value)} placeholder="상품 목록 탭을 연 상태의 주소" className={INPUT} />
        </label>
        <p className="text-xs text-gray-500">시트는 &lsquo;링크가 있는 사용자 보기&rsquo;로 공유되어 있어야 하고, 열 구성이 기존과 같아야 합니다.</p>
        <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-semibold text-gray-700">
          <input type="checkbox" checked={makeDefault} onChange={e => setMakeDefault(e.target.checked)} className="h-4 w-4 accent-[#1a1a1a]" />
          기본 시즌으로 설정
        </label>
        {error && <p role="alert" className="whitespace-pre-line rounded-lg bg-amber-50 p-3 text-sm text-amber-800">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} disabled={busy} className="min-h-11 rounded-lg border border-gray-300 px-4 text-sm font-bold text-gray-700 disabled:opacity-50">
            취소
          </button>
          <button type="submit" disabled={busy} className="min-h-11 rounded-lg bg-[#303236] px-4 text-sm font-bold text-white disabled:opacity-50">
            {busy ? "불러오는 중..." : "추가하고 동기화"}
          </button>
        </div>
      </form>
    </div>
  );
}
