"use client";

import { useEffect, useRef, useState, type FormEvent, type RefObject } from "react";
import {
  GOLDENBELL_PROMO_PATH,
  GOLDENBELL_PROMO_SECTION,
  normalizePromoConfig,
  MAX_CUSTOM_SECTIONS,
  PROMO_FIELDS,
  PROMO_SECTIONS,
  renderPromoHtml,
  type PromoConfig,
  type PromoDevice,
  type PromoSection,
} from "@/app/goldenbell/promo";

const SETTINGS_URL = `/api/admin/site-settings/${GOLDENBELL_PROMO_SECTION}`;
const INPUT_CLASS = "mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-normal focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20";
// PC 에서도 모바일 화면 그대로 보여주므로 미리보기는 모바일 폭 하나다.
const PREVIEW_WIDTH = 390;
const BASIC = "basic"; // 섹션 목록의 '기본 문구'
const ACTION_CLASS = "inline-flex min-h-11 items-center justify-center rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50";
const CARD_CLASS = "min-w-0 rounded-xl border border-slate-200 bg-white p-4";
const rowClass = (active: boolean) => `flex items-center gap-2 rounded-lg border px-3 ${active ? "border-blue-200 bg-blue-50 text-blue-700" : "border-transparent text-slate-700"}`;

function PromoPreview({ html, panelRef }: { html: string; panelRef: RefObject<HTMLElement | null> }) {
  const [panelWidth, setPanelWidth] = useState(0);
  const viewport = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = viewport.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setPanelWidth(entry.contentRect.width));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const scale = panelWidth ? Math.min(1, panelWidth / PREVIEW_WIDTH) : 1;

  return (
    <section ref={panelRef} tabIndex={-1} aria-labelledby="promo-preview" className="min-w-0 scroll-mt-3 overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className="flex min-h-11 items-center border-b border-slate-200 px-4 py-2">
        <h2 id="promo-preview" className="text-sm font-semibold text-slate-700">안내 페이지 미리보기</h2>
      </div>
      <div ref={viewport} className="relative h-[min(82dvh,64rem)] min-h-80 overflow-hidden bg-slate-100">
        <iframe
          title="연말 이벤트 안내 페이지 미리보기"
          sandbox=""
          srcDoc={html}
          className="absolute top-0 block max-w-none origin-top-left"
          style={{ width: PREVIEW_WIDTH, height: `${100 / scale}%`, left: Math.max(0, (panelWidth - PREVIEW_WIDTH * scale) / 2), transform: `scale(${scale})` }}
        />
      </div>
    </section>
  );
}

export default function PromotionGuidePage() {
  const [config, setConfig] = useState<PromoConfig | null>(null);
  const [published, setPublished] = useState<PromoConfig | null>(null);
  const [previewHtml, setPreviewHtml] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [loadError, setLoadError] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null);
  const previewRef = useRef<HTMLElement>(null);
  const [selectedId, setSelectedId] = useState(BASIC);

  useEffect(() => {
    const controller = new AbortController();
    fetch(SETTINGS_URL, { signal: controller.signal, cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error("Failed to load promotion settings");
        return normalizePromoConfig(await response.json());
      })
      .then((saved) => {
        if (controller.signal.aborted) return;
        setConfig(saved);
        setPublished(saved);
        setPreviewHtml(renderPromoHtml(saved));
      })
      .catch(() => {
        if (!controller.signal.aborted) setLoadError(true);
      });
    return () => controller.abort();
  }, [attempt]);

  const dirty = JSON.stringify(config) !== JSON.stringify(published);

  function updateConfig(next: PromoConfig) {
    setConfig(next);
    setNotice(null);
  }

  function updateVisibility(key: PromoSection, device: PromoDevice, checked: boolean) {
    if (!config) return;
    const next = { ...config, sections: { ...config.sections, [key]: { ...config.sections[key], [device]: checked } } };
    updateConfig(next);
    setPreviewHtml(renderPromoHtml(next));
  }

  async function publish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!config || !dirty || saving) return;
    // 화면에는 고른 항목만 보이므로, 비어 있는 항목으로 옮겨 알려준다.
    if (PROMO_FIELDS.some((field) => !config[field.key].trim())) {
      setSelectedId(BASIC);
      setNotice({ text: "기본 문구를 모두 입력해 주세요.", error: true });
      return;
    }
    const empty = config.customSections.find(({ title, body }) => !title.trim() || !body.trim());
    if (empty) {
      setSelectedId(empty.id);
      setNotice({ text: "추가 섹션의 제목과 본문을 입력해 주세요.", error: true });
      return;
    }
    const next = normalizePromoConfig(config);
    setSaving(true);
    setNotice(null);
    try {
      const response = await fetch(SETTINGS_URL, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(next),
      });
      if (!response.ok) throw new Error("Failed to publish promotion settings");
      setConfig(next);
      setPublished(next);
      setPreviewHtml(renderPromoHtml(next));
      setNotice({ text: "공개 안내 페이지에 반영했습니다." });
    } catch {
      setNotice({ text: "저장하지 못했습니다. 다시 시도해 주세요.", error: true });
    } finally {
      setSaving(false);
    }
  }

  const custom = config?.customSections.find((item) => item.id === selectedId);

  function updateCustom(id: string, change: Partial<PromoConfig["customSections"][number]>) {
    if (!config) return;
    updateConfig({ ...config, customSections: config.customSections.map((item) => item.id === id ? { ...item, ...change } : item) });
  }

  function addSection() {
    if (!config) return;
    const id = crypto.randomUUID();
    updateConfig({ ...config, customSections: [...config.customSections, { id, title: "", body: "", visibility: { pc: true, mobile: true } }] });
    setSelectedId(id);
  }

  function removeSection(id: string) {
    if (!config) return;
    updateConfig({ ...config, customSections: config.customSections.filter((item) => item.id !== id) });
    setSelectedId(BASIC);
  }

  function refreshPreview() {
    if (!config) return;
    setPreviewHtml(renderPromoHtml(config));
    if (!window.matchMedia("(min-width: 1280px)").matches) {
      previewRef.current?.focus({ preventScroll: true });
      previewRef.current?.scrollIntoView({ block: "start" });
    }
  }

  return (
    <section className="min-w-0 space-y-3">
      <header className="flex flex-wrap items-center justify-end gap-2">
        <h2 className="sr-only">프로모션 안내</h2>
        <p className="mr-auto text-sm text-slate-600">저장하면 공개 안내 페이지에 바로 반영됩니다.</p>
        <a href={GOLDENBELL_PROMO_PATH} target="_blank" rel="noopener noreferrer" className={ACTION_CLASS}>공개 안내</a>
        <button type="button" disabled={!config} onClick={refreshPreview} className={ACTION_CLASS}>미리보기 갱신</button>
        <button type="submit" form="promo-form" disabled={!dirty || saving} className="min-h-11 rounded-lg bg-blue-700 px-4 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50">
          {saving ? "저장 중…" : "저장 및 공개 반영"}
        </button>
      </header>

      {notice && <p role={notice.error ? "alert" : "status"} className={`text-sm ${notice.error ? "text-rose-700" : "text-emerald-700"}`}>{notice.text}</p>}
      {loadError && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-rose-200 bg-white p-4 text-sm">
          <p role="alert" className="text-rose-700">안내 설정을 불러오지 못했습니다.</p>
          <button type="button" className="min-h-11 font-semibold text-blue-700" onClick={() => { setLoadError(false); setAttempt(attempt + 1); }}>
            다시 불러오기
          </button>
        </div>
      )}
      {!config && !loadError && <p role="status" className="text-sm text-slate-600">안내 설정을 불러오는 중입니다.</p>}

      {config && (
        <form id="promo-form" onSubmit={publish} className="min-w-0">
          <fieldset disabled={saving} className="grid min-w-0 items-start gap-3 md:grid-cols-[14rem_minmax(0,1fr)] xl:grid-cols-[14rem_minmax(0,1fr)_minmax(0,390px)]">
            <legend className="sr-only">안내 문구 설정</legend>

            <nav aria-label="섹션 목록" className={CARD_CLASS}>
              <div className="flex justify-between pb-2 text-sm"><h2 className="font-bold text-slate-800">섹션 목록</h2><span className="text-slate-500">공개</span></div>
              <ul className="space-y-1">
                <li className={rowClass(selectedId === BASIC)}>
                  <button type="button" aria-pressed={selectedId === BASIC} onClick={() => setSelectedId(BASIC)} className="min-h-11 flex-1 text-left text-sm font-semibold">기본 문구</button>
                  <span className="text-xs text-slate-500">필수</span>
                </li>
                {PROMO_SECTIONS.map(({ key, label }) => (
                  <li key={key} className={rowClass(false)}>
                    <label className="flex min-h-11 flex-1 cursor-pointer items-center justify-between gap-2 text-sm">
                      {label}
                      <input type="checkbox" checked={config.sections[key].mobile} onChange={(event) => updateVisibility(key, "mobile", event.target.checked)} className="size-4 accent-blue-700" />
                    </label>
                  </li>
                ))}
              </ul>
              {config.customSections.length > 0 && <h3 className="mt-3 border-t border-slate-200 pt-3 text-xs font-semibold text-slate-500">추가 섹션</h3>}
              <ul className="mt-1 space-y-1">
                {config.customSections.map((section, index) => (
                  <li key={section.id} className={rowClass(selectedId === section.id)}>
                    <button type="button" aria-pressed={selectedId === section.id} onClick={() => setSelectedId(section.id)} className="min-h-11 min-w-0 flex-1 truncate text-left text-sm">
                      {section.title.trim() || `새 섹션 ${index + 1}`}
                    </button>
                    <label className="flex min-h-11 cursor-pointer items-center">
                      <input type="checkbox" aria-label={`추가 섹션 ${index + 1} 공개`} checked={section.visibility.mobile} className="size-4 accent-blue-700"
                        onChange={(event) => updateCustom(section.id, { visibility: { ...section.visibility, mobile: event.target.checked } })} />
                    </label>
                  </li>
                ))}
              </ul>
              <button type="button" disabled={config.customSections.length >= MAX_CUSTOM_SECTIONS} onClick={addSection} className={ACTION_CLASS + " mt-3 w-full border-dashed"}>
                + 섹션 추가
              </button>
            </nav>

            <div className={CARD_CLASS + " space-y-4"}>
              {custom ? (
                <>
                  <h2 className="text-base font-bold text-slate-800">추가 섹션</h2>
                  <label key={custom.id + "-title"} className="block text-sm font-semibold text-slate-700">
                    <span className="flex justify-between">제목<span className="font-normal tabular-nums text-slate-500">{custom.title.length}/80</span></span>
                    <input value={custom.title} onChange={(event) => updateCustom(custom.id, { title: event.target.value })} maxLength={80} required className={INPUT_CLASS} />
                  </label>
                  <label key={custom.id + "-body"} className="block text-sm font-semibold text-slate-700">
                    <span className="flex justify-between">본문<span className="font-normal tabular-nums text-slate-500">{custom.body.length}/1200</span></span>
                    <textarea value={custom.body} onChange={(event) => updateCustom(custom.id, { body: event.target.value })} maxLength={1200} required rows={8} className={INPUT_CLASS} />
                  </label>
                  <button type="button" onClick={() => removeSection(custom.id)} className="min-h-11 text-sm font-semibold text-rose-700">섹션 삭제</button>
                </>
              ) : (
                <>
                  <h2 className="text-base font-bold text-slate-800">기본 문구</h2>
                  {PROMO_FIELDS.map((field) => {
                    const id = `promo-field-${field.key}`;
                    const props = { id, name: field.key, maxLength: field.max, required: true, value: config[field.key], className: INPUT_CLASS };
                    const update = (value: string) => updateConfig({ ...config, [field.key]: value });
                    return (
                      <div key={field.key}>
                        <div className="flex justify-between text-sm">
                          <label htmlFor={id} className="font-semibold text-slate-700">{field.label}</label>
                          <span className="tabular-nums text-slate-500">{config[field.key].length}/{field.max}</span>
                        </div>
                        {"multiline" in field
                          ? <textarea {...props} rows={4} onChange={(event) => update(event.target.value)} />
                          : <input {...props} onChange={(event) => update(event.target.value)} />}
                      </div>
                    );
                  })}
                </>
              )}
            </div>

            <div className="min-w-0 md:col-span-2 xl:sticky xl:top-3 xl:col-span-1">
              <PromoPreview html={previewHtml} panelRef={previewRef} />
            </div>
          </fieldset>
        </form>
      )}
    </section>
  );
}
