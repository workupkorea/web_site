"use client";

// 영역별 편집 칸
import { useState } from "react";
import CasesTab from "./CasesTab";
import ProductPicker from "./ProductPicker";
import type { TabProps } from "./UniformAdmin";
import { BUTTON, ImageField, RowActions, TextField, Thumb, move, type CatalogItem } from "./ui";
import { UNIFORM_HERO_MODEL_LIMIT, uniformBenefitValues, type UniformCopy, type UniformSectionId } from "@/lib/uniform";
import { appendUniformPicks } from "@/lib/uniform-codes";

type Props = TabProps & { id: UniformSectionId; onOpenProducts: () => void };

export default function SectionEditor({ id, onOpenProducts, ...props }: Props) {
  const { config, catalog, update } = props;
  const { copy, rules, products } = config;
  const change = (patch: Partial<UniformCopy>) => update({ copy: { ...copy, ...patch } });
  const [picking, setPicking] = useState(false);

  // 배너에서 누르면 상품 상세로 가므로, 노출 목록에 없는 상품은 함께 담는다.
  const addModels = (items: CatalogItem[]) => update({
    products: appendUniformPicks(products, items),
    copy: { ...copy, heroModels: [...copy.heroModels, ...items.map((item) => item.id)] },
  });

  if (id === "hero") {
    const nameOf = (productId: string) => catalog.find((item) => item.id === productId)?.name ?? "알 수 없는 상품";
    return (
      <>
        <TextField label="제목 첫 줄" value={copy.heroTitle1} onChange={(heroTitle1) => change({ heroTitle1 })} />
        <TextField label="제목 둘째 줄" value={copy.heroTitle2} onChange={(heroTitle2) => change({ heroTitle2 })} />
        <TextField label="설명 (비우면 숨김)" value={copy.heroSubtitle} onChange={(heroSubtitle) => change({ heroSubtitle })} />
        <p className="text-xs font-semibold text-slate-500">배너 모델 (왼쪽부터, 최대 {UNIFORM_HERO_MODEL_LIMIT}명) · 한 명씩 4초마다 자동으로 바뀝니다.</p>
        <ul className="space-y-1">
          {copy.heroModels.map((productId, index) => (
            <li key={productId} className="flex min-w-0 items-center gap-2 rounded-lg border border-slate-200 py-1 pl-2 pr-1 text-sm">
              <Thumb url={catalog.find((item) => item.id === productId)?.image ?? ""} />
              <span className="line-clamp-2 min-w-0 flex-1 leading-snug" title={nameOf(productId)}>{index + 1}. {nameOf(productId)}</span>
              <RowActions
                index={index} count={copy.heroModels.length} name={nameOf(productId)}
                onMove={(delta) => change({ heroModels: move(copy.heroModels, index, delta) })}
                onRemove={() => change({ heroModels: copy.heroModels.filter((model) => model !== productId) })}
              />
            </li>
          ))}
        </ul>
        {copy.heroModels.length < UNIFORM_HERO_MODEL_LIMIT ? (
          <button type="button" className={BUTTON} onClick={() => setPicking(true)}>상품 검색해서 모델 추가</button>
        ) : (
          <p className="text-xs text-slate-500">{UNIFORM_HERO_MODEL_LIMIT}명이 모두 찼습니다. 바꾸려면 먼저 삭제해 주세요.</p>
        )}
        {picking && (
          <ProductPicker
            title="배너 모델 검색" catalog={catalog} addedIds={new Set(copy.heroModels)} limit={UNIFORM_HERO_MODEL_LIMIT - copy.heroModels.length}
            note={`${UNIFORM_HERO_MODEL_LIMIT - copy.heroModels.length}명까지 고를 수 있습니다. 배경이 연회색인 모델 사진이 자연스럽고, 노출 목록에 없는 상품은 함께 추가됩니다.`}
            onAdd={addModels} onClose={() => setPicking(false)}
          />
        )}
      </>
    );
  }

  if (id === "benefits") {
    const values = uniformBenefitValues(rules);
    return (
      <>
        <p className="text-xs text-slate-500">값을 비우면 견적 규칙에서 자동으로 정해집니다.</p>
        {copy.benefits.map((benefit, index) => {
          const set = (patch: Partial<typeof benefit>) => change({ benefits: copy.benefits.map((b, i) => (i === index ? { ...b, ...patch } : b)) });
          return (
            <div key={index} className="grid grid-cols-[minmax(0,1fr)_minmax(0,2fr)_minmax(0,3fr)] items-end gap-2">
              <TextField label="값" value={benefit.value ?? ""} placeholder={`${values[index].value}${values[index].unit}`} onChange={(value) => set({ value })} />
              <TextField label="제목" value={benefit.label} onChange={(label) => set({ label })} />
              <TextField label="설명" value={benefit.desc} onChange={(desc) => set({ desc })} />
            </div>
          );
        })}
      </>
    );
  }

  if (id === "products") {
    return (
      <>
        <p className="text-sm text-slate-600">노출 상품 {products.length}개. 상품과 재고, 순서는 상품·재고 탭에서 바꿉니다.</p>
        <label className="flex min-h-11 items-center gap-2 text-sm font-semibold text-slate-800">
          <input type="checkbox" role="switch" className="h-5 w-5" checked={config.showCategories} onChange={(event) => update({ showCategories: event.target.checked })} />
          카테고리 영역 표시 {config.showCategories ? "ON" : "OFF"}
        </label>
        <p className="text-xs font-semibold text-slate-500">목적별 항목 · 상품에 지정하는 것은 상품·재고 탭의 ‘목적 지정’에서 합니다.</p>
        {config.purposes.map((purpose, index) => (
          <div key={purpose.id} className="flex items-end gap-2">
            <TextField
              className="min-w-0 flex-1" label={`목적 ${index + 1}`} value={purpose.name}
              onChange={(name) => update({ purposes: config.purposes.map((p) => (p.id === purpose.id ? { ...p, name } : p)) })}
            />
            <RowActions
              index={index} count={config.purposes.length} name={purpose.name}
              onMove={(delta) => update({ purposes: move(config.purposes, index, delta) })}
              onRemove={() => {
                if (!window.confirm(`‘${purpose.name}’ 목적을 삭제할까요? 상품에 지정한 것도 함께 풀립니다.`)) return;
                update({
                  purposes: config.purposes.filter((p) => p.id !== purpose.id),
                  products: products.map((p) => ({ ...p, purposes: p.purposes?.filter((id) => id !== purpose.id) })),
                });
              }}
            />
          </div>
        ))}
        <button type="button" className={BUTTON} onClick={() => update({ purposes: [...config.purposes, { id: `purpose-${Date.now()}`, name: "새 목적" }] })}>목적 추가</button>
        <button type="button" className={BUTTON} onClick={onOpenProducts}>상품·재고 탭 열기</button>
      </>
    );
  }

  if (id === "methods") {
    return (
      <>
        <p className="text-xs text-slate-500">원단에 작업한 로고의 가까운 사진을 올립니다. 이름·설명·작업비는 견적 규칙 탭에서 바꿉니다.</p>
        <div className="grid grid-cols-[repeat(auto-fill,minmax(108px,1fr))] gap-2 [&>div]:w-auto [&>div]:min-w-0">
          {rules.methods.map((method) => (
            <ImageField
              key={method.id} label={method.name} value={method.image}
              // 사진 변경은 견적 규칙 확정 여부와 무관하다.
              onChange={(image) => update({ rules: { ...rules, methods: rules.methods.map((m) => (m.id === method.id ? { ...m, image } : m)) } })}
            />
          ))}
        </div>
      </>
    );
  }

  if (id === "cases") return <CasesTab {...props} />;

  if (id === "steps") {
    return (
      <PairList
        name="단계" addLabel="단계 추가" firstLabel="제목" secondLabel="설명"
        items={copy.steps.map((step) => [step.title, step.desc])}
        onChange={(items) => change({ steps: items.map(([title, desc]) => ({ title, desc })) })}
      />
    );
  }

  if (id === "faq") {
    return (
      <PairList
        name="질문" addLabel="질문 추가" firstLabel="질문" secondLabel="답"
        items={copy.faq.map((item) => [item.q, item.a])}
        onChange={(items) => change({ faq: items.map(([q, a]) => ({ q, a })) })}
      />
    );
  }

  return (
    <>
      <TextField label="제목" value={copy.closingTitle} onChange={(closingTitle) => change({ closingTitle })} />
      <TextField label="설명" value={copy.closingText} onChange={(closingText) => change({ closingText })} />
    </>
  );
}

/** 두 칸짜리 항목 목록(진행 순서·FAQ). 항목이 없으면 화면에서 숨겨진다. */
function PairList({ name, addLabel, firstLabel, secondLabel, items, onChange }: {
  name: string; addLabel: string; firstLabel: string; secondLabel: string;
  items: string[][]; onChange: (items: string[][]) => void;
}) {
  const set = (index: number, column: number, value: string) =>
    onChange(items.map((item, i) => (i === index ? item.map((v, c) => (c === column ? value : v)) : item)));
  return (
    <>
      {items.map(([first, second], index) => (
        <div key={index} className="space-y-1 rounded-lg border border-slate-200 p-2">
          <div className="flex flex-wrap items-end gap-2">
            <TextField className="min-w-40 flex-1" label={`${index + 1}. ${firstLabel}`} value={first} onChange={(value) => set(index, 0, value)} />
            <RowActions
              index={index} count={items.length} name={`${name} ${index + 1}`}
              onMove={(delta) => onChange(move(items, index, delta))}
              onRemove={() => onChange(items.filter((_, i) => i !== index))}
            />
          </div>
          <TextField label={secondLabel} value={second} onChange={(value) => set(index, 1, value)} />
        </div>
      ))}
      <button type="button" className={BUTTON} onClick={() => onChange([...items, ["", ""]])}>{addLabel}</button>
    </>
  );
}
