"use client";

import { useEffect, useState } from "react";
import { normalizeHomeMagazine, type HomeMagazineConfig } from "@/lib/home-magazine";
import { kstDate } from "@/lib/kst";

// 캠페인 매거진 버전 보관함 — 모델이 바뀔 때 이전 매거진을 남겨 두고 다시 꺼내 쓴다.
// 고객 화면은 site_settings.home_magazine 만 읽으므로, 여기서 보관·삭제해도 사이트는 바뀌지 않는다.
const API = "/api/admin/site-settings/home_magazine_versions";

type Version = { id: string; name: string; savedAt: string; config: HomeMagazineConfig };

async function readVersions(): Promise<Version[]> {
  const r = await fetch(API, { cache: "no-store" });
  if (!r.ok) throw new Error("보관함을 불러오지 못했습니다.");
  const data = await r.json();
  return Array.isArray(data?.versions) ? data.versions : [];
}

export default function MagazineVersions({ current, dirty, onLoad }: {
  current: HomeMagazineConfig;
  dirty: boolean;
  onLoad: (config: HomeMagazineConfig) => void;
}) {
  const [versions, setVersions] = useState<Version[]>([]);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");

  useEffect(() => {
    readVersions().then(setVersions).catch((e) => setNote(e.message));
  }, []);

  // 다른 화면에서 보관한 버전을 덮어쓰지 않도록 저장 직전에 다시 읽는다
  async function write(change: (list: Version[]) => Version[], done: string) {
    setBusy(true);
    setNote("");
    try {
      const next = change(await readVersions());
      const r = await fetch(API, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ versions: next }) });
      if (!r.ok) throw new Error("보관함 저장에 실패했습니다.");
      setVersions(next);
      setNote(done);
    } catch (e) {
      setNote(e instanceof Error ? e.message : "보관함 저장에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  }

  function keep() {
    const name = prompt("버전 이름 (예: 모델 이름 + 시즌)", current.cover.actorName)?.trim();
    if (!name) return;
    const version: Version = { id: `v${Date.now().toString(36)}`, name, savedAt: new Date().toISOString(), config: current };
    write((list) => [version, ...list], `"${name}" 버전을 보관했습니다.`);
  }

  function load(v: Version) {
    const warn = dirty ? "저장하지 않은 변경사항이 사라집니다. " : "지금 내용을 남기려면 먼저 '현재 내용 보관'을 해 주세요. ";
    if (!confirm(`${warn}"${v.name}" 버전을 편집 화면으로 불러올까요?`)) return;
    onLoad(normalizeHomeMagazine(v.config, { forEditor: true }));
    setNote(`"${v.name}" 버전을 불러왔습니다. 위의 저장을 눌러야 사이트에 반영됩니다.`);
  }

  function remove(v: Version) {
    if (!confirm(`"${v.name}" 버전을 삭제할까요? 되돌릴 수 없습니다.`)) return;
    write((list) => list.filter((x) => x.id !== v.id), `"${v.name}" 버전을 삭제했습니다.`);
  }

  return (
    <section aria-label="매거진 버전" className="rounded-xl border border-gray-200 bg-white px-5 py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold text-gray-700">
          버전 보관함 ({versions.length})
          <span className="ml-2 text-xs font-normal text-gray-500">모델을 바꾸기 전에 현재 내용을 보관해 두세요.</span>
        </p>
        <button type="button" onClick={keep} disabled={busy} className="min-h-9 rounded-lg border border-blue-600 px-4 text-sm font-semibold text-blue-600 hover:bg-blue-50 disabled:opacity-40">
          현재 내용 보관
        </button>
      </div>
      {versions.length > 0 && (
        <ul className="mt-2 divide-y divide-gray-100 border-t border-gray-100">
          {versions.map((v) => (
            <li key={v.id} className="flex flex-wrap items-center gap-2 py-1.5">
              <span className="min-w-0 flex-1 text-sm text-gray-800">{v.name}</span>
              <span className="text-xs text-gray-400">{kstDate(v.savedAt)}</span>
              <button type="button" onClick={() => load(v)} disabled={busy} className="min-h-9 rounded-lg border border-gray-300 px-3 text-xs font-semibold text-gray-600 hover:bg-gray-50 disabled:opacity-40">불러오기</button>
              <button type="button" onClick={() => remove(v)} disabled={busy} className="min-h-9 px-2 text-xs text-gray-400 hover:text-red-500 disabled:opacity-40">삭제</button>
            </li>
          ))}
        </ul>
      )}
      {note && <p role="status" className="mt-2 text-xs text-gray-600">{note}</p>}
    </section>
  );
}
