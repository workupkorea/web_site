// /uniform 서버 전용: 설정 읽기, 접근 권한, 메타데이터, 실제 상품 조회.
import { cache } from "react";
import type { Metadata } from "next";
import { getSizeGuides, type Product } from "@/data/products";
import { isAdmin } from "./admin-auth";
import { pageMetadata } from "./seo";
import { getSiteSection } from "./site-settings";
import { createAdminClient, mapFromDb } from "./supabase-server";
import { DEFAULT_UNIFORM_CONFIG, UNIFORM_SECTION, type UniformConfig, type UniformProduct } from "./uniform";
import { normalizeUniformConfig } from "./uniform-config";
import { isUniformSellable, toUniformProduct, toUniformProducts } from "./uniform-map";

export const getUniformConfig = cache(async () => normalizeUniformConfig(await getSiteSection(UNIFORM_SECTION)));

/** 비공개 상태에서는 관리자(관리자·S관리자)만 볼 수 있다. */
export const canViewUniform = async (config: UniformConfig) => config.published || (await isAdmin());

export async function uniformMetadata(title: string, path: string): Promise<Metadata> {
  // 권한이 없는 사람에게는 탭 제목으로도 페이지의 존재가 드러나지 않게 한다.
  if (!(await canViewUniform(await getUniformConfig()))) return { robots: { index: false, follow: false } };
  return pageMetadata({ title, description: "워크업 단체복 상품과 예상 견적 확인.", path, noindex: true });
}

async function fetchProducts(ids: string[]): Promise<Product[]> {
  if (ids.length === 0) return [];
  const { data, error } = await createAdminClient().from("products").select("*").in("id", ids);
  if (error) {
    console.error("[uniform] 상품 조회 실패:", error.message);
    return [];
  }
  return (data ?? []).map(mapFromDb).filter(isUniformSellable);
}

export async function getUniformProducts({ products }: UniformConfig) {
  return toUniformProducts(products, await fetchProducts(products.map((pick) => pick.id)));
}

/** 상단 배너의 "추천 하의". 유니폼 상품에 팬츠가 없을 때만 기본 팬츠 상품을 가져온다. */
export async function getUniformHeroPants(products: UniformProduct[]) {
  if (products.some((item) => item.category === "pants" && item.images[0])) return undefined;
  const pick = DEFAULT_UNIFORM_CONFIG.products.find((item) => item.category === "pants");
  if (!pick) return undefined;
  const [product] = await fetchProducts([pick.id]);
  return product ? toUniformProduct(product, pick) : undefined;
}

/** 유니폼 대상 상품만 상세로 연다. */
export async function getUniformProductDetail(id: string, config: UniformConfig) {
  const pick = config.products.find((item) => item.id === id);
  if (!pick) return null;
  const [product] = await fetchProducts([id]);
  if (!product) return null;
  return {
    product: toUniformProduct(product, pick),
    detailBlocks: product.detailBlocks ?? [],
    sizeGuides: getSizeGuides(product),
  };
}
