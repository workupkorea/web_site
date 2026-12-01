import type { Metadata } from "next";
import { notFound } from "next/navigation";
import UniformCart from "./UniformCart";
import { getFooterConfig } from "@/lib/footer-server";
import { canViewUniform, getUniformConfig, getUniformProducts, uniformMetadata } from "@/lib/uniform-server";

export async function generateMetadata(): Promise<Metadata> {
  return uniformMetadata("유니폼 견적함", "/uniform/cart");
}

export const dynamic = "force-dynamic";

export default async function Page() {
  const config = await getUniformConfig();
  if (!(await canViewUniform(config))) notFound();

  const [footer, products] = await Promise.all([getFooterConfig(), getUniformProducts(config)]);
  const supplier = {
    companyName: footer.company_name,
    bizNo: footer.biz_no,
    ceo: footer.ceo,
    address: footer.address,
    phone: footer.cs_phone,
  };
  return <UniformCart products={products} supplier={supplier} rules={config.rules} rulesConfirmed={config.rulesConfirmed} />;
}
