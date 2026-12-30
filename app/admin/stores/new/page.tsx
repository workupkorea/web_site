import StoreForm from "../_components/StoreForm";

export default function NewStorePage() {
  return (
    <div>
      <div className="mb-8">
        <h1 className="text-xl font-bold text-slate-900">매장 추가</h1>
      </div>
      <StoreForm />
    </div>
  );
}
