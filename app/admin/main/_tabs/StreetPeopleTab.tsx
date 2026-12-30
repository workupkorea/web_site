"use client";
import { useEffect, useState } from "react";
import AdminImageField from "@/components/admin/AdminImageField";
import TabActions from "@/components/admin/TabActions";
import {
  episodeSlug, normalizeEpisodes, STREET_MAP_IDS, STREET_SECTION, volNumber,
  type StreetConfig, type StreetEpisode, type StreetPhoto, type StreetStory,
} from "@/data/people-street";

const API = `/api/admin/site-settings/${STREET_SECTION}`;
const inputClass = "mt-1 w-full rounded-lg border border-slate-200 px-3 py-1.5 text-[13px] focus:border-blue-500 focus:outline-none";
const labelClass = "text-xs font-semibold text-gray-500";
const smallButton = "min-h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-30";

const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const newStory = (): StreetStory => ({ id: newId(), spot: "", person: "", title: "", copy: "", photos: [] });

function move<T>(list: T[], from: number, to: number): T[] {
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

// 저장을 막아야 하는 문제. 없으면 null.
function findProblem(episodes: StreetEpisode[]): string | null {
  const vols = new Set<number>();
  for (const e of episodes) {
    if (!Number.isInteger(e.vol) || e.vol < 1) return "VOL 번호는 1 이상의 숫자로 입력해 주세요.";
    if (vols.has(e.vol)) return `VOL ${volNumber(e.vol)} 번호가 겹칩니다.`;
    vols.add(e.vol);
    if (!e.published) continue;
    if (!e.area.trim() || !e.title.trim()) return `VOL ${volNumber(e.vol)}: 공개하려면 지역명과 큰 제목이 필요합니다.`;
    if (!e.stories.some((s) => s.photos.some((p) => p.url))) return `VOL ${volNumber(e.vol)}: 공개하려면 사진이 있는 인물이 1명 이상 필요합니다.`;
  }
  return null;
}

export default function StreetPeopleTab() {
  // null = 아직 못 불러옴. 못 불러온 상태에서는 저장하지 않는다(저장본을 기본값으로 덮어쓰지 않게).
  const [episodes, setEpisodes] = useState<StreetEpisode[] | null>(null);
  const [selectedId, setSelectedId] = useState("");
  const [loadFailed, setLoadFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [message, setMessage] = useState("");
  const [personId, setPersonId] = useState("");
  const [dragFrom, setDragFrom] = useState<number | null>(null);

  useEffect(() => {
    fetch(API, { cache: "no-store" })
      .then((r) => { if (!r.ok) throw new Error(); return r.json(); })
      .then((config: StreetConfig | null) => {
        const list = normalizeEpisodes(config);
        setEpisodes(list);
        setSelectedId(list[list.length - 1].id);
      })
      .catch(() => setLoadFailed(true));
  }, []);

  if (loadFailed) return <p role="alert" className="p-6 text-sm text-red-600">불러오지 못했습니다. 새로고침해 주세요.</p>;
  if (!episodes) return <p className="p-6 text-sm text-gray-400">불러오는 중...</p>;

  const episode = episodes.find((e) => e.id === selectedId) ?? episodes[0];
  const change = (next: StreetEpisode[]) => { setEpisodes(next); setDirty(true); setMessage(""); };
  const patchEpisode = (value: Partial<StreetEpisode>) =>
    change(episodes.map((e) => (e.id === episode.id ? { ...e, ...value } : e)));
  const setStories = (stories: StreetStory[]) => patchEpisode({ stories });
  const patch = (index: number, value: Partial<StreetStory>) =>
    setStories(episode.stories.map((s, i) => (i === index ? { ...s, ...value } : s)));
  const setPhotos = (index: number, photos: StreetPhoto[]) => patch(index, { photos });

  const addEpisode = () => {
    const vol = Math.max(0, ...episodes.map((e) => e.vol)) + 1;
    const added: StreetEpisode = { id: newId(), vol, area: "", title: "일하는 사람은 멋있다.", intro: "", published: false, stories: [newStory()] };
    change([...episodes, added]);
    setSelectedId(added.id);
  };
  const removeEpisode = () => {
    if (!confirm(`VOL ${volNumber(episode.vol)} 편을 삭제할까요? 저장을 눌러야 반영됩니다.`)) return;
    const next = episodes.filter((e) => e.id !== episode.id);
    change(next);
    setSelectedId(next[next.length - 1].id);
  };

  const save = async () => {
    // 업로드하지 않은 빈 사진 칸은 저장하지 않는다.
    const cleaned = episodes.map((e) => ({ ...e, stories: e.stories.map((s) => ({ ...s, photos: s.photos.filter((p) => p.url) })) }));
    const problem = findProblem(cleaned);
    if (problem) { setMessage(problem); return; }
    setSaving(true);
    try {
      const r = await fetch(API, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ episodes: cleaned }) });
      if (!r.ok) throw new Error();
      setEpisodes(normalizeEpisodes({ episodes: cleaned }));
      setDirty(false);
      setMessage("저장했습니다.");
    } catch {
      setMessage("저장에 실패했습니다.");
    } finally {
      setSaving(false);
    }
  };

  const hasMap = STREET_MAP_IDS.has(episode.id);
  const index = Math.max(0, episode.stories.findIndex((s) => s.id === personId));
  const story = episode.stories[index];
  const addPerson = () => {
    const added = newStory();
    setStories([...episode.stories, added]);
    setPersonId(added.id);
  };
  const dropPerson = (to: number) => {
    if (dragFrom !== null && dragFrom !== to) {
      setPersonId(story?.id ?? "");
      setStories(move(episode.stories, dragFrom, to));
    }
    setDragFrom(null);
  };

  return (
    <div>
      <h2 className="sr-only">일하는 사람들</h2>
      <TabActions>
        <span role="status" className="text-xs font-medium text-slate-500">{message || (dirty ? "저장 안 된 변경 있음" : "")}</span>
        {episode.published && !dirty && (
          <a href={`/people/${episodeSlug(episode.vol)}`} target="_blank" rel="noopener noreferrer" className={`${smallButton} flex items-center`}>화면 보기</a>
        )}
        <button type="button" onClick={save} disabled={saving || !dirty}
          className="min-h-9 rounded-lg bg-blue-600 px-5 text-[13px] font-semibold text-white hover:bg-blue-700 disabled:opacity-40">
          {saving ? "저장 중..." : "저장"}
        </button>
      </TabActions>

      <div className="mb-3 flex flex-wrap gap-2">
        {episodes.map((e) => (
          <button key={e.id} type="button" onClick={() => setSelectedId(e.id)} aria-pressed={e.id === episode.id}
            className={`min-h-9 rounded-full border px-4 text-[13px] font-semibold ${e.id === episode.id ? "border-blue-600 bg-blue-50 text-blue-700" : "border-slate-200 bg-white text-slate-600"}`}>
            VOL.{volNumber(e.vol || 0)} {e.area || "새 편"} · {e.published ? "공개" : "비공개"}
          </button>
        ))}
        <button type="button" onClick={addEpisode} className="min-h-9 rounded-full border border-dashed border-slate-300 px-4 text-[13px] font-semibold text-slate-600">편 추가</button>
      </div>

      <details open className="mb-4 rounded-xl border border-slate-200 bg-white">
        <summary className="cursor-pointer px-4 py-2.5 text-[13px] font-bold text-slate-800">편 정보</summary>
        <div className="border-t border-slate-100 px-4 py-3">
          <div className="grid gap-3 md:grid-cols-2">
            <div className="grid grid-cols-[90px_1fr] gap-3">
              <label className={labelClass}>VOL 번호
                <input type="number" min={1} className={inputClass} value={episode.vol || ""} onChange={(e) => patchEpisode({ vol: Number(e.target.value) })} />
              </label>
              <label className={labelClass}>지역명
                <input className={inputClass} placeholder="예: 문래동" value={episode.area} onChange={(e) => patchEpisode({ area: e.target.value })} />
              </label>
            </div>
            <label className={labelClass}>큰 제목
              <input className={inputClass} value={episode.title} onChange={(e) => patchEpisode({ title: e.target.value })} />
            </label>
            <label className={`${labelClass} md:col-span-2`}>소개 문구 (줄바꿈 그대로 노출)
              <textarea rows={2} className={inputClass} value={episode.intro} onChange={(e) => patchEpisode({ intro: e.target.value })} />
            </label>
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
            <label className="flex min-h-9 items-center gap-2 text-[13px] font-semibold text-slate-700">
              <input type="checkbox" checked={episode.published} onChange={(e) => patchEpisode({ published: e.target.checked })} />
              고객 화면에 공개
            </label>
            <div className="flex items-center gap-3">
              <span className="text-xs text-slate-500">{hasMap ? "지도 있음" : "지도 없음 (사진·글 화면으로 보임)"}</span>
              <button type="button" className="min-h-9 text-xs font-semibold text-red-500 disabled:opacity-30" disabled={episodes.length === 1} onClick={removeEpisode}>편 삭제</button>
            </div>
          </div>
        </div>
      </details>

      <div className="grid items-start gap-4 lg:grid-cols-[280px_minmax(0,1fr)]">
        <section className="rounded-xl border border-slate-200 bg-white">
          <h3 className="border-b border-slate-100 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-500">사람 {episode.stories.length}</h3>
          <ul className="divide-y divide-slate-100">
            {episode.stories.map((s, i) => {
              const thumb = s.photos.find((p) => p.url)?.url;
              return (
                <li key={s.id} draggable onDragStart={() => setDragFrom(i)} onDragOver={(e) => e.preventDefault()} onDrop={() => dropPerson(i)} onDragEnd={() => setDragFrom(null)}>
                  <button type="button" onClick={() => setPersonId(s.id)} aria-current={i === index}
                    className={`flex w-full cursor-grab items-center gap-2.5 px-3 py-2 text-left ${i === index ? "bg-blue-50" : "hover:bg-slate-50"}`}>
                    <span className="w-4 text-xs font-semibold text-slate-400">{i + 1}</span>
                    {thumb
                      // eslint-disable-next-line @next/next/no-img-element
                      ? <img src={thumb} alt="" className="h-9 w-7 flex-shrink-0 rounded object-cover" />
                      : <span className="h-9 w-7 flex-shrink-0 rounded bg-slate-100" />}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-semibold text-slate-800">{s.spot || "업체명"}</span>
                      <span className="block truncate text-xs text-slate-500">{s.person || "이름"}</span>
                    </span>
                    <span className="flex-shrink-0 rounded-full bg-slate-100 px-2 text-[11px] text-slate-500">사진 {s.photos.filter((p) => p.url).length}</span>
                    <span aria-hidden className="text-slate-300">⠿</span>
                  </button>
                </li>
              );
            })}
          </ul>
          <div className="border-t border-slate-100 p-2">
            <button type="button" onClick={addPerson} className="min-h-9 w-full rounded-lg border border-dashed border-slate-300 text-[13px] font-semibold text-slate-600 hover:border-slate-400">사람 추가</button>
          </div>
        </section>

        {!story ? (
          <p className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-[13px] text-slate-400">‘사람 추가’를 눌러 시작하세요.</p>
        ) : (
          <section key={story.id} className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-sm font-bold text-slate-900">{index + 1}. {story.spot || "업체명"} · {story.person || "이름"}</h3>
              <div className="flex gap-2">
                <button type="button" className={smallButton} disabled={index === 0} onClick={() => { setPersonId(story.id); setStories(move(episode.stories, index, index - 1)); }}>위로</button>
                <button type="button" className={smallButton} disabled={index === episode.stories.length - 1} onClick={() => { setPersonId(story.id); setStories(move(episode.stories, index, index + 1)); }}>아래로</button>
                <button type="button" className={smallButton}
                  onClick={() => { if (confirm("이 인물을 삭제할까요?")) { setStories(episode.stories.filter((_, i) => i !== index)); setPersonId(""); } }}>삭제</button>
              </div>
            </div>

            <div className="grid gap-3 md:grid-cols-2">
              <label className={labelClass}>업체명
                <input className={inputClass} value={story.spot} onChange={(e) => patch(index, { spot: e.target.value })} />
              </label>
              <label className={labelClass}>이름
                <input className={inputClass} value={story.person} onChange={(e) => patch(index, { person: e.target.value })} />
              </label>
              <label className={`${labelClass} md:col-span-2`}>제목
                <input className={inputClass} value={story.title} onChange={(e) => patch(index, { title: e.target.value })} />
              </label>
              <label className={`${labelClass} md:col-span-2`}>본문
                <textarea rows={4} className={inputClass} value={story.copy} onChange={(e) => patch(index, { copy: e.target.value })} />
              </label>
            </div>

            <p className="mb-2 mt-4 text-xs font-semibold text-gray-500">사진 (앞에서부터 순서대로 노출, 가로 사진은 ‘모바일 숨김’)</p>
            <div className="flex flex-wrap gap-3">
              {story.photos.map((photo, i) => (
                <div key={i} className="w-32">
                  <div className="relative">
                    <AdminImageField variant="card" aspectClass="aspect-[3/4]" label="" promptType="person" promptSeed={story.spot} showPrompt={false}
                      value={photo.url}
                      onChange={(url) => setPhotos(index, story.photos.map((p, j) => (j === i ? { ...p, url } : p)))} />
                    <span className="pointer-events-none absolute left-1.5 top-1.5 rounded-full bg-black/60 px-2 py-0.5 text-[11px] font-semibold text-white">{i === 0 ? "1 대표" : i + 1}</span>
                  </div>
                  <label className="mt-1 flex min-h-9 items-center gap-2 text-xs text-gray-600">
                    <input type="checkbox" checked={photo.hideOnMobile}
                      onChange={(e) => setPhotos(index, story.photos.map((p, j) => (j === i ? { ...p, hideOnMobile: e.target.checked } : p)))} />
                    모바일 숨김
                  </label>
                  <div className="flex gap-1">
                    <button type="button" className={smallButton} disabled={i === 0} onClick={() => setPhotos(index, move(story.photos, i, i - 1))}>앞으로</button>
                    <button type="button" className={smallButton} onClick={() => setPhotos(index, story.photos.filter((_, j) => j !== i))}>삭제</button>
                  </div>
                </div>
              ))}
              <button type="button" className="aspect-[3/4] w-32 rounded-lg border-2 border-dashed border-gray-200 text-[13px] text-gray-500 hover:border-gray-400"
                onClick={() => setPhotos(index, [...story.photos, { url: "", hideOnMobile: false }])}>
                사진 추가
              </button>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
