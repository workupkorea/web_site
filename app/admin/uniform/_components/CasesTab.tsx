"use client";

import type { TabProps } from "./UniformAdmin";
import { BUTTON, Field, INPUT, ImageField, NumberField, RowActions, TextField, move } from "./ui";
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
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-slate-500">위에서부터 보이는 순서입니다. PC에는 3건, 휴대폰에는 전체가 보입니다. 글자가 없는 사진만 올려 주세요.</p>
        <button type="button" className={BUTTON} onClick={add}>사례 추가</button>
      </div>
      {cases.length === 0 && <p className="text-sm text-slate-500">등록한 사례가 없습니다.</p>}
      <ul className="space-y-2">
        {cases.map((item, index) => {
          const name = item.title || `사례 ${index + 1}`;
          return (
            <li key={item.id} className="min-w-0 rounded-lg border border-slate-200 p-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-4">
                  <Check label="화면에 노출" checked={item.visible} onChange={(visible) => change(item.id, { visible })} />
                </div>
                <RowActions
                  index={index} count={cases.length} name={name}
                  onMove={(delta) => update({ cases: move(cases, index, delta) })}
                  onRemove={() => window.confirm(`‘${name}’ 사례를 삭제할까요?`) && update({ cases: cases.filter((c) => c.id !== item.id) })}
                />
              </div>
              <div className="mt-2 flex flex-wrap gap-3">
                <ImageField label="사진 (가로형)" value={item.image} onChange={(image) => change(item.id, { image })} />
                <div className="grid min-w-56 flex-1 gap-2 sm:grid-cols-2">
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
    </div>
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
