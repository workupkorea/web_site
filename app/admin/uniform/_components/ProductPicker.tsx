"use client";

// 상품 관리에 등록된 상품을 검색해 여러 개를 한 번에 담는 창.
import { useEffect, useRef, useState } from "react";
import styles from "./uniform-admin.module.css";
import { BUTTON, INPUT, Thumb, hiddenReason, type CatalogItem } from "./ui";
import { formatWon } from "@/lib/uniform";

const RESULT_LIMIT = 60;

export default function ProductPicker({ catalog, addedIds, onAdd, onClose, title = "상품 검색해서 추가", note, limit = Infinity }: {
  catalog: CatalogItem[];
  addedIds: Set<string>;
  title?: string;
  note?: string;
  limit?: number; // 한 번에 고를 수 있는 최대 개수
  onAdd: (items: CatalogItem[]) => void;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [keyword, setKeyword] = useState("");
  const [picked, setPicked] = useState<CatalogItem[]>([]);

  useEffect(() => {
    dialogRef.current?.showModal();
  }, []);

  // 띄어 쓴 단어가 모두 들어간 상품(상품명·품번·브랜드)
  const words = keyword.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const matches = words.length
    ? catalog.filter((item) => {
        if (hiddenReason(item)) return false;
        const target = `${item.name} ${item.sku} ${item.brand}`.toLowerCase();
        return words.every((word) => target.includes(word));
      })
    : [];

  const toggle = (item: CatalogItem) =>
    setPicked((prev) => (prev.some((p) => p.id === item.id) ? prev.filter((p) => p.id !== item.id) : [...prev, item]));

  return (
    <dialog ref={dialogRef} className={styles.picker} aria-label={title} onClose={onClose}>
      <div className={styles.pickerPanel}>
        <header className="flex items-center justify-between gap-3">
          <h2 className="text-base font-bold text-slate-900">{title}</h2>
          <button type="button" className={BUTTON} onClick={() => dialogRef.current?.close()}>닫기</button>
        </header>
        <input className={INPUT} type="search" autoFocus value={keyword} onChange={(event) => setKeyword(event.target.value)} placeholder="상품명, 품번, 브랜드로 검색" aria-label="상품 검색어" />
        {note && <p className="text-xs text-slate-500">{note}</p>}

        <div className={styles.pickerBody}>
          {words.length === 0 ? (
            <p className={styles.pickerState}>검색어를 입력하면 상품 관리에 등록된 상품이 나옵니다.</p>
          ) : matches.length === 0 ? (
            <p className={styles.pickerState}>추가할 수 있는 상품이 없습니다. 숨김 상품과 가격이 없는 상품은 나오지 않습니다.</p>
          ) : (
            <ul>
              {matches.slice(0, RESULT_LIMIT).map((item) => {
                const added = addedIds.has(item.id);
                const checked = picked.some((p) => p.id === item.id);
                return (
                  <li key={item.id}>
                    <label className="flex min-h-14 cursor-pointer items-center gap-3 px-1 py-1.5">
                      <input type="checkbox" className="h-5 w-5 shrink-0" disabled={added || (!checked && picked.length >= limit)} checked={added || checked} onChange={() => toggle(item)} />
                      <Thumb url={item.image} />
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold text-slate-900">{item.name}</span>
                        <span className="block text-xs text-slate-500">
                          {[item.sku, formatWon(item.price), `컬러 ${item.colors.length || 1}`, item.sizes.join("·") || "FREE"].filter(Boolean).join(" · ")}
                        </span>
                      </span>
                      {added && <span className="shrink-0 text-xs font-semibold text-slate-400">추가됨</span>}
                    </label>
                  </li>
                );
              })}
            </ul>
          )}
          {matches.length > RESULT_LIMIT && <p className={styles.pickerState}>{matches.length}건 중 {RESULT_LIMIT}건만 보입니다. 검색어를 더 입력해 주세요.</p>}
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-2">
          <p className="min-w-0 flex-1 truncate text-xs text-slate-500">{picked.map((item) => item.name).join(", ") || "선택한 상품이 없습니다."}</p>
          <button
            type="button" className={`${BUTTON} !border-slate-900 !bg-slate-900 !text-white`} disabled={picked.length === 0}
            onClick={() => { onAdd(picked); dialogRef.current?.close(); }}
          >
            {picked.length}개 추가
          </button>
        </footer>
      </div>
    </dialog>
  );
}
