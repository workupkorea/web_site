import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { uniformStockQuantity } from "@/lib/uniform";
import UniformEditor from "./UniformEditor";
import { canViewUniform, getUniformConfig, getUniformProductDetail, uniformMetadata } from "@/lib/uniform-server";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  return uniformMetadata("로고 커스텀", `/uniform/${id}/custom`);
}

export const dynamic = "force-dynamic";

export default async function Page({ params, searchParams }: Props) {
  const config = await getUniformConfig();
  if (!(await canViewUniform(config))) notFound();

  const { id } = await params;
  const [detail, query] = await Promise.all([getUniformProductDetail(id, config), searchParams]);
  if (!detail) notFound();

  // 상세 화면에서 고른 색상·사이즈·수량. 상품에 없는 값은 무시한다.
  const { product } = detail;
  const text = (value: string | string[] | undefined) => (typeof value === "string" ? value : "");
  const color = product.colors.find((c) => c.name === text(query.color))?.name ?? product.colors[0]?.name ?? "";
  const picked = text(query.sizes).split(",");

  return (
    <UniformEditor
      key={id}
      product={product}
      rules={config.rules}
      rulesConfirmed={config.rulesConfirmed}
      color={color}
      sizes={product.sizes.filter((size) => picked.includes(size) && uniformStockQuantity(product, color, size) !== 0)}
      quantity={Number(text(query.quantity))}
    />
  );
}
