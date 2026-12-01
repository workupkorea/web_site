"use client";

import type { TabProps } from "./UniformAdmin";
import { BUTTON, Field, INPUT, ImageField, NumberField, RowActions, Section, TextField, move } from "./ui";
import type { UniformCase } from "@/lib/uniform";

export default function CasesTab({ config, catalog, update }: TabProps) {
  const { cases, products, rules } = config;
  const change = (id: string, patch: Partial<UniformCase>) =>
    update({ cases: cases.map((item) => (item.id === id ? { ...item, ...patch } : item)) });

  const add = () => update({
    cases: [
      { id: crypto.randomUUID(), productId: products[0]?.id ?? "", image: "", title: "", method: rules.methods[0]?.name ?? "", quantity: rules.minQuantity, visible: true, sample: false },
      ...cases,
    ],
  });

  return (
    <Section
      title={`제작사례 ${cases.length}건`}
      hint="위에서부터 보이는 순서입니다. 메인 화면에는 PC 3건, 휴대폰 전체가 보입니다. 사진은 글자가 들어가지 않은 것만 올려 주세요."
      action={<button type="button" className={BUTTON} onClick={add}>사례 추가</button>}
    >
      {cases.length === 0 && <p className="text-sm text-slate-500">등록한 사례가 없습니다.</p>}
      <ul className="space-y-3">
        {cases.map((item, index) => {
          const name = item.title || `사례 ${index + 1}`;
          return (
            <li key={item.id} className="rounded-lg border border-slate-200 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-4">
                  <Check label="화면에 노출" checked={item.visible} onChange={(visible) => change(item.id, { visible })} />
                  <Check label="‘예시’ 표시 (실제 사례가 아님)" checked={item.sample} onChange={(sample) => change(item.id, { sample })} />
                </div>
                <RowActions
                  index={index} count={cases.length} name={name}
                  onMove={(delta) => update({ cases: move(cases, index, delta) })}
                  onRemove={() => window.confirm(`‘${name}’ 사례를 삭제할까요?`) && update({ cases: cases.filter((c) => c.id !== item.id) })}
                />
              </div>
              <div className="mt-3 flex flex-wrap gap-4">
                <ImageField label="사진 (가로형)" value={item.image} onChange={(image) => change(item.id, { image })} />
                <div className="grid min-w-60 flex-1 gap-3 sm:grid-cols-2">
                  <TextField className="sm:col-span-2" label="제목" value={item.title} onChange={(title) => change(item.id, { title })} placeholder="예: 물류센터 현장 근무복" />
                  <TextField label="작업 방식" value={item.method} onChange={(method) => change(item.id, { method })} />
                  <NumberField label="수량(벌)" value={item.quantity} onChange={(quantity) => change(item.id, { quantity })} />
                  <Field label="제작 상품" className="sm:col-span-2">
                    <select className={INPUT} value={item.productId} onChange={(event) => change(item.id, { productId: event.target.value })}>
                      <option value="">연결 안 함</option>
                      {products.map((pick) => (
                        <option key={pick.id} value={pick.id}>{[pick.code, catalog.find((c) => c.id === pick.id)?.name].filter(Boolean).join(" · ")}</option>
                      ))}
                    </select>
                  </Field>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </Section>
  );
}

function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="flex min-h-11 items-center gap-2 text-sm text-slate-700">
      <input type="checkbox" className="h-5 w-5" checked={checked} onChange={(event) => onChange(event.target.checked)} />
      {label}
    </label>
  );
}
