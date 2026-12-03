"use client";

import type { TabProps } from "./UniformAdmin";
import { BUTTON, NumberField, Section, TextField } from "./ui";
import { uniformActiveTiers, type UniformMethod, type UniformRules, type UniformTier } from "@/lib/uniform";

export default function RulesTab({ config, update }: TabProps) {
  const { rules } = config;
  // 규칙을 고치면 다시 확인받는다.
  const change = (patch: Partial<UniformRules>) => update({ rules: { ...rules, ...patch }, rulesConfirmed: false });
  const byAmount = rules.discountBy === "amount";
  const tiers = uniformActiveTiers(rules);
  const changeTiers = (next: UniformTier[]) => change(byAmount ? { amountTiers: next } : { tiers: next });
  const changeTier = (index: number, patch: Partial<UniformTier>) =>
    changeTiers(tiers.map((tier, i) => (i === index ? { ...tier, ...patch } : tier)));
  const changeMethod = (id: UniformMethod["id"], patch: Partial<UniformMethod>) =>
    change({ methods: rules.methods.map((method) => (method.id === id ? { ...method, ...patch } : method)) });

  const addTier = () => {
    const last = tiers.at(-1) ?? { min: byAmount ? 0 : rules.minQuantity, rate: 0 };
    changeTiers([...tiers, { min: last.min + (byAmount ? 1_000_000 : 100), rate: last.rate + 5 }]);
  };

  return (
    <>
      <Section title="상담 수량" hint="상품별 수량 합계에 적용합니다.">
        <div className="grid gap-3 sm:grid-cols-2">
          <NumberField label="최소 수량(벌)" value={rules.minQuantity} onChange={(minQuantity) => change({ minQuantity })} />
          <NumberField label="최대 수량(벌)" value={rules.maxQuantity} onChange={(maxQuantity) => change({ maxQuantity })} />
        </div>
      </Section>

      <Section
        title="구간 할인"
        hint={`${byAmount ? "견적함에서 선택한 상품가 합계(할인 전)를 기준으로 합니다." : `${rules.minQuantity.toLocaleString("ko-KR")}벌부터 0%이며, 그 위 구간을 적습니다.`} 상품가에만 적용하고 로고 작업비에는 적용하지 않습니다.`}
      >
        <div className="flex flex-wrap gap-1" role="group" aria-label="할인 기준과 구간 추가">
          {([["quantity", "수량 기준"], ["amount", "금액 기준"]] as const).map(([id, label]) => (
            <button key={id} type="button" aria-pressed={rules.discountBy === id} className={`${BUTTON} aria-pressed:!border-blue-600 aria-pressed:!bg-blue-600 aria-pressed:!text-white`} onClick={() => change({ discountBy: id })}>{label}</button>
          ))}
          <button type="button" className={`${BUTTON} ml-auto`} onClick={addTier}>구간 추가</button>
        </div>
        {tiers.length === 0 && <p className="text-sm text-slate-500">할인 구간이 없습니다.</p>}
        <ul className="space-y-2">
          {tiers.map((tier, index) => (
            <li key={index} className="flex items-end gap-2">
              <NumberField className="flex-1" label={byAmount ? "얼마 이상(원)" : "몇 벌 이상"} value={tier.min} onChange={(min) => changeTier(index, { min })} />
              <NumberField className="flex-1" label="할인율(%)" value={tier.rate} onChange={(rate) => changeTier(index, { rate })} />
              <button type="button" className={`${BUTTON} text-red-600`} onClick={() => changeTiers(tiers.filter((_, i) => i !== index))} aria-label={`할인 구간 ${index + 1} 삭제`}>삭제</button>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="로고 작업 방식" hint="장당, 가공 위치 1곳 기준 금액대입니다. 방식의 종류와 위치·크기·색상은 고정입니다. 사진은 화면 구성 탭에서 바꿉니다.">
        <ul className="space-y-3">
          {rules.methods.map((method) => (
            <li key={method.id} className="grid gap-3 rounded-lg border border-slate-200 p-3 sm:grid-cols-4">
              <TextField label="이름" value={method.name} onChange={(name) => changeMethod(method.id, { name })} />
              <TextField className="sm:col-span-3" label="설명" value={method.desc} onChange={(desc) => changeMethod(method.id, { desc })} />
              <NumberField className="sm:col-span-2" label="작업비 최소(원)" value={method.feeMin} onChange={(feeMin) => changeMethod(method.id, { feeMin })} />
              <NumberField className="sm:col-span-2" label="작업비 최대(원)" value={method.feeMax} onChange={(feeMax) => changeMethod(method.id, { feeMax })} />
            </li>
          ))}
        </ul>
      </Section>

      <Section title="확정 확인" hint="체크하지 않으면 화면과 견적서에 ‘예시 값’ 안내가 남고, 공개할 수 없습니다.">
        <label className="flex min-h-11 items-center gap-2 text-sm font-semibold text-slate-800">
          <input type="checkbox" className="h-5 w-5" checked={config.rulesConfirmed} onChange={(event) => update({ rulesConfirmed: event.target.checked })} />
          할인율·작업비·수량을 확정했습니다.
        </label>
      </Section>
    </>
  );
}
