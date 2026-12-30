import ProductForm from "../_components/ProductForm";

export default function NewProductPage() {
  return (
    <div>
      <h1 className="text-xl font-bold text-slate-900 mb-4">새 제품 추가</h1>
      <ProductForm />
    </div>
  );
}
