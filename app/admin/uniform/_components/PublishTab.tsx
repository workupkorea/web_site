"use client";

import type { TabProps } from "./UniformAdmin";
import { Section, TextField } from "./ui";
import { uniformPublishBlockers } from "@/lib/uniform-config";

export default function PublishTab({ config, update }: TabProps) {
  const blockers = uniformPublishBlockers(config);
  const options = [
    { published: false, label: "비공개", desc: "S관리자만 볼 수 있습니다." },
    { published: true, label: "공개", desc: "누구나 /uniform 주소로 볼 수 있습니다. 검색에는 노출되지 않습니다." },
  ];

  return (
    <>
      <Section title="공개 여부" hint="바꾼 뒤 저장해야 적용됩니다.">
        <div role="radiogroup" aria-label="공개 여부" className="grid gap-2 sm:grid-cols-2">
          {options.map((option) => (
            <label key={option.label} className={`flex cursor-pointer gap-3 rounded-lg border p-3 ${config.published === option.published ? "border-slate-900" : "border-slate-200"}`}>
              <input
                type="radio" name="uniform-published" className="mt-0.5 h-5 w-5"
                checked={config.published === option.published}
                disabled={option.published && !config.published && blockers.length > 0}
                onChange={() => update({ published: option.published })}
              />
              <span><b className="block text-sm text-slate-900">{option.label}</b><span className="text-xs text-slate-500">{option.desc}</span></span>
            </label>
          ))}
        </div>
        {blockers.length > 0 ? (
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
            <p className="font-semibold">공개하려면 먼저 해결해 주세요.</p>
            <ul className="mt-1 list-disc pl-5">{blockers.map((blocker) => <li key={blocker}>{blocker}</li>)}</ul>
          </div>
        ) : <p className="text-sm text-emerald-700">공개할 수 있는 상태입니다.</p>}
      </Section>

      <Section title="상단 안내 문구" hint="공개 화면 맨 위에 보입니다. 비우면 견적함 링크만 보입니다. 비공개 상태의 안내 문구는 자동입니다.">
        <TextField label="안내 문구" value={config.notice} onChange={(notice) => update({ notice })} placeholder="예: 단체 주문은 상담 후 확정됩니다." />
      </Section>
    </>
  );
}
