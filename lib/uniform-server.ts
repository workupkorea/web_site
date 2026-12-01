// /uniform 서버 전용: 설정 읽기, 접근 권한, 메타데이터, 실제 상품 조회.
import { cache } from "react";
import type { Metadata } from "next";
import { getSizeGuides, isPubliclyVisible, productDisplayName, type Product } from "@/data/products";
import { isSuperAdmin } from "./admin-auth";
import { pageMetadata } from "./seo";
import { getSiteSection } from "./site-settings";
import { createAdminClient, mapFromDb } from "./supabase-server";
import { UNIFORM_SECTION, type UniformConfig, type UniformPick, type UniformProduct } from "./uniform";
import { normalizeUniformConfig } from "./uniform-config";

export const getUniformConfig = cache(async () => normalizeUniformConfig(await getSiteSection(UNIFORM_SECTION)));

/** 비공개 상태에서는 S관리자만 볼 수 있다. */
export const canViewUniform = async (config: UniformConfig) => config.published || (await isSuperAdmin());

export async function uniformMetadata(title: string, path: string): Promise<Metadata> {
  // 권한이 없는 사람에게는 탭 제목으로도 페이지의 존재가 드러나지 않게 한다.
  if (!(await canViewUniform(await getUniformConfig()))) return { robots: { index: false, follow: false } };
  return pageMetadata({ title, description: "워크업 유니폼 상품과 예상 견적 확인.", path, noindex: true });
}

const toNumber = (price?: string) => Number((price ?? "").replace(/[^0-9]/g, ""));

function toUniformProduct(product: Product, { code, category, garment, soldOutSizes }: UniformPick): UniformProduct {
  return {
    id: product.id,
    category,
    garment,
    name: productDisplayName(product),
    sku: code,
    price: toNumber(product.price),
    consumerPrice: toNumber(product.consumerPrice) || null,
    images: [product.imageUrl, ...(product.subImages ?? [])].filter((url): url is string => !!url),
    colors: product.colors,
    sizes: product.sizes ?? [],
    soldOutSizes,
  };
}

async function fetchProducts(ids: string[]): Promise<Product[]> {
  if (ids.length === 0) return [];
  const { data, error } = await createAdminClient().from("products").select("*").in("id", ids);
  if (error) {
    console.error("[uniform] 상품 조회 실패:", error.message);
    return [];
  }
  return (data ?? []).map(mapFromDb).filter((p) => isPubliclyVisible(p) && toNumber(p.price) > 0);
}

export async function getUniformProducts({ products }: UniformConfig): Promise<UniformProduct[]> {
  const found = await fetchProducts(products.map((pick) => pick.id));
  return products.flatMap((pick) => {
    const product = found.find((p) => p.id === pick.id);
    return product ? [toUniformProduct(product, pick)] : [];
  });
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
