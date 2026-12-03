// DB 상품을 유니폼 화면의 상품으로 바꾼다. 서버 화면과 관리자 미리보기가 함께 쓴다.
import { isPubliclyVisible, productDisplayName, type Product } from "@/data/products";
import type { UniformPick, UniformProduct } from "./uniform";

export const uniformPrice = (price?: string) => Number((price ?? "").replace(/[^0-9]/g, ""));

/** 숨김 상태이거나 가격이 없는 상품은 고객 화면에서 뺀다. */
export const isUniformSellable = (product: Product) => isPubliclyVisible(product) && uniformPrice(product.price) > 0;

export function toUniformProduct(product: Product, { code, category, garment, soldOutSizes, stock, purposes }: UniformPick): UniformProduct {
  return {
    id: product.id,
    category,
    garment,
    name: productDisplayName(product),
    sku: code,
    price: uniformPrice(product.price),
    consumerPrice: uniformPrice(product.consumerPrice) || null,
    images: [product.imageUrl, ...(product.subImages ?? [])].filter((url): url is string => !!url),
    colors: product.colors ?? [],
    sizes: product.sizes ?? [],
    soldOutSizes,
    stock,
    purposes,
  };
}

/** 설정한 순서대로, 화면에 낼 수 있는 상품만 */
export function toUniformProducts(picks: UniformPick[], products: Product[]): UniformProduct[] {
  const found = new Map(products.filter(isUniformSellable).map((product) => [product.id, product]));
  return picks.flatMap((pick) => {
    const product = found.get(pick.id);
    return product ? [toUniformProduct(product, pick)] : [];
  });
}
