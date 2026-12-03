"use client";

// 노출 상품과 컬러·사이즈별 재고. 컬러마다 한 줄이고, 앞의 상품 칸은 상품 단위로 묶는다.
import { useState } from "react";
import ProductPicker from "./ProductPicker";
import type { TabProps } from "./UniformAdmin";
import styles from "./uniform-admin.module.css";
import { BUTTON, CommaInput, INPUT, Thumb, hiddenReason, type CatalogItem } from "./ui";
import {
  UNIFORM_CATEGORIES,
  formatWon,
  uniformStockQuantity,
  type UniformCategoryId,
  type UniformGarment,
  type UniformPick,
} from "@/lib/uniform";
import { appendUniformPicks } from "@/lib/uniform-codes";

const PAGE_SIZE = 20;
const GARMENTS: { id: UniformGarment; name: string }[] = [{ id: "top", name: "상의" }, { id: "bottom", name: "하의" }];

type Status = "all" | "soldOut" | "empty" | "warning";

const colorsOf = (item: CatalogItem | undefined) => (item?.colors.length ? item.colors : [{ name: "", hex: "transparent" }]);
const sizesOf = (item: CatalogItem | undefined) => (item?.sizes.length ? item.sizes : ["FREE"]);

/** 상품의 모든 컬러×사이즈 재고. null 은 미입력 */
const quantitiesOf = (pick: UniformPick, item: CatalogItem | undefined) =>
  item ? colorsOf(item).flatMap((color) => sizesOf(item).map((size) => uniformStockQuantity(pick, color.name, size))) : [];

export default function ProductsTab({ config, catalog, update }: TabProps) {
  const { products, copy, purposes } = config;
  const [picking, setPicking] = useState(false);
  const [limit, setLimit] = useState("");
  const [keyword, setKeyword] = useState("");
  const [category, setCategory] = useState<UniformCategoryId | "all">("all");
  const [status, setStatus] = useState<Status>("all");
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<string[]>([]);

  const rows = products.map((pick, index) => {
    const item = catalog.find((c) => c.id === pick.id);
    const quantities = quantitiesOf(pick, item);
    return {
      pick,
      index,
      item,
      name: item?.name ?? "알 수 없는 상품",
      warning: hiddenReason(item),
      soldOut: quantities.some((q) => q === 0),
      empty: quantities.some((q) => q === null),
    };
  });
  const matchesStatus = (row: (typeof rows)[number], value: Status) =>
    value === "all" || (value === "soldOut" ? row.soldOut : value === "empty" ? row.empty : !!row.warning);

  const query = keyword.trim().toLowerCase();
  const filtered = rows.filter((row) =>
    (category === "all" || row.pick.category === category) &&
    matchesStatus(row, status) &&
    (!query || `${row.name} ${row.pick.code} ${row.item?.sku ?? ""}`.toLowerCase().includes(query)));
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const current = Math.min(page, pages - 1);
  const visible = filtered.slice(current * PAGE_SIZE, (current + 1) * PAGE_SIZE);
  // 목록을 거른 상태에서는 앞뒤 상품이 달라 순서를 바꾸지 않는다.
  const isFiltered = !!query || category !== "all" || status !== "all";

  const picked = selected.filter((id) => products.some((p) => p.id === id));
  const pageSelected = visible.length > 0 && visible.every((row) => picked.includes(row.pick.id));
  const select = (ids: string[], checked: boolean) =>
    setSelected(checked ? [...new Set([...picked, ...ids])] : picked.filter((id) => !ids.includes(id)));

  const filter = (apply: () => void) => {
    apply();
    setPage(0);
  };

  const change = (index: number, patch: Partial<UniformPick>) =>
    update({ products: products.map((item, i) => (i === index ? { ...item, ...patch } : item)) });

  const add = (items: CatalogItem[]) => {
    const next = appendUniformPicks(products, items);
    update({ products: next });
    // 방금 담은 상품이 보이도록 거르기를 풀고 마지막 쪽으로 간다.
    setKeyword("");
    setCategory("all");
    setStatus("all");
    setPage(Math.floor((next.length - 1) / PAGE_SIZE));
  };

  // 배너 모델로 쓰던 상품을 빼면 배너에서도 뺀다.
  const remove = (ids: string[], label: string) => {
    if (!window.confirm(`${label} 노출 목록에서 삭제할까요? 입력한 재고도 함께 지워집니다.`)) return;
    update({
      products: products.filter((item) => !ids.includes(item.id)),
      copy: { ...copy, heroModels: copy.heroModels.filter((model) => !ids.includes(model)) },
    });
  };

  // 선택한 상품을 한 칸씩 옮긴다. 붙어 있는 선택 상품은 함께 움직인다.
  const canMove = (delta: -1 | 1) => !isFiltered && products.some((item, i) =>
    picked.includes(item.id) && !!products[i + delta] && !picked.includes(products[i + delta].id));
  const moveSelected = (delta: -1 | 1) => {
    const next = [...products];
    const order = next.map((_, i) => i);
    for (const i of delta < 0 ? order : order.reverse()) {
      const other = next[i + delta];
      if (other && picked.includes(next[i].id) && !picked.includes(other.id)) [next[i], next[i + delta]] = [other, next[i]];
    }
    update({ products: next });
  };

  const changePicked = (patch: Partial<UniformPick>) =>
    update({ products: products.map((item) => (picked.includes(item.id) ? { ...item, ...patch } : item)) });

  // 값은 "add:목적id" 또는 "remove:목적id"
  const changePurpose = (value: string) => {
    const [action, id] = [value.slice(0, value.indexOf(":")), value.slice(value.indexOf(":") + 1)];
    update({
      products: products.map((item) => {
        if (!picked.includes(item.id)) return item;
        const rest = (item.purposes ?? []).filter((purpose) => purpose !== id);
        return { ...item, purposes: action === "add" ? [...rest, id] : rest };
      }),
    });
  };

  const statusOptions: { id: Status; label: string }[] = [
    { id: "all", label: "전체" },
    { id: "soldOut", label: "품절 있음" },
    { id: "empty", label: "재고 미입력" },
    { id: "warning", label: "화면 제외" },
  ];

  return (
    <>
      <div className={styles.productToolbar}>
        <input className={`${INPUT} !w-56`} type="search" value={keyword} onChange={(event) => filter(() => setKeyword(event.target.value))} placeholder="목록에서 상품명·품번 찾기" aria-label="목록에서 찾기" />
        <select className={`${INPUT} !w-36`} value={category} aria-label="분류" onChange={(event) => filter(() => setCategory(event.target.value as UniformCategoryId | "all"))}>
          <option value="all">분류 전체</option>
          {UNIFORM_CATEGORIES.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
        <div className="flex flex-wrap gap-1" role="group" aria-label="재고 상태">
          {statusOptions.map((option) => (
            <button
              type="button" key={option.id} aria-pressed={status === option.id} onClick={() => filter(() => setStatus(option.id))}
              className={`${BUTTON} ${status === option.id ? "!border-slate-900 !bg-slate-900 !text-white" : ""}`}
            >
              {option.label} {rows.filter((row) => matchesStatus(row, option.id)).length}
            </button>
          ))}
        </div>
        <button type="button" className={`${BUTTON} ml-auto !border-blue-700 !bg-blue-700 !text-white`} onClick={() => setPicking(true)}>상품 검색해서 추가</button>
      </div>

      <div className={styles.selectionBar} role="group" aria-label="선택한 상품 공용 도구">
        <span className="text-xs font-bold text-slate-700" aria-live="polite">{picked.length ? `${picked.length}개 선택` : "상품을 선택해 주세요"}</span>
        <select
          className={`${INPUT} !w-40`} value="" disabled={picked.length === 0} aria-label="선택한 상품의 분류 변경"
          onChange={(event) => changePicked({ category: event.target.value as UniformCategoryId })}
        >
          <option value="">분류 변경</option>
          {UNIFORM_CATEGORIES.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
        <select
          className={`${INPUT} !w-32`} value="" disabled={picked.length === 0} aria-label="선택한 상품의 상의·하의 변경"
          onChange={(event) => changePicked({ garment: event.target.value as UniformGarment })}
        >
          <option value="">상·하의 변경</option>
          {GARMENTS.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
        <select
          className={`${INPUT} !w-40`} value="" disabled={picked.length === 0 || purposes.length === 0} aria-label="선택한 상품의 목적 지정"
          onChange={(event) => changePurpose(event.target.value)}
        >
          <option value="">목적 지정</option>
          <optgroup label="추가">{purposes.map((item) => <option key={item.id} value={`add:${item.id}`}>{item.name}</option>)}</optgroup>
          <optgroup label="해제">{purposes.map((item) => <option key={item.id} value={`remove:${item.id}`}>{item.name} 해제</option>)}</optgroup>
        </select>
        <div className="flex items-center gap-1">
          <CommaInput className={`${INPUT} !w-28 text-right`} value={limit} onChange={setLimit} disabled={picked.length === 0} placeholder="지점당 한도" aria-label="선택한 상품의 지점당 한도" />
          <button
            type="button" className={BUTTON} disabled={picked.length === 0} title="비우거나 0으로 적용하면 제한이 없어집니다."
            onClick={() => { changePicked({ storeLimit: Number(limit) || undefined }); setLimit(""); }}
          >
            한도 적용
          </button>
        </div>
        <div className="flex items-center gap-1">
          <button type="button" className={`${BUTTON} !px-2.5`} disabled={!canMove(-1)} onClick={() => moveSelected(-1)} aria-label="선택한 상품 위로" title="선택한 상품 위로">▲</button>
          <button type="button" className={`${BUTTON} !px-2.5`} disabled={!canMove(1)} onClick={() => moveSelected(1)} aria-label="선택한 상품 아래로" title="선택한 상품 아래로">▼</button>
          <button type="button" className={`${BUTTON} text-red-600`} disabled={picked.length === 0} onClick={() => remove(picked, `선택한 상품 ${picked.length}개를`)}>삭제</button>
        </div>
      </div>

      <div className={styles.stockTable} role="region" aria-label="상품 재고표" tabIndex={0}>
        <table>
          <caption className="sr-only">상품별 컬러·사이즈 재고. 빈칸은 미입력, 0은 품절입니다.</caption>
          <colgroup><col className={styles.colCheck} /><col className={styles.colProduct} /><col className={styles.colColor} /><col /><col className={styles.colTotal} /></colgroup>
          <thead>
            <tr>
              <th scope="col"><input type="checkbox" className="h-5 w-5 align-middle" aria-label="이 쪽의 상품 모두 선택" checked={pageSelected} onChange={(event) => select(visible.map((row) => row.pick.id), event.target.checked)} /></th>
              <th scope="col">상품</th>
              <th scope="col">컬러</th>
              <th scope="col">사이즈별 재고 (벌) <span className="font-normal">빈칸: 미입력 · <em>0: 품절</em></span></th>
              <th scope="col" className={styles.number}>합계</th>
            </tr>
          </thead>
          {visible.map((row) => (
            <ProductRows
              key={row.pick.id} row={row}
              purposeNames={purposes.filter((item) => row.pick.purposes?.includes(item.id)).map((item) => item.name)}
              checked={picked.includes(row.pick.id)} onCheck={(checked) => select([row.pick.id], checked)}
              onChange={(patch) => change(row.index, patch)}
            />
          ))}
        </table>
        {visible.length === 0 && (
          <p className="py-10 text-center text-sm text-slate-500">
            {products.length === 0 ? "‘상품 검색해서 추가’로 첫 상품을 담아 주세요." : "조건에 맞는 상품이 없습니다."}
          </p>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
        <p>노출 상품 {products.length}개 중 {filtered.length}개 표시{isFiltered && " · 순서는 거르기를 풀면 바꿀 수 있습니다."}</p>
        {pages > 1 && (
          <nav className="flex items-center gap-2" aria-label="쪽 이동">
            <button type="button" className={BUTTON} disabled={current === 0} onClick={() => setPage(current - 1)}>이전</button>
            <span>{current + 1} / {pages}</span>
            <button type="button" className={BUTTON} disabled={current === pages - 1} onClick={() => setPage(current + 1)}>다음</button>
          </nav>
        )}
      </div>

      {picking && <ProductPicker catalog={catalog} addedIds={new Set(products.map((p) => p.id))} onAdd={add} onClose={() => setPicking(false)} />}
    </>
  );
}

type Row = { pick: UniformPick; index: number; item: CatalogItem | undefined; name: string; warning: string };

function ProductRows({ row, purposeNames, checked, onCheck, onChange }: {
  row: Row;
  purposeNames: string[];
  checked: boolean;
  onCheck: (checked: boolean) => void;
  onChange: (patch: Partial<UniformPick>) => void;
}) {
  const { pick, index, item, name, warning } = row;
  const [bulk, setBulk] = useState("");
  const colors = colorsOf(item);
  const sizes = sizesOf(item);

  /** 지정한 칸의 재고를 바꾼다. 빈 문자열이면 미입력으로 되돌린다. */
  const setStock = (cells: { color: string; size: string }[], value: string) => {
    const stock = [...(pick.stock ?? [])];
    // 기존 사이즈 품절은 모든 컬러의 0 재고로 옮겨 편집할 때 잃지 않는다.
    for (const c of colors) for (const s of sizes) {
      if (pick.soldOutSizes.includes(s) && !stock.some((entry) => entry.color === c.name && entry.size === s)) {
        stock.push({ color: c.name, size: s, quantity: 0 });
      }
    }
    const next = stock.filter((entry) => !cells.some((cell) => cell.color === entry.color && cell.size === entry.size));
    if (value !== "") next.push(...cells.map((cell) => ({ ...cell, quantity: Number(value) })));
    onChange({ stock: next, soldOutSizes: [] });
  };

  const applyBulk = () => {
    if (bulk === "") return;
    const cells = colors.flatMap((color) => sizes.map((size) => ({ color: color.name, size })));
    const filled = quantitiesOf(pick, item).some((q) => q !== null);
    if (filled && !window.confirm(`‘${name}’의 모든 재고를 ${Number(bulk).toLocaleString("ko-KR")}벌로 바꿀까요?`)) return;
    setStock(cells, bulk);
    setBulk("");
  };

  return (
    <tbody className={styles.group}>
      {colors.map((color, colorIndex) => {
        const total = sizes.reduce((sum, size) => sum + (uniformStockQuantity(pick, color.name, size) ?? 0), 0);
        const entered = sizes.some((size) => uniformStockQuantity(pick, color.name, size) !== null);
        return (
          <tr key={color.name}>
            {colorIndex === 0 && (
              <>
                <td rowSpan={colors.length} className={styles.checkCell}>
                  <input type="checkbox" className="h-5 w-5" aria-label={`${name} 선택`} checked={checked} onChange={(event) => onCheck(event.target.checked)} />
                </td>
                <th rowSpan={colors.length} scope="rowgroup" className={styles.productCell}>
                  <div className="flex items-center gap-2">
                    <Thumb url={item?.image ?? ""} />
                    <div className="min-w-0 flex-1">
                      <input
                        className={styles.codeBadge} value={pick.code} size={Math.max(6, pick.code.length)} placeholder="품번" title="품번 (눌러서 수정)"
                        aria-label={`${name} 품번`} onChange={(event) => onChange({ code: event.target.value })}
                      />
                      <p className="text-[13px] font-bold leading-snug text-slate-900">{index + 1}. {name}</p>
                      <p className="text-xs font-normal text-slate-500">
                        {[item ? formatWon(item.price) : pick.id, UNIFORM_CATEGORIES.find((c) => c.id === pick.category)?.name, GARMENTS.find((g) => g.id === pick.garment)?.name, pick.storeLimit ? `지점당 ${pick.storeLimit.toLocaleString("ko-KR")}벌` : "", purposeNames.join(", ")].filter(Boolean).join(" · ")}
                      </p>
                      {warning && <p className="text-xs font-semibold text-amber-700">{warning}</p>}
                    </div>
                    {item && (
                      <div className="flex shrink-0 items-center gap-1 font-normal">
                        <CommaInput
                          className={`${INPUT} !w-16 text-right`} value={bulk}
                          aria-label={`${name} 일괄 입력 수량`} placeholder="수량" onChange={setBulk}
                          onKeyDown={(event) => event.key === "Enter" && applyBulk()}
                        />
                        <button type="button" className={BUTTON} disabled={bulk === ""} onClick={applyBulk}>일괄 입력</button>
                      </div>
                    )}
                  </div>
                </th>
              </>
            )}
            <td className={styles.colorCell}>
              <span className="inline-flex items-center gap-2">
                <span className="h-3 w-3 shrink-0 border border-slate-300" style={{ backgroundColor: color.hex }} aria-hidden="true" />
                {color.name || "기본"}
              </span>
            </td>
            <td>
              {item ? (
                <div className={styles.sizes}>
                  {sizes.map((size) => {
                    const quantity = uniformStockQuantity(pick, color.name, size);
                    return (
                      <label key={size}>
                        <span>{size}</span>
                        <CommaInput
                          value={quantity === null ? "" : String(quantity)} placeholder="—"
                          data-zero={quantity === 0} aria-label={`${name} ${color.name || "기본"} ${size} 재고`}
                          onFocus={(event) => event.target.select()} onChange={(digits) => setStock([{ color: color.name, size }], digits)}
                        />
                      </label>
                    );
                  })}
                </div>
              ) : <p className="text-xs text-slate-400">상품 정보를 불러올 수 없어 재고를 입력할 수 없습니다.</p>}
            </td>
            <td className={styles.number}>{entered ? total.toLocaleString("ko-KR") : "—"}</td>
          </tr>
        );
      })}
    </tbody>
  );
}
