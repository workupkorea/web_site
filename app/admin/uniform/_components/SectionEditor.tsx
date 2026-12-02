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
        <p className="text-xs font-semibold text-slate-500">배너 모델 (왼쪽부터, 최대 {UNIFORM_HERO_MODEL_LIMIT}명) · 휴대폰에는 가운데 3명 안팎이 보입니다.</p>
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
            note={`${UNIFORM_HERO_MODEL_LIMIT - copy.heroModels.length}명까지 고를 수 있습니다. 배경이 연회색인 상의 모델 사진이 자연스럽고, 노출 목록에 없는 상품은 함께 추가됩니다.`}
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
        <p className="text-xs text-slate-500">큰 글자는 견적 규칙에서 자동으로 정해집니다.</p>
        {copy.benefits.map((benefit, index) => {
          const set = (patch: Partial<typeof benefit>) => change({ benefits: copy.benefits.map((b, i) => (i === index ? { ...b, ...patch } : b)) });
          return (
            <div key={index} className="grid grid-cols-[64px_minmax(0,2fr)_minmax(0,3fr)] items-end gap-2">
              <strong className="flex min-h-9 items-center text-base">{values[index].value}{values[index].unit}</strong>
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
