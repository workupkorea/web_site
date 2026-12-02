"use client";

// 화면 구성: 왼쪽에서 영역의 순서·표시·내용을 바꾸고, 오른쪽에서 실제 화면을 바로 확인한다.
import { useState } from "react";
import LivePreview from "./LivePreview";
import SectionEditor from "./SectionEditor";
import type { TabProps } from "./UniformAdmin";
import styles from "./uniform-admin.module.css";
import { BUTTON, TextField, move } from "./ui";
import type { Product } from "@/data/products";
import { UNIFORM_MIN_TOKEN, UNIFORM_SECTIONS, type UniformSectionId } from "@/lib/uniform";
import { toUniformProducts } from "@/lib/uniform-map";

type Props = TabProps & { dbProducts: Product[]; onOpenProducts: () => void };

export default function LayoutTab({ dbProducts, onOpenProducts, ...props }: Props) {
  const { config, update } = props;
  const { layout } = config;
  const [open, setOpen] = useState<UniformSectionId | null>("hero");
  const [dragged, setDragged] = useState<UniformSectionId | null>(null);
  const products = toUniformProducts(config.products, dbProducts);

  // 미리보기에서 누른 영역의 편집 칸을 열고 목록에서 보이게 한다.
  const select = (id: UniformSectionId) => {
    setOpen(id);
    requestAnimationFrame(() => document.getElementById(`uniform-section-${id}`)?.scrollIntoView({ block: "nearest" }));
  };

  const dropOn = (target: UniformSectionId) => {
    const from = layout.findIndex((item) => item.id === dragged);
    const to = layout.findIndex((item) => item.id === target);
    if (from >= 0 && to >= 0 && from !== to) update({ layout: move(layout, from, to - from) });
    setDragged(null);
  };

  return (
    <div className={styles.layoutEditor}>
      <div className={`${styles.layoutList} min-w-0 space-y-2`}>
        <p className="text-xs text-slate-500">
          문구의 <code className="rounded bg-slate-200 px-1">{UNIFORM_MIN_TOKEN}</code> 은 최소 수량({config.rules.minQuantity})으로 바뀝니다.
        </p>
        <div className={`${styles.sectionItem} p-2`}>
          <TextField label="상단 안내 문구 (공개 화면 맨 위, 비우면 견적함 링크만)" value={config.notice} onChange={(notice) => update({ notice })} placeholder="예: 단체 주문은 상담 후 확정됩니다." />
        </div>
        <ul className="space-y-1.5">
          {layout.map((item, index) => {
            const label = UNIFORM_SECTIONS.find((section) => section.id === item.id)!.label;
            const expanded = open === item.id;
            return (
              <li
                key={item.id} id={`uniform-section-${item.id}`} className={styles.sectionItem} data-open={expanded}
                onDragOver={(event) => dragged && event.preventDefault()} onDrop={() => dropOn(item.id)}
              >
                <div className={styles.sectionHead}>
                  <span
                    className={styles.grip} draggable aria-hidden="true" title="끌어서 순서 바꾸기"
                    onDragStart={(event) => { event.dataTransfer.setData("text/plain", item.id); setDragged(item.id); }}
                    onDragEnd={() => setDragged(null)}
                  >
                    ⠿
                  </span>
                  <button type="button" className="min-h-11 min-w-0 flex-1 truncate text-left text-sm font-bold text-slate-900 md:min-h-9" aria-expanded={expanded} onClick={() => setOpen(expanded ? null : item.id)}>
                    {label}
                    {!item.visible && <span className="ml-1 text-xs font-semibold text-slate-400">(숨김)</span>}
                  </button>
                  <button type="button" className={`${BUTTON} !px-2`} disabled={index === 0} onClick={() => update({ layout: move(layout, index, -1) })} aria-label={`${label} 위로`}>▲</button>
                  <button type="button" className={`${BUTTON} !px-2`} disabled={index === layout.length - 1} onClick={() => update({ layout: move(layout, index, 1) })} aria-label={`${label} 아래로`}>▼</button>
                  <button
                    type="button" className={`${BUTTON} !w-16 !px-0 ${item.visible ? "" : "!bg-slate-100 !text-slate-400"}`} aria-pressed={item.visible} aria-label={`${label} 화면에 표시`}
                    onClick={() => update({ layout: layout.map((s) => (s.id === item.id ? { ...s, visible: !s.visible } : s)) })}
                  >
                    {item.visible ? "표시" : "숨김"}
                  </button>
                </div>
                {expanded && (
                  <div className={styles.sectionBody}>
                    <SectionEditor {...props} id={item.id} onOpenProducts={onOpenProducts} />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </div>
      <LivePreview config={config} products={products} selected={open} onSelect={select} />
    </div>
  );
}
