"use client";

import { createPortal } from "react-dom";
import Link from "next/link";
import { MATE_STYLES } from "@/lib/mate";
import { mateActivityLabel } from "@/lib/mate-activities";
import { useMateSettingsSlot } from "./MateSettingsToggle";
import { useEffect, useId, useRef, useState, useTransition, type ReactNode } from "react";
import { saveInlineMateActivity, saveMateActivity, searchMateInventory } from "@/app/admin/mate/activities/actions";
import MateActionForm from "./MateActionForm";
import MateActivityImageField from "./MateActivityImageField";
import { MATE_RANDOM_COLOR, mateActivityImagesOf, mateActivityImageVersions, mateSizeLabels, validMateProductUrl, type MateActivity, type MateAdminActivityProduct, type MateInventoryProduct } from "@/lib/mate-activities";

const input = "min-h-10 w-full min-w-0 rounded-md border border-slate-300 bg-white px-3 py-2 font-normal";
const button = "inline-flex min-h-10 items-center rounded-md border border-slate-300 bg-white px-3 text-sm font-bold disabled:opacity-50";
// 켜고 끄는 작은 알약 버튼. 체크박스는 숨기고 선택 여부를 색으로 보여 준다.
const BTN_CHECK = "inline-flex min-h-9 items-center justify-center rounded-md border border-slate-300 bg-white px-3 text-sm font-bold text-slate-800 hover:bg-slate-50 disabled:opacity-50 cursor-pointer has-[:checked]:border-blue-800 has-[:checked]:bg-blue-50 has-[:checked]:text-blue-900 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-blue-800";
type ProductDraft = { id: string; name: string; sizes: string; colors: string; url: string; showUrl: boolean; cost: string; code: string };

function ProductField({ children }: { children: ReactNode }) {
  return <label className="grid gap-1 text-sm font-bold">{children}</label>;
}
function fromProduct(product: MateAdminActivityProduct): ProductDraft {
  return { id: product.id, name: product.name, sizes: mateSizeLabels(product.size_options.join(", ")).join(", "), colors: product.color_options.join(", "),
    url: product.product_url ?? "", showUrl: Boolean(product.product_url), cost: product.unit_cost?.toString() ?? "", code: product.source_code ?? "" };
}

function InventoryPicker({ select }: { select: (item: MateInventoryProduct) => void }) {
  const searchId = useId();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<MateInventoryProduct[]>([]);
  const [message, setMessage] = useState("");
  const [pending, startTransition] = useTransition();
  const pickerRef = useRef<HTMLDivElement>(null);
  const open = results.length > 0 || message !== "";

  function close() {
    setResults([]);
    setMessage("");
  }

  useEffect(() => {
    if (!open) return;
    // pointerdown이 아닌 click: 누르는 순간 목록이 접히면 아래 버튼이 밀려 클릭이 빗나간다.
    function closeOutside(event: MouseEvent) {
      if (!pickerRef.current?.contains(event.target as Node)) close();
    }
    document.addEventListener("click", closeOutside);
    return () => document.removeEventListener("click", closeOutside);
  }, [open]);

  function search() {
    startTransition(async () => {
      try {
        const outcome = await searchMateInventory(query);
        setResults(outcome.items);
        setMessage(outcome.error ?? (outcome.items.length ? "" : "일치하는 제품이 없습니다."));
      } catch {
        setMessage("입출고 리스트 검색을 다시 시도해 주세요.");
      }
    });
  }

  return (
    <div ref={pickerRef}
      onKeyDown={(event) => { if (event.key === "Escape" && open) { event.preventDefault(); close(); } }}>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
        <label htmlFor={searchId} className="sr-only">입출고 리스트에서 검색</label>
        <input id={searchId} type="search" aria-label="입출고 제품 검색어" className={input} value={query}
          onChange={(event) => { setQuery(event.target.value); if (!event.target.value) close(); }} placeholder="입출고 리스트에서 제품명·품번으로 찾기" maxLength={60}
          onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); search(); } }} />
        <button type="button" onClick={search} disabled={pending} className={button + " whitespace-nowrap"}>{pending ? "검색 중…" : "검색"}</button>
      </div>
      {message && <p role="status" className="mt-2 text-sm">{message}</p>}
      {results.length > 0 && <ul className="mt-2 overflow-hidden rounded-md border border-slate-200">
        <li className="grid grid-cols-[minmax(0,1fr)_7rem] bg-slate-50 text-xs font-bold text-slate-500">
          <span className="px-3 py-2">제품명 · 품번</span><span className="border-l border-slate-200 px-3 py-2 text-right">원가</span>
        </li>
        {results.map((item) => <li key={item.id}>
          <button type="button" data-dirty onClick={() => { select(item); close(); }} className="grid min-h-11 w-full grid-cols-[minmax(0,1fr)_7rem] text-left text-sm hover:bg-blue-50">
            <span className="min-w-0 px-3 py-2">{item.brand && item.brand + " "}<strong>{item.product_name}</strong> · {item.product_code}</span>
            <span className="border-l border-slate-200 px-3 py-2 text-right tabular-nums">{item.cost_price ? item.cost_price.toLocaleString("ko-KR") + "원" : "원가 미등록"}</span>
          </button>
        </li>)}
        <li className="flex justify-end pt-1"><button type="button" onClick={close} className="min-h-9 px-2 text-xs font-semibold text-slate-500 underline">결과 닫기</button></li>
      </ul>}
    </div>
  );
}

export default function MateActivityProductsField({ current, nextNumber, round, inline, collapseHref, defaultStyles }: {
  current: MateActivity | null; nextNumber: number; round: number; inline: boolean; collapseHref?: string;
  /** 새 회차에 미리 체크할 피드 스타일 */
  defaultStyles?: string[];
}) {
  const [products, setProducts] = useState<ProductDraft[]>(() => [
    { ...fromProduct({ id: "main", name: current?.product_name ?? "", size_options: current?.size_options ?? [],
      color_options: current?.color_options ?? [], product_url: current?.product_url ?? null,
      source_code: current?.source_code ?? null, unit_cost: current?.unit_cost ?? null }), showUrl: Boolean(current?.product_url) },
    ...(current?.additional_products ?? []).map(fromProduct),
  ]);

  const slot = useMateSettingsSlot();
  const totalImages = current ? mateActivityImageVersions(current).length : 0;
  const [showCommonImages, setShowCommonImages] = useState(Boolean(current && mateActivityImagesOf(current, null).length));
  const [published, setPublished] = useState(Boolean(current?.published));
  const today = new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Seoul" });
  const [responseDeadline, setResponseDeadline] = useState(current?.response_deadline ?? "");
  const [targetStyles, setTargetStyles] = useState<string[]>(defaultStyles ?? Object.keys(MATE_STYLES));
  const infoId = useId();
  const infoRef = useRef<HTMLTextAreaElement>(null);
  const formId = useId();
  const [showInfo, setShowInfo] = useState(Boolean(current?.product_info));
  const [infoTouched, setInfoTouched] = useState(false);
  const [linkTouched, setLinkTouched] = useState(false);

  function change(id: string, patch: Partial<ProductDraft>) {
    setProducts((previous) => previous.map((product) => product.id === id ? { ...product, ...patch } : product));
  }


  return (
    <MateActionForm formId={formId} action={inline ? saveInlineMateActivity : saveMateActivity} className="space-y-3"
      buttonClassName="inline-flex min-h-9 items-center justify-center rounded-md border border-slate-300 bg-white px-3 text-sm font-bold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
      submitLabel={current ? "회차 저장" : "활동 회차 등록"}
      successContent={inline && !current ? <p>회차 목록에서 등록한 회차를 열 수 있습니다.</p> : undefined}
      submitLeading={<>
        <label className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 whitespace-nowrap text-sm font-bold text-slate-700" title="제품을 지정한 메이트에게만 보입니다.">
          <input type="checkbox" name="published" value="yes" form={formId} checked={published} onChange={(event) => setPublished(event.target.checked)} className="size-4 accent-emerald-600" />공개
        </label>
        <label className="inline-flex min-h-9 items-center gap-1.5 whitespace-nowrap text-sm font-bold text-emerald-800">접수마감
          <input type="date" name="response_deadline" form={formId} value={responseDeadline} onChange={(event) => setResponseDeadline(event.target.value)} min={today}
            className="min-h-9 rounded-md border border-emerald-300 bg-emerald-50 px-2 text-sm font-bold text-emerald-900" title="이 날짜까지 응답을 받습니다. 비우면 기한이 없습니다." />
        </label>
        <label className="inline-flex min-h-9 items-center gap-1.5 whitespace-nowrap text-sm font-bold text-emerald-800">결과마감
          <input type="date" name="result_deadline" form={formId} defaultValue={current?.result_deadline ?? ""} min={responseDeadline > today ? responseDeadline : today}
            className="min-h-9 rounded-md border border-emerald-300 bg-emerald-50 px-2 text-sm font-bold text-emerald-900" title="접수마감일 이후 날짜만 고를 수 있습니다. 이 날짜까지 결과물 링크를 받습니다. 비우면 기한이 없습니다." />
        </label>
      </>}>
      {(controls) => <>
        <input type="hidden" name="round" value={round} />
        <input type="hidden" name="mode" value={current ? "edit" : "create"} />
        {current && <input type="hidden" name="activity_no" value={current.activity_no} />}
        <div className="space-y-2">
        <div className={current && slot ? "hidden" : "flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-md border border-slate-200 bg-white px-3 py-2"}>
          {current ? <span /> : <div className="flex items-center gap-2">
            {collapseHref && <Link href={collapseHref} scroll={false} aria-label="활동 회차 등록 닫기"
              className="inline-flex size-7 items-center justify-center rounded-md border border-slate-300 text-slate-600 hover:bg-slate-100">
              <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" className="size-4">
                <path d="m5 12 5-5 5 5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </Link>}
            <label className="inline-flex items-center gap-1.5 text-base font-black tracking-tight">
              <input type="number" name="activity_no" aria-label="등록할 활동 회차 번호" min={1} max={999} step={1}
                defaultValue={nextNumber} required
                className="h-8 w-16 rounded-md border border-slate-300 bg-white px-2 text-center text-sm font-bold" />
              회차 등록
            </label>
          </div>}
          {slot ? createPortal(controls, slot) : controls}
        </div>
        {!current && <fieldset className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-sm">
          <legend className="sr-only">회차 등록 대상</legend>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <span className="font-bold">회차 등록 대상</span>
            <label className="inline-flex items-center gap-1.5">
              <input type="checkbox" checked={targetStyles.length === Object.keys(MATE_STYLES).length}
                onChange={(event) => setTargetStyles(event.target.checked ? Object.keys(MATE_STYLES) : [])} />전체
            </label>
            {Object.entries(MATE_STYLES).map(([key, label]) => <label key={key} className="inline-flex items-center gap-1.5">
              <input type="checkbox" name="target_feed_styles" value={key} checked={targetStyles.includes(key)}
                onChange={(event) => setTargetStyles((previous) => event.target.checked ? [...previous, key] : previous.filter((style) => style !== key))} />{label}
            </label>)}
            <span className="ml-auto text-[11px] text-slate-500">선택한 스타일의 선정 메이트를 회차에 자동 등록합니다. 복수 선택 가능</span>
          </div>
        </fieldset>}
        <div className={`min-w-0 flex-1 space-y-2 rounded-md border border-blue-200 bg-blue-50 px-4 py-2${current && slot ? " !mt-0" : ""}`}>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-0">
            <label className="inline-flex min-h-8 cursor-pointer items-center gap-1.5 text-sm font-bold">
              <input type="checkbox" className="size-3.5 accent-blue-800" checked={showInfo} onChange={(event) => {
                setInfoTouched(true);
                setShowInfo(event.target.checked);
              }} />메이트 운영 설명
            </label>
            <label className="inline-flex min-h-8 cursor-pointer items-center gap-1.5 text-sm font-bold">
              <input type="checkbox" className="size-3.5 accent-blue-800" checked={products[0].showUrl} onChange={(event) => {
                setLinkTouched(true);
                change(products[0].id, { showUrl: event.target.checked });
              }} />제품 링크
            </label>
            <label className="inline-flex min-h-8 cursor-pointer items-center gap-1.5 text-sm font-bold">
              <input type="checkbox" className="size-3.5 accent-blue-800" checked={showCommonImages} onChange={(event) => setShowCommonImages(event.target.checked)} />공통 이미지
            </label>
            {products.length > 1 && <label className="inline-flex min-h-8 items-center gap-2 text-sm font-bold">메이트 선택
              <select name="product_pick_count" defaultValue={current?.product_pick_count && current.product_pick_count < products.length ? current.product_pick_count : 0}
                className="min-h-8 rounded-md border border-slate-300 bg-white px-2 text-sm font-bold">
                <option value={0}>지정한 제품을 모두 받기</option>
                {products.slice(1).map((_, index) => <option key={index} value={index + 1}>{products.length}개 중 {index + 1}개 고르기</option>)}
              </select>
            </label>}
            <span className="text-[11px] text-slate-500">설명·링크·공통 이미지는 모든 제품에 똑같이 보입니다</span>
          </div>
          {showInfo && <details open className="group/info text-sm font-bold">
            <summary className="flex cursor-pointer list-none items-center gap-1.5 py-1 [&::-webkit-details-marker]:hidden">
              <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" className="size-4 group-open/info:rotate-180"><path d="m5 8 5 5 5-5" strokeLinecap="round" strokeLinejoin="round" /></svg>
              메이트 운영 설명
            </summary>
            <div className="grid gap-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <label htmlFor={infoId} className="mr-2">메이트 운영 설명</label>
              {([["굵게", "**", "**"], ["제목", "\n## ", ""], ["목록", "\n- ", ""]] as const).map(([label, before, after]) =>
                <button key={label} type="button" data-dirty className={button + " !min-h-8 !px-2 text-xs"} onClick={() => {
                  const box = infoRef.current;
                  if (!box) return;
                  const { selectionStart: start, selectionEnd: end, value } = box;
                  box.setRangeText(before + (value.slice(start, end) || label) + after, start, end, "end");
                  setInfoTouched(true);
                  box.focus();
                }}>{label}</button>)}
              <span className="text-xs font-normal text-slate-500">**굵게**, ## 제목, - 목록</span>
            </div>
            <textarea id={infoId} ref={infoRef} className={input + " leading-relaxed"} name="product_info" maxLength={2000} rows={8} defaultValue={current?.product_info}
              onChange={() => setInfoTouched(true)} />
            </div>
          </details>}
          {showCommonImages && <MateActivityImageField round={round} activity={current?.activity_no ?? null} total={totalImages}
            versions={current ? mateActivityImagesOf(current, null) : []} label="공통 이미지" />}
          {products[0].showUrl && <label className="grid gap-1 text-sm font-bold">제품 링크
            <input className={input} name="product_url" type="url" maxLength={500} value={products[0].url}
              onChange={(event) => change(products[0].id, { url: event.target.value })} />
          </label>}
        </div>
        </div>
        <input name="additional_products" type="hidden" value={JSON.stringify(products.slice(1).map(({ id, name, sizes, colors, cost, code }) => ({
          id, name, sizes, colors, url: "", cost, code,
        })))} />
        {products.map((product, index) => {
          const main = index === 0;
          return (
            <div key={product.id} className={`grid gap-3 rounded-lg border border-l-4 bg-white p-4 shadow-sm md:grid-cols-[auto_minmax(0,1fr)] md:items-start [&>*:nth-child(n+3)]:col-span-full ${main ? "border-slate-200 border-l-blue-800" : "border-slate-200 border-l-slate-400"}`}>
              <div className="flex flex-wrap items-center gap-x-4 md:min-h-10">
                {main && current && <h2 className="text-sm font-bold">{mateActivityLabel(current)} 설정</h2>}
                <p className="text-sm font-black">{main ? "제품검색" : `추가 제품 ${index}`}{product.code && <span className="ml-2 font-normal text-slate-500">{product.code}</span>}</p>
                {!main && <button type="button" data-dirty className="min-h-9 text-sm font-semibold text-red-700 underline"
                  onClick={() => setProducts(products.filter((item) => item.id !== product.id))}>제품 제거</button>}
              </div>
              <div className="flex min-w-0 flex-wrap items-start gap-x-4 gap-y-2">
              <div className="min-w-[16rem] flex-1">
              <InventoryPicker select={(item) => {
                const url = item.detail_url && validMateProductUrl(item.detail_url) ? item.detail_url : "";
                if (main) setLinkTouched(true);
                change(product.id, { name: item.product_name, code: item.product_code, sizes: item.size ? mateSizeLabels(item.size).join(", ") : product.sizes,
                  colors: item.color || product.colors, cost: item.cost_price?.toString() || product.cost,
                  url, showUrl: main ? product.showUrl : Boolean(url || product.showUrl) });
              }} />
              </div>
              <MateActivityImageField round={round} activity={current?.activity_no ?? null} total={totalImages}
                productId={product.id} versions={current ? mateActivityImagesOf(current, product.id) : []} label="이 제품 이미지" />
              </div>
              {main && <>
                <input type="hidden" name="source_code" value={product.code} />
                <input type="hidden" name="product_link_edit" value={linkTouched ? "yes" : "no"} />
                <input type="hidden" name="product_info_edit" value={infoTouched ? "yes" : "no"} />
              </>}
              <div className="rounded-md border border-slate-200 bg-slate-50 p-3">
              <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-[2fr_1fr_1fr_1fr] xl:divide-x xl:divide-slate-200 xl:[&>label]:px-3 xl:[&>label:first-child]:pl-0 xl:[&>label:last-child]:pr-0">
                <ProductField><span className="flex flex-wrap items-center gap-x-2 gap-y-1">{main ? "제품명" : "추가 제품명"}
                  {main && <span className="text-xs font-normal text-slate-500">옵션은 쉼표로 구분 · 사이즈를 비우면 메이트가 직접 입력</span>}
                </span>
                  <input className={input} name={main ? "product_name" : undefined} value={product.name} maxLength={120} required
                    onChange={(event) => change(product.id, { name: event.target.value })} />
                </ProductField>
                <ProductField>선택 가능한 사이즈
                  <input className={input} name={main ? "size_options" : undefined} value={product.sizes} placeholder="예: S, M, L" maxLength={1200}
                    onChange={(event) => change(product.id, { sizes: event.target.value })} />
                </ProductField>
                <ProductField>
                  <span className="flex items-center justify-between gap-2">선택 가능한 컬러
                    <span className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-slate-700">
                      <input type="checkbox" checked={product.colors.trim() === MATE_RANDOM_COLOR}
                        onChange={(event) => change(product.id, { colors: event.target.checked ? MATE_RANDOM_COLOR : "" })} />랜덤 발송
                    </span>
                  </span>
                  <input className={input} name={main ? "color_options" : undefined} value={product.colors} placeholder="예: 블랙, 카키" maxLength={1200}
                    readOnly={product.colors.trim() === MATE_RANDOM_COLOR}
                    onChange={(event) => change(product.id, { colors: event.target.value })} />
                </ProductField>
                <ProductField>원가 (원)
                  {main && <input type="hidden" name="unit_cost" value={product.cost} />}
                  <input className={input} value={product.cost ? Number(product.cost).toLocaleString("ko-KR") : ""} type="text" inputMode="numeric"
                    onChange={(event) => change(product.id, { cost: event.target.value.replace(/\D/g, "").slice(0, 9) })} />
                </ProductField>
              </div>
              </div>
            </div>
          );
        })}
        <button type="button" data-dirty className="inline-flex min-h-11 w-full items-center justify-center rounded-lg border-2 border-dashed border-slate-300 bg-white text-sm font-bold text-slate-700 hover:border-blue-800 hover:text-blue-900 disabled:opacity-50" disabled={products.length >= 20} onClick={() => {
          setProducts([...products, { id: crypto.randomUUID(), name: "", sizes: "", colors: "", url: "", showUrl: false, cost: "", code: "" }]);
        }}>{"+ 제품 추가 "}({products.length}/20)</button>
      </>}
    </MateActionForm>
  );
}
