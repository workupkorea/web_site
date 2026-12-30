import { notFound } from "next/navigation";
import { createAdminClient } from "@/lib/supabase-server";
import StoreForm from "../../_components/StoreForm";

type Props = { params: Promise<{ id: string }> };

export default async function EditStorePage({ params }: Props) {
  const { id } = await params;
  const supabase = createAdminClient();
  const { data, error } = await supabase.from("stores").select("*").eq("id", id).single();
  if (error || !data) notFound();

  return (
    <div>
      <div className="mb-8">
        <h1 className="text-xl font-bold text-slate-900">{data.name}</h1>
      </div>
      <StoreForm storeId={Number(id)} initialData={data} />
    </div>
  );
}
