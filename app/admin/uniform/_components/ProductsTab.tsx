"use client";

import { useState } from "react";
import type { TabProps } from "./UniformAdmin";
import { Field, INPUT, BUTTON, RowActions, Section, TextField, move, type CatalogItem } from "./ui";
import { ikSrc } from "@/lib/imageSrc";
import { UNIFORM_CATEGORIES, formatWon, type UniformCategoryId, type UniformGarment, type UniformPick } from "@/lib/uniform";

const SEARCH_LIMIT = 20;

/** 고객 화면에서 빠지는 이유 */
const hiddenReason = (item: CatalogItem | undefined) =>
  !item ? "상품 관리에서 삭제된 상품입니다." : !item.visible ? "숨김 상태라 화면에 나오지 않습니다." : item.price <= 0 ? "가격이 없어 화면에 나오지 않습니다." : "";

export default function ProductsTab({ config, catalog, update }: TabProps) {
  const [keyword, setKeyword] = useState("");
  const { products, copy } = config;
  const query = keyword.trim().toLowerCase();
  const matches = query
    ? catalog.filter((item) => item.name.toLowerCase().includes(query) && !products.some((p) => p.id === item.id) && !hiddenReason(item))
    : [];

  const change = (index: number, patch: Partial<UniformPick>) =>
    update({ products: products.map((item, i) => (i === index ? { ...item, ...patch } : item)) });

  const add = (id: string) => {
    update({ products: [...products, { id, code: "", category: "tee", garment: "top", soldOutSizes: [] }] });
    setKeyword("");
  };

  // 배너 모델로 쓰던 상품을 빼면 배너에서도 뺀다.
  const remove = (id: string) => update({
    products: products.filter((item) => item.id !== id),
    copy: { ...copy, heroModels: copy.heroModels.filter((model) => model !== id) },
  });

  return (
    <>
      <Section title="상품 추가" hint="상품 관리에 등록된 상품을 이름으로 찾아 추가합니다. 이름·가격·사진은 상품 관리의 값을 그대로 씁니다.">
        <input className={INPUT} type="search" value={keyword} onChange={(event) => setKeyword(event.target.value)} placeholder="상품명 검색" aria-label="추가할 상품 검색" />
        {query && (
          <ul className="divide-y divide-slate-100">
            {matches.slice(0, SEARCH_LIMIT).map((item) => (
              <li key={item.id} className="flex items-center gap-3 py-2">
                <Thumb url={item.image} />
                <span className="min-w-0 flex-1 text-sm">{item.name}<span className="block text-xs text-slate-500">{formatWon(item.price)}</span></span>
                <button type="button" className={BUTTON} onClick={() => add(item.id)}>추가</button>
              </li>
            ))}
            {matches.length === 0 && <li className="py-2 text-sm text-slate-500">추가할 수 있는 상품이 없습니다.</li>}
            {matches.length > SEARCH_LIMIT && <li className="py-2 text-xs text-slate-500">{matches.length}건 중 {SEARCH_LIMIT}건만 보입니다. 검색어를 더 입력해 주세요.</li>}
          </ul>
        )}
      </Section>

      <Section title={`노출 상품 ${products.length}개`} hint="위에서부터 화면에 보이는 순서입니다.">
        <ul className="space-y-3">
          {products.map((pick, index) => {
            const item = catalog.find((c) => c.id === pick.id);
            const warning = hiddenReason(item);
            const name = item?.name ?? "알 수 없는 상품";
            return (
              <li key={pick.id} className="rounded-lg border border-slate-200 p-3">
                <div className="flex flex-wrap items-center gap-3">
                  <Thumb url={item?.image ?? ""} />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-slate-900">{name}</p>
                    <p className="text-xs text-slate-500">{item ? formatWon(item.price) : pick.id}</p>
                    {warning && <p className="text-xs font-semibold text-amber-700">{warning}</p>}
                  </div>
                  <RowActions index={index} count={products.length} name={name} onMove={(delta) => update({ products: move(products, index, delta) })} onRemove={() => remove(pick.id)} />
                </div>
                <div className="mt-3 grid gap-3 sm:grid-cols-3">
                  <TextField label="품번" value={pick.code} onChange={(code) => change(index, { code })} placeholder="예: WU-TS-001" />
                  <Field label="분류">
                    <select className={INPUT} value={pick.category} onChange={(event) => change(index, { category: event.target.value as UniformCategoryId })}>
                      {UNIFORM_CATEGORIES.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
                    </select>
                  </Field>
                  <Field label="상의 / 하의 (로고 위치 기준)">
                    <select className={INPUT} value={pick.garment} onChange={(event) => change(index, { garment: event.target.value as UniformGarment })}>
                      <option value="top">상의</option>
                      <option value="bottom">하의</option>
                    </select>
                  </Field>
                </div>
                {item && item.sizes.length > 0 && (
                  <fieldset className="mt-3">
                    <legend className="mb-1 text-xs font-semibold text-slate-500">품절 사이즈 (누르면 품절)</legend>
                    <div className="flex flex-wrap gap-1">
                      {item.sizes.map((size) => {
                        const soldOut = pick.soldOutSizes.includes(size);
                        return (
                          <button
                            type="button" key={size} aria-pressed={soldOut}
                            className={`${BUTTON} min-w-11 ${soldOut ? "!border-red-600 !bg-red-600 !text-white" : ""}`}
                            onClick={() => change(index, { soldOutSizes: soldOut ? pick.soldOutSizes.filter((s) => s !== size) : [...pick.soldOutSizes, size] })}
                          >
                            {size}
                          </button>
                        );
                      })}
                    </div>
                  </fieldset>
                )}
              </li>
            );
          })}
        </ul>
      </Section>
    </>
  );
}

function Thumb({ url }: { url: string }) {
  return (
    <span className="block h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-slate-100">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {url && <img src={ikSrc(url, 160)} alt="" loading="lazy" className="h-full w-full object-cover" />}
    </span>
  );
}
