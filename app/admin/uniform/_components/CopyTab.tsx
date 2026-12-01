"use client";

import type { TabProps } from "./UniformAdmin";
import { BUTTON, INPUT, ImageField, RowActions, Section, TextField, move } from "./ui";
import { UNIFORM_HERO_MODEL_LIMIT, UNIFORM_MIN_TOKEN, uniformBenefitValues, type UniformCopy } from "@/lib/uniform";

export default function CopyTab({ config, catalog, update }: TabProps) {
  const { copy, rules, products } = config;
  const change = (patch: Partial<UniformCopy>) => update({ copy: { ...copy, ...patch } });
  const nameOf = (id: string) => catalog.find((item) => item.id === id)?.name ?? "알 수 없는 상품";
  const benefitValues = uniformBenefitValues(rules);

  return (
    <>
      <p className="text-xs text-slate-500">문구에 <code className="rounded bg-slate-100 px-1">{UNIFORM_MIN_TOKEN}</code> 을 적으면 견적 규칙의 최소 수량({rules.minQuantity})으로 바뀝니다.</p>

      <Section title="상단 배너">
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField label="제목 첫 줄" value={copy.heroTitle1} onChange={(heroTitle1) => change({ heroTitle1 })} />
          <TextField label="제목 둘째 줄" value={copy.heroTitle2} onChange={(heroTitle2) => change({ heroTitle2 })} />
          <TextField className="sm:col-span-2" label="설명 (비우면 숨김)" value={copy.heroSubtitle} onChange={(heroSubtitle) => change({ heroSubtitle })} />
        </div>
        <div>
          <p className="mb-1 text-xs font-semibold text-slate-500">배너 모델 (왼쪽부터, 최대 {UNIFORM_HERO_MODEL_LIMIT}명) — 휴대폰에는 가운데 3명 안팎이 보입니다.</p>
          <ul className="space-y-1">
            {copy.heroModels.map((id, index) => (
              <li key={id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm">
                <span>{index + 1}. {nameOf(id)}</span>
                <RowActions
                  index={index} count={copy.heroModels.length} name={nameOf(id)}
                  onMove={(delta) => change({ heroModels: move(copy.heroModels, index, delta) })}
                  onRemove={() => change({ heroModels: copy.heroModels.filter((model) => model !== id) })}
                />
              </li>
            ))}
          </ul>
          {copy.heroModels.length < UNIFORM_HERO_MODEL_LIMIT && (
            <select className={`${INPUT} mt-2`} value="" aria-label="배너 모델 추가" onChange={(event) => event.target.value && change({ heroModels: [...copy.heroModels, event.target.value] })}>
              <option value="">모델 추가 (노출 상품 중 상의 사진 권장)</option>
              {products.filter((pick) => !copy.heroModels.includes(pick.id)).map((pick) => <option key={pick.id} value={pick.id}>{nameOf(pick.id)}</option>)}
            </select>
          )}
        </div>
      </Section>

      <Section title="배너 아래 안내 4칸" hint="큰 글자는 견적 규칙에서 자동으로 정해집니다.">
        <ul className="space-y-2">
          {copy.benefits.map((benefit, index) => {
            const set = (patch: Partial<typeof benefit>) => change({ benefits: copy.benefits.map((b, i) => (i === index ? { ...b, ...patch } : b)) });
            return (
              <li key={index} className="grid items-end gap-3 sm:grid-cols-[80px_1fr_2fr]">
                <strong className="flex min-h-11 items-center text-lg">{benefitValues[index].value}{benefitValues[index].unit}</strong>
                <TextField label="제목" value={benefit.label} onChange={(label) => set({ label })} />
                <TextField label="설명" value={benefit.desc} onChange={(desc) => set({ desc })} />
              </li>
            );
          })}
        </ul>
      </Section>

      <Section title="로고 작업 방식 사진" hint="원단에 작업한 로고의 가까운 사진을 올립니다. 처음에 들어 있는 사진에는 ‘예시’ 표시가 붙습니다.">
        <div className="flex flex-wrap gap-4">
          {rules.methods.map((method) => (
            <ImageField
              key={method.id} label={method.name} value={method.image}
              // 사진 변경은 견적 규칙 확정 여부와 무관하다.
              onChange={(image) => update({ rules: { ...rules, methods: rules.methods.map((m) => (m.id === method.id ? { ...m, image } : m)) } })}
            />
          ))}
        </div>
      </Section>

      <PairList
        title="진행 순서" addLabel="단계 추가" firstLabel="제목" secondLabel="설명"
        items={copy.steps.map((step) => [step.title, step.desc])}
        onChange={(items) => change({ steps: items.map(([title, desc]) => ({ title, desc })) })}
      />
      <PairList
        title="자주 묻는 질문" addLabel="질문 추가" firstLabel="질문" secondLabel="답"
        items={copy.faq.map((item) => [item.q, item.a])}
        onChange={(items) => change({ faq: items.map(([q, a]) => ({ q, a })) })}
      />

      <Section title="하단 안내">
        <TextField label="제목" value={copy.closingTitle} onChange={(closingTitle) => change({ closingTitle })} />
        <TextField label="설명" value={copy.closingText} onChange={(closingText) => change({ closingText })} />
      </Section>
    </>
  );
}

/** 두 칸짜리 항목 목록(진행 순서·FAQ) */
function PairList({ title, addLabel, firstLabel, secondLabel, items, onChange }: {
  title: string; addLabel: string; firstLabel: string; secondLabel: string;
  items: string[][]; onChange: (items: string[][]) => void;
}) {
  const set = (index: number, column: number, value: string) =>
    onChange(items.map((item, i) => (i === index ? item.map((v, c) => (c === column ? value : v)) : item)));
  return (
    <Section title={title} action={<button type="button" className={BUTTON} onClick={() => onChange([...items, ["", ""]])}>{addLabel}</button>}>
      {items.length === 0 && <p className="text-sm text-slate-500">항목이 없어 화면에서 숨겨집니다.</p>}
      <ul className="space-y-3">
        {items.map(([first, second], index) => (
          <li key={index} className="space-y-2 rounded-lg border border-slate-200 p-3">
            <div className="flex justify-end">
              <RowActions
                index={index} count={items.length} name={`${title} ${index + 1}`}
                onMove={(delta) => onChange(move(items, index, delta))}
                onRemove={() => onChange(items.filter((_, i) => i !== index))}
              />
            </div>
            <TextField label={firstLabel} value={first} onChange={(value) => set(index, 0, value)} />
            <TextField label={secondLabel} value={second} onChange={(value) => set(index, 1, value)} />
          </li>
        ))}
      </ul>
    </Section>
  );
}
