"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import styles from "./uniform-admin.module.css";
import LayoutTab from "./LayoutTab";
import OrdersTab from "./OrdersTab";
import ProductsTab from "./ProductsTab";
import RulesTab from "./RulesTab";
import { BUTTON, type CatalogItem } from "./ui";
import { isPubliclyVisible, productDisplayName, type Product } from "@/data/products";
import type { UniformConfig } from "@/lib/uniform";
import { uniformPublishBlockers, validateUniformConfig } from "@/lib/uniform-config";
import { uniformPrice } from "@/lib/uniform-map";

const TABS = [
  { id: "products", label: "상품·재고" },
  { id: "rules", label: "견적 규칙" },
  { id: "layout", label: "화면 구성" },
  { id: "orders", label: "지점 주문" },
] as const;

export type TabProps = {
  config: UniformConfig;
  catalog: CatalogItem[];
  update: (patch: Partial<UniformConfig>) => void;
};

const toCatalog = (product: Product): CatalogItem => ({
  id: product.id,
  name: productDisplayName(product),
  sku: product.sku ?? "",
  brand: product.brand ?? "",
  keywords: [product.category, product.subCategory].filter(Boolean).join(" "),
  price: uniformPrice(product.price),
  image: product.imageUrl ?? "",
  colors: product.colors ?? [],
  sizes: product.sizes ?? [],
  visible: isPubliclyVisible(product),
});

const readJson = async (response: Response) => {
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.error ?? `요청에 실패했습니다. (${response.status})`);
  return data;
};

export default function UniformAdmin() {
  const [tab, setTab] = useState<(typeof TABS)[number]["id"]>("products");
  const [config, setConfig] = useState<UniformConfig | null>(null);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [savedPublished, setSavedPublished] = useState(false);
  const [dbProducts, setDbProducts] = useState<Product[]>([]);
  const catalog = useMemo(() => dbProducts.map(toCatalog), [dbProducts]);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [message, setMessage] = useState("");
  const [loadError, setLoadError] = useState("");

  const load = useCallback(async () => {
    setLoadError("");
    try {
      const [settings, products] = await Promise.all([
        fetch("/api/admin/uniform", { cache: "no-store" }).then(readJson),
        fetch("/api/admin/products").then(readJson),
      ]);
      setConfig(settings.config);
      setSavedAt(settings.updatedAt);
      setSavedPublished(settings.config.published);
      setDbProducts(products as Product[]);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "불러오지 못했습니다.");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // 저장하지 않은 변경이 있으면 새로고침·닫기·다른 메뉴 이동 전에 확인한다.
  useEffect(() => {
    if (!dirty) return;
    const beforeUnload = (event: BeforeUnloadEvent) => event.preventDefault();
    const click = (event: MouseEvent) => {
      const link = (event.target as HTMLElement).closest("a[href]");
      if (!link || link.getAttribute("target") === "_blank") return;
      if (!window.confirm("저장하지 않은 변경이 있습니다. 이동할까요?")) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    window.addEventListener("beforeunload", beforeUnload);
    document.addEventListener("click", click, true);
    return () => {
      window.removeEventListener("beforeunload", beforeUnload);
      document.removeEventListener("click", click, true);
    };
  }, [dirty]);

  const update = (patch: Partial<UniformConfig>) => {
    setConfig((prev) => (prev ? { ...prev, ...patch } : prev));
    setDirty(true);
    setMessage("");
    setErrors([]);
  };

  const changePublished = (published: boolean) => {
    if (!config) return;
    const blockers = published ? uniformPublishBlockers(config) : [];
    if (blockers.length) return setErrors(["아직 공개할 수 없습니다.", ...blockers]);
    update({ published });
  };

  const save = async () => {
    if (!config) return;
    const found = validateUniformConfig(config);
    setErrors(found);
    setMessage("");
    if (found.length) return;
    if (config.published !== savedPublished && !window.confirm(config.published
      ? "저장하면 누구나 유니폼 화면을 볼 수 있게 됩니다. 공개할까요?"
      : "저장하면 유니폼 화면이 관리자 전용으로 바뀝니다. 비공개로 바꿀까요?")) return;
    setSaving(true);
    try {
      const data = await fetch("/api/admin/uniform", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ config, updatedAt: savedAt }),
      }).then(readJson);
      setConfig(data.config);
      setSavedAt(data.updatedAt);
      setSavedPublished(data.config.published);
      setDirty(false);
      setMessage("저장했습니다.");
    } catch (error) {
      setErrors((error instanceof Error ? error.message : "저장하지 못했습니다.").split("\n"));
    } finally {
      setSaving(false);
    }
  };

  if (loadError) {
    return (
      <div className="space-y-3 p-6">
        <p className="text-sm text-red-600" role="alert">{loadError}</p>
        <button type="button" className={BUTTON} onClick={load}>다시 불러오기</button>
      </div>
    );
  }
  if (!config) return <p className="p-6 text-sm text-slate-500">불러오는 중…</p>;

  const props: TabProps = { config, catalog, update };

  return (
    <div className={styles.workspace}>
      <div className={styles.toolbar}>
        <div className="flex items-center gap-2">
          <h1 className="whitespace-nowrap text-base font-bold text-slate-900">단체주문 관리</h1>
          <select
            value={config.published ? "public" : "private"} aria-label="공개 여부" onChange={(event) => changePublished(event.target.value === "public")}
            className={`min-h-11 rounded-full border-0 px-3 text-xs font-bold md:min-h-8 ${config.published ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"}`}
          >
            <option value="private">비공개 (관리자만)</option>
            <option value="public">공개</option>
          </select>
        </div>
        <div className={styles.tabs} role="tablist" aria-label="단체주문 관리 항목">
          {TABS.map((item) => (
            <button
              type="button" role="tab" key={item.id} id={`admin-uniform-tab-${item.id}`} aria-controls="admin-uniform-panel"
              aria-selected={tab === item.id} onClick={() => setTab(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
        <div className={styles.actions}>
          {dirty && <span className="text-xs text-amber-700">저장 전</span>}
          <a href="/uniform" target="_blank" className={BUTTON}>화면 보기</a>
          <button type="button" className={`${BUTTON} !border-slate-900 !bg-slate-900 !text-white`} disabled={!dirty || saving} onClick={save}>
            {saving ? "저장 중…" : "저장"}
          </button>
        </div>
      </div>

      <div className={errors.length || message ? styles.feedback : ""} aria-live="polite">
        {errors.length > 0 && (
          <ul className="space-y-1 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            {errors.map((error) => <li key={error}>{error}</li>)}
          </ul>
        )}
        {message && <p className="text-sm text-emerald-700">{message}</p>}
      </div>

      <div className={`${styles.panel} ${tab === "rules" ? styles.columns : ""}`} id="admin-uniform-panel" role="tabpanel" aria-labelledby={`admin-uniform-tab-${tab}`}>
        {tab === "products" && <ProductsTab {...props} />}
        {tab === "rules" && <RulesTab {...props} />}
        {tab === "layout" && <LayoutTab {...props} dbProducts={dbProducts} onOpenProducts={() => setTab("products")} />}
        {tab === "orders" && <OrdersTab {...props} />}
      </div>
    </div>
  );
}
