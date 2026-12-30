import { notFound } from "next/navigation";
import { createAdminClient, mapFromDb } from "@/lib/supabase-server";
import { products as staticProducts } from "@/data/products";
import ProductForm from "../../_components/ProductForm";

type Props = { params: Promise<{ id: string }> };

export default async function EditProductPage({ params }: Props) {
  const { id } = await params;

  let product;
  try {
    const supabase = createAdminClient();
    const { data } = await supabase.from("products").select("*").eq("id", id).single();
    product = data ? mapFromDb(data) : staticProducts.find((p) => p.id === id);
  } catch {
    product = staticProducts.find((p) => p.id === id);
  }

  if (!product) notFound();

  return (
    <div>
      <h1 className="text-xl font-bold text-slate-900 mb-4">{product.name} 수정</h1>
      <ProductForm initial={product} isEdit />
    </div>
  );
}
