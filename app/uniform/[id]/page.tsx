import type { Metadata } from "next";
import { notFound } from "next/navigation";
import UniformDetail from "./UniformDetail";
import { getFooterConfig } from "@/lib/footer-server";
import { canViewUniform, getUniformConfig, getUniformProductDetail, uniformMetadata } from "@/lib/uniform-server";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const detail = await getUniformProductDetail(id, await getUniformConfig());
  return uniformMetadata(detail ? `${detail.product.name} 단체복` : "워크업 단체복", `/uniform/${id}`);
}

export const dynamic = "force-dynamic";

export default async function Page({ params }: Props) {
  const config = await getUniformConfig();
  if (!(await canViewUniform(config))) notFound();

  const { id } = await params;
  const [footer, detail] = await Promise.all([getFooterConfig(), getUniformProductDetail(id, config)]);
  if (!detail) notFound();

  return <UniformDetail key={id} {...detail} rules={config.rules} phone={footer.cs_phone} />;
}
