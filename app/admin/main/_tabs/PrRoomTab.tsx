"use client";
import { useState, useEffect, useRef } from "react";
import TabActions from "@/components/admin/TabActions";
import AdminSwitch from "@/components/admin/AdminSwitch";
import {
  DEFAULT_PR_ROOM, DEFAULT_PR_CATEGORY, PR_CATEGORIES, prCategoryLabel, normalizePrRoom,
  sortPosts, dateToIso, isoToDate,
  type PrRoomConfig, type PrPost, type PrCategory,
} from "@/lib/pr-room";

const INPUT = "w-full border border-gray-200 rounded-lg px-3 py-1.5 text-[13px] focus:outline-none focus:border-blue-400";

function uid() {
  return "pr-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

function emptyPost(order: number): PrPost {
  return {
    id: uid(),
    category: DEFAULT_PR_CATEGORY,
    title: "",
    date: isoToDate(new Date().toLocaleDateString("sv-SE")), // 새 글은 오늘 날짜로 시작(캘린더에서 변경)
    image_url: "",
    summary: "",
    body: "",
    link: "",
    is_visible: true,
    sort_order: order,
  };
}

// 업로드 전 자동 리사이징(최장변 1800px 이하, 비율 유지) — editorial 관리와 동일 패턴
async function resizeImage(file: File, maxPx = 1800): Promise<File> {
  return new Promise((resolve) => {
    const img = new Image();
    const objUrl = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(objUrl);
      const max = Math.max(img.width, img.height);
      if (max <= maxPx) { resolve(file); return; }
      const ratio = maxPx / max;
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.width * ratio);
      canvas.height = Math.round(img.height * ratio);
      canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
      canvas.toBlob(
        (blob) => resolve(blob
          ? new File([blob], file.name.replace(/\.[^.]+$/, ".jpg"), { type: "image/jpeg" })
          : file),
        "image/jpeg", 0.92
      );
    };
    img.onerror = () => { URL.revokeObjectURL(objUrl); resolve(file); };
    img.src = objUrl;
  });
}

// 공용 이미지 업로드 — 성공 시 URL, 실패 시 throw
async function uploadImageFile(file: File): Promise<string> {
  const resized = await resizeImage(file);
  const fd = new FormData();
  fd.append("file", resized);
  const r = await fetch("/api/admin/upload", { method: "POST", body: fd });
  const json = await r.json();
  if (!r.ok) throw new Error(json.error ?? "업로드 실패");
  return json.url as string;
}

// 대표 이미지 업로드 필드 (클릭 + 드래그&드롭)
function ImageField({ value, onChange }: { value: string; onChange: (url: string) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [err, setErr] = useState("");
  const [dragging, setDragging] = useState(false);

  async function handleFile(file: File) {
    if (!file.type.startsWith("image/")) { setErr("이미지 파일만 업로드 가능합니다."); return; }
    setErr(""); setUploading(true);
    try {
      onChange(await uploadImageFile(file));
    } catch (e) {
      setErr(e instanceof Error ? e.message : "업로드 실패");
    } finally { setUploading(false); }
  }

  return (
    <div>
      <div
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={(e) => { e.preventDefault(); setDragging(false); }}
        onDrop={(e) => { e.preventDefault(); setDragging(false); const f = e.dataTransfer.files?.[0]; if (f) handleFile(f); }}
        onClick={() => !uploading && ref.current?.click()}
        className={`relative rounded-xl overflow-hidden border-2 transition-all cursor-pointer aspect-[4/3] ${
          dragging ? "border-[#E5541B] bg-orange-50" :
          value ? "border-gray-200 hover:border-gray-300" :
                  "border-dashed border-gray-300 hover:border-blue-600"
        }`}
      >
        <input ref={ref} type="file" accept="image/*" className="hidden"
          onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFile(f); e.target.value = ""; }} />
        {value ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={value} alt="" className="absolute inset-0 w-full h-full object-cover" />
        ) : (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 pointer-events-none">
            <svg className={`w-7 h-7 ${dragging ? "text-[#E5541B]" : "text-gray-300"}`} fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5" />
            </svg>
            <p className="text-[11px] text-gray-400 text-center leading-snug px-2">클릭 또는 드래그<br/>(권장 4:3)</p>
          </div>
        )}
        {uploading && (
          <div className="absolute inset-0 bg-white/80 flex items-center justify-center">
            <span className="w-5 h-5 border-2 border-[#E5541B] border-t-transparent rounded-full animate-spin" />
          </div>
        )}
      </div>
      {value && (
        <button type="button" onClick={() => onChange("")} className="mt-1.5 text-[11px] text-red-400 hover:text-red-600">이미지 제거</button>
      )}
      {err && <p className="text-[11px] text-red-500 mt-1">{err}</p>}
    </div>
  );
}

// ── 리치 텍스트 에디터 (contentEditable 기반, 외부 라이브러리 없음) ──
function RichTextEditor({ value, onChange }: { value: string; onChange: (html: string) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  // 마운트 시 한 번만 초기값 주입(이후 JSX로 innerHTML 을 다루면 캐럿이 튐).
  useEffect(() => {
    if (ref.current) ref.current.innerHTML = value || "";
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const emit = () => onChange(ref.current?.innerHTML ?? "");
  const exec = (cmd: string, arg?: string) => {
    ref.current?.focus();
    document.execCommand(cmd, false, arg);
    emit();
  };

  const addLink = () => {
    const url = window.prompt("링크 URL 을 입력하세요", "https://");
    if (!url) return;
    const safe = /^https?:\/\//i.test(url) ? url : `https://${url}`;
    ref.current?.focus();
    const sel = window.getSelection();
    if (sel && sel.toString()) {
      document.execCommand("createLink", false, safe);
    } else {
      document.execCommand("insertHTML", false,
        `<a href="${safe}" target="_blank" rel="noopener noreferrer">${safe}</a>`);
    }
    emit();
  };

  const addImage = async (file: File) => {
    if (!file.type.startsWith("image/")) return;
    setUploading(true);
    try {
      const url = await uploadImageFile(file);
      ref.current?.focus();
      document.execCommand("insertHTML", false, `<img src="${url}" alt="" />`);
      emit();
    } catch {
      alert("이미지 업로드에 실패했습니다.");
    } finally { setUploading(false); }
  };

  const Btn = ({ onClick, label, title }: { onClick: () => void; label: React.ReactNode; title: string }) => (
    <button type="button" title={title} onMouseDown={(e) => e.preventDefault()} onClick={onClick}
      className="px-2.5 h-8 min-w-8 flex items-center justify-center text-[13px] text-gray-600 rounded hover:bg-white hover:text-[#303236] border border-transparent hover:border-gray-200 transition-colors">
      {label}
    </button>
  );

  return (
    <div className="border border-gray-200 rounded-lg overflow-hidden focus-within:border-blue-400">
      {/* 툴바 */}
      <div className="flex flex-wrap items-center gap-0.5 bg-gray-50 border-b border-gray-200 px-1.5 py-1">
        <Btn onClick={() => exec("bold")} label={<b>가</b>} title="굵게" />
        <Btn onClick={() => exec("underline")} label={<u>가</u>} title="밑줄" />
        <Btn onClick={() => exec("italic")} label={<i>가</i>} title="기울임" />
        <span className="w-px h-5 bg-gray-200 mx-1" />
        <Btn onClick={() => exec("formatBlock", "H2")} label="큰제목" title="큰 제목" />
        <Btn onClick={() => exec("formatBlock", "H3")} label="소제목" title="소제목" />
        <Btn onClick={() => exec("formatBlock", "P")} label="본문" title="본문" />
        <span className="w-px h-5 bg-gray-200 mx-1" />
        <Btn onClick={() => exec("insertUnorderedList")} label="• 목록" title="글머리 목록" />
        <Btn onClick={() => exec("insertOrderedList")} label="1. 목록" title="번호 목록" />
        <span className="w-px h-5 bg-gray-200 mx-1" />
        <Btn onClick={addLink} label="링크" title="링크 삽입" />
        <Btn onClick={() => fileRef.current?.click()} label={uploading ? "업로드…" : "사진"} title="사진 삽입" />
        <span className="w-px h-5 bg-gray-200 mx-1" />
        <Btn onClick={() => { exec("removeFormat"); exec("unlink"); }} label="서식지움" title="서식 지우기" />
        <input ref={fileRef} type="file" accept="image/*" className="hidden"
          onChange={(e) => { const f = e.target.files?.[0]; if (f) addImage(f); e.target.value = ""; }} />
      </div>
      {/* 입력 영역 */}
      <div
        ref={ref}
        contentEditable
        suppressContentEditableWarning
        onInput={emit}
        onBlur={emit}
        data-placeholder="상세 내용을 입력하세요. 위 도구로 제목·목록·링크·사진을 넣을 수 있습니다."
        className="pr-editor min-h-[240px] px-4 py-3 text-[14px] text-gray-800 leading-[1.9] focus:outline-none
          [&_h2]:text-xl [&_h2]:font-bold [&_h2]:text-[#303236] [&_h2]:my-2
          [&_h3]:text-base [&_h3]:font-bold [&_h3]:text-[#303236] [&_h3]:my-2
          [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_li]:mb-0.5
          [&_a]:text-blue-600 [&_a]:underline [&_img]:rounded-lg [&_img]:my-2 [&_img]:max-w-full [&_img]:h-auto"
      />
      <style>{`.pr-editor:empty:before{content:attr(data-placeholder);color:#9ca3af;}`}</style>
    </div>
  );
}

const SUB_BUTTON = "min-h-9 rounded-lg border border-slate-200 bg-white px-3 text-[13px] font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-30";
const PRIMARY = "min-h-9 rounded-lg bg-blue-600 px-4 text-[13px] font-semibold text-white hover:bg-blue-700 disabled:opacity-50";
const LABEL = "mb-1 block text-xs font-semibold text-gray-500";

export default function PrRoomManagePage() {
  const [config, setConfig] = useState<PrRoomConfig>(DEFAULT_PR_ROOM);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState("");
  const [panel, setPanel] = useState<"header" | "post" | null>(null);
  const [draft, setDraft] = useState<PrPost | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [dragFrom, setDragFrom] = useState<number | null>(null);

  useEffect(() => {
    // 못 불러왔을 때 기본값으로 저장해 기존 글을 덮어쓰지 않도록, 실패는 따로 표시한다.
    fetch("/api/admin/site-settings/pr_room")
      .then((r) => { if (!r.ok) throw new Error(); return r.json(); })
      .then((data) => setConfig(normalizePrRoom(data)))
      .catch(() => setLoadFailed(true))
      .finally(() => setLoading(false));
  }, []);

  const flash = (t: string) => { setToast(t); setTimeout(() => setToast(""), 2500); };

  // 전체 config 를 서버에 저장(순서대로 sort_order 재부여). 성공 여부 반환.
  const persist = async (next: PrRoomConfig, okMsg: string): Promise<boolean> => {
    // 날짜순 모드면 저장 시점에 날짜 최신순으로 재정렬(새 글·날짜 수정이 즉시 제자리를 찾음)
    const payload: PrRoomConfig = {
      ...next,
      posts: sortPosts(next.posts, next.order_mode).map((post, idx) => ({ ...post, sort_order: idx })),
    };
    setConfig(payload);
    setSaving(true);
    try {
      const r = await fetch("/api/admin/site-settings/pr_room", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      flash(r.ok ? okMsg : "저장에 실패했습니다.");
      return r.ok;
    } catch {
      flash("저장에 실패했습니다.");
      return false;
    } finally { setSaving(false); }
  };

  const setDraftField = (patch: Partial<PrPost>) => setDraft((d) => (d ? { ...d, ...patch } : d));

  // 편집 중인 글에 저장 안 한 내용이 있으면 버리기 전에 확인
  const canLeave = () => {
    if (panel !== "post" || !draft) return true;
    const saved = config.posts.find((p) => p.id === draft.id);
    const changed = saved
      ? JSON.stringify(saved) !== JSON.stringify(draft)
      : Boolean(draft.title || draft.summary || draft.body || draft.image_url || draft.link);
    return !changed || window.confirm("저장 안 한 변경을 버릴까요?");
  };
  const closePanel = () => { setPanel(null); setDraft(null); };
  const openNew = () => { if (!canLeave()) return; setDraft(emptyPost(config.posts.length)); setIsNew(true); setPanel("post"); };
  const openEdit = (post: PrPost) => { if (draft?.id === post.id || !canLeave()) return; setDraft({ ...post }); setIsNew(false); setPanel("post"); };
  const openHeader = () => { if (!canLeave()) return; setDraft(null); setPanel("header"); };

  // ── 목록 액션 (즉시 저장) ──
  const toggleVisible = (id: string) => {
    const posts = config.posts.map((p) => (p.id === id ? { ...p, is_visible: !p.is_visible } : p));
    const visible = posts.find((p) => p.id === id)!.is_visible;
    if (draft?.id === id) setDraftField({ is_visible: visible });
    persist({ ...config, posts }, visible ? "공개로 변경했습니다." : "숨김으로 변경했습니다.");
  };
  const movePost = (from: number, to: number) => {
    if (from === to || to < 0 || to >= config.posts.length) return;
    const posts = [...config.posts];
    const [moved] = posts.splice(from, 1);
    posts.splice(to, 0, moved);
    // 직접 순서를 바꾸면 수동 모드로 전환 — 이후 날짜와 무관하게 이 순서를 유지
    persist({ ...config, order_mode: "manual", posts }, "순서를 변경했습니다. (수동 순서)");
  };
  const resetToDateOrder = () => persist({ ...config, order_mode: "date" }, "날짜 최신순으로 정렬했습니다.");
  const removePost = (id: string) => {
    if (!window.confirm("이 소식을 삭제할까요? 되돌릴 수 없습니다.")) return;
    closePanel();
    persist({ ...config, posts: config.posts.filter((p) => p.id !== id) }, "삭제했습니다.");
  };

  const saveDraft = async () => {
    if (!draft) return;
    const posts = isNew && !config.posts.some((p) => p.id === draft.id)
      ? [draft, ...config.posts]
      : config.posts.map((p) => (p.id === draft.id ? draft : p));
    if (await persist({ ...config, posts }, "저장했습니다.")) setIsNew(false);
  };

  if (loading) return <div className="p-6 text-sm text-gray-400">불러오는 중...</div>;
  if (loadFailed) return <p role="alert" className="p-6 text-sm text-red-600">불러오지 못했습니다. 새로고침해 주세요.</p>;

  const visibleCount = config.posts.filter((p) => p.is_visible).length;
  const chips = [
    { key: "all", label: "전체", count: config.posts.length },
    { key: "visible", label: "공개", count: visibleCount },
    { key: "hidden", label: "숨김", count: config.posts.length - visibleCount },
    ...PR_CATEGORIES.map((c) => ({ key: c.value as string, label: c.label, count: config.posts.filter((p) => p.category === c.value).length })),
  ];
  const keyword = query.trim().toLowerCase();
  const rows = config.posts.filter((p) =>
    (filter === "all" || (filter === "visible" ? p.is_visible : filter === "hidden" ? !p.is_visible : p.category === filter))
    && (!keyword || `${p.title} ${p.summary}`.toLowerCase().includes(keyword)));
  const canDrag = filter === "all" && !keyword && !saving;
  const draftIndex = draft ? config.posts.findIndex((p) => p.id === draft.id) : -1;

  return (
    <div>
      <h2 className="sr-only">공지사항 관리</h2>
      <TabActions>
        <span role="status" className="text-xs font-medium text-slate-500">{toast}</span>
        <button type="button" className={SUB_BUTTON} onClick={openHeader}>페이지 상단 문구</button>
        <a href="/pr" target="_blank" rel="noopener noreferrer" className={`${SUB_BUTTON} flex items-center`}>화면 보기</a>
        <button type="button" className={PRIMARY} onClick={openNew}>소식 추가</button>
      </TabActions>

      <div className="mb-3 flex flex-wrap items-center gap-2">
        {chips.map((c) => (
          <button key={c.key} type="button" aria-pressed={filter === c.key} onClick={() => setFilter(c.key)}
            className={`flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-[13px] font-semibold ${filter === c.key ? "border-blue-600 bg-blue-50 text-blue-700" : "border-slate-200 bg-white text-slate-600"}`}>
            {c.label}
            <span className="rounded-full bg-slate-100 px-1.5 text-[11px] text-slate-500">{c.count}</span>
          </button>
        ))}
        <input type="search" aria-label="소식 검색" placeholder="제목·요약 검색" value={query} onChange={(e) => setQuery(e.target.value)}
          className="ml-auto min-h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-[13px] focus:border-blue-500 focus:outline-none sm:w-56" />
      </div>

      <div className={`grid items-start gap-4 ${panel ? "xl:grid-cols-[minmax(0,1fr)_420px]" : ""}`}>
        <div className="min-w-0">
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full min-w-[520px] table-fixed text-[13px]">
              <thead className="bg-slate-50 text-xs text-slate-500">
                <tr>
                  <th className="w-9 py-2"><span className="sr-only">순서</span></th>
                  <th className="w-16 px-1 py-2 text-left font-semibold">이미지</th>
                  <th className="w-24 px-2 py-2 text-left font-semibold">분류</th>
                  <th className="px-2 py-2 text-left font-semibold">제목</th>
                  <th className="w-24 px-2 py-2 text-left font-semibold">날짜</th>
                  <th className="w-16 px-2 py-2 text-left font-semibold">공개</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((post) => {
                  const i = config.posts.indexOf(post);
                  return (
                    <tr key={post.id} draggable={canDrag}
                      onDragStart={() => setDragFrom(i)}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={() => { if (dragFrom !== null) movePost(dragFrom, i); setDragFrom(null); }}
                      onDragEnd={() => setDragFrom(null)}
                      onClick={() => openEdit(post)}
                      className={`cursor-pointer border-t border-slate-100 ${draft?.id === post.id ? "bg-blue-50" : "hover:bg-slate-50"}`}>
                      <td className={`text-center ${canDrag ? "cursor-grab text-slate-300" : "text-slate-200"}`} aria-hidden>⠿</td>
                      <td className="px-1 py-1.5">
                        {post.image_url
                          // eslint-disable-next-line @next/next/no-img-element
                          ? <img src={post.image_url} alt="" className="h-9 w-12 rounded object-cover" />
                          : <span className="block h-9 w-12 rounded bg-slate-100" />}
                      </td>
                      <td className="px-2">
                        <span className={`rounded px-1.5 py-0.5 text-[11px] font-semibold ${post.category === "press" ? "bg-orange-50 text-[#c4430f]" : "bg-slate-100 text-slate-600"}`}>{prCategoryLabel(post.category)}</span>
                      </td>
                      <td className="px-2">
                        <button type="button" onClick={(e) => { e.stopPropagation(); openEdit(post); }}
                          className={`block w-full truncate text-left font-semibold ${post.is_visible ? "text-slate-800" : "text-slate-400"}`}>
                          {post.title || "(제목 없음)"}
                        </button>
                        <span className="block truncate text-xs text-slate-400">{post.link ? "외부링크 · " : ""}{post.summary}</span>
                      </td>
                      <td className="px-2 text-slate-500">{post.date || "미입력"}</td>
                      <td className="px-2"><AdminSwitch checked={post.is_visible} label={`${post.title || "소식"} 공개`} disabled={saving} onChange={() => toggleVisible(post.id)} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {rows.length === 0 && (
              <p className="border-t border-slate-100 p-10 text-center text-[13px] text-slate-400">
                {config.posts.length === 0 ? "등록된 소식이 없습니다. ‘소식 추가’를 눌러 시작하세요." : "조건에 맞는 소식이 없습니다."}
              </p>
            )}
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
            <span>
              {config.order_mode === "date" ? "정렬: 날짜 최신순 자동 (끌어서 순서를 바꾸면 수동 순서)" : "정렬: 수동 순서"}
              {!canDrag && !saving ? " · 순서 변경은 ‘전체’에서 검색 없이" : ""}
            </span>
            {config.order_mode === "manual" && (
              <button type="button" onClick={resetToDateOrder} disabled={saving} className="min-h-9 font-semibold text-blue-600 disabled:opacity-50">날짜순으로 되돌리기</button>
            )}
          </div>
        </div>

        {panel && (
          <aside className="order-first rounded-xl border border-slate-200 bg-white xl:order-none xl:sticky xl:top-16 xl:max-h-[calc(100vh-90px)] xl:overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2">
              <h3 className="text-sm font-bold text-slate-900">{panel === "header" ? "페이지 상단 문구" : isNew ? "새 소식" : "소식 수정"}</h3>
              <div className="flex gap-2">
                {panel === "post" && !isNew && canDrag && (
                  <>
                    <button type="button" className={SUB_BUTTON} disabled={draftIndex <= 0} onClick={() => movePost(draftIndex, draftIndex - 1)}>위로</button>
                    <button type="button" className={SUB_BUTTON} disabled={draftIndex >= config.posts.length - 1} onClick={() => movePost(draftIndex, draftIndex + 1)}>아래로</button>
                  </>
                )}
                <button type="button" className={SUB_BUTTON} onClick={() => { if (canLeave()) closePanel(); }}>닫기</button>
              </div>
            </div>

            {panel === "header" && (
              <div className="space-y-3 p-4">
                <label className={LABEL}>제목
                  <input className={`${INPUT} mt-1 font-normal`} value={config.title} onChange={(e) => setConfig((p) => ({ ...p, title: e.target.value }))} />
                </label>
                <label className={LABEL}>부제 (줄바꿈 가능)
                  <textarea rows={3} className={`${INPUT} mt-1 resize-none font-normal`} value={config.subtitle} onChange={(e) => setConfig((p) => ({ ...p, subtitle: e.target.value }))} />
                </label>
                <div className="flex justify-end">
                  <button type="button" className={PRIMARY} disabled={saving} onClick={() => persist(config, "상단 문구를 저장했습니다.")}>{saving ? "저장 중..." : "저장"}</button>
                </div>
              </div>
            )}

            {panel === "post" && draft && (
              <div key={draft.id} className="space-y-3 p-4">
                <div>
                  <span className={LABEL}>대표 이미지</span>
                  <div className="w-44"><ImageField value={draft.image_url} onChange={(url) => setDraftField({ image_url: url })} /></div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <label className={LABEL}>분류
                    <select className={`${INPUT} mt-1 font-normal`} value={draft.category} onChange={(e) => setDraftField({ category: e.target.value as PrCategory })}>
                      {PR_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                    </select>
                  </label>
                  <div>
                    <span className={LABEL}>날짜</span>
                    <div className="flex gap-1.5">
                      {/* 캘린더 선택 — 저장 형식은 기존과 같은 "YYYY.MM.DD" */}
                      <input type="date" aria-label="날짜" className={INPUT} value={dateToIso(draft.date)} onChange={(e) => setDraftField({ date: isoToDate(e.target.value) })} />
                      <button type="button" className={`${SUB_BUTTON} flex-shrink-0`}
                        onClick={() => setDraftField({ date: isoToDate(new Date().toLocaleDateString("sv-SE")) })}>오늘</button>
                    </div>
                  </div>
                </div>
                <label className={LABEL}>제목
                  <input className={`${INPUT} mt-1 font-normal`} value={draft.title} placeholder="소식 제목" onChange={(e) => setDraftField({ title: e.target.value })} />
                </label>
                <label className={LABEL}>요약 (카드·목록 표시)
                  <input className={`${INPUT} mt-1 font-normal`} value={draft.summary} placeholder="한 줄 요약" onChange={(e) => setDraftField({ summary: e.target.value })} />
                </label>
                <div>
                  <span className={LABEL}>본문 (상세 페이지)</span>
                  <RichTextEditor value={draft.body} onChange={(html) => setDraftField({ body: html })} />
                </div>
                <label className={LABEL}>외부 링크 (선택)
                  <input className={`${INPUT} mt-1 font-mono font-normal`} value={draft.link} placeholder="https://instagram.com/..." onChange={(e) => setDraftField({ link: e.target.value })} />
                </label>
                <p className="!mt-1 text-[11px] text-gray-400">입력하면 카드 클릭 시 이 링크로 이동(새 탭)합니다.</p>
                <label className="flex min-h-9 w-fit cursor-pointer items-center gap-2 text-[13px] text-gray-600">
                  <input type="checkbox" checked={draft.is_visible} onChange={(e) => setDraftField({ is_visible: e.target.checked })} className="h-4 w-4 accent-blue-600" />
                  저장 시 공개
                </label>
                <div className="flex items-center justify-between border-t border-slate-100 pt-3">
                  {!isNew
                    ? <button type="button" className="min-h-9 text-xs font-semibold text-red-500" disabled={saving} onClick={() => removePost(draft.id)}>삭제</button>
                    : <span />}
                  <div className="flex gap-2">
                    <button type="button" className={SUB_BUTTON} onClick={() => { if (canLeave()) closePanel(); }}>취소</button>
                    <button type="button" className={PRIMARY} disabled={saving} onClick={saveDraft}>{saving ? "저장 중..." : "저장"}</button>
                  </div>
                </div>
              </div>
            )}
          </aside>
        )}
      </div>
    </div>
  );
}
