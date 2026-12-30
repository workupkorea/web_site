import Link from "next/link";
import IHBrandedPplListClient from "@/components/ih/branded-ppl/IHBrandedPplListClient";
import IHBrandedPplExportButton from "@/components/ih/branded-ppl/IHBrandedPplExportButton";

export default function IHBrandedPplPage() {
  return (
    <div>
      <div className="mb-6 flex items-start justify-between gap-4">
        <div>
          <nav className="text-[13px] text-slate-500 mb-1.5">Influencer Hub · 브랜디드/PPL</nav>
          <h1 className="text-xl font-bold text-slate-900">브랜디드/PPL</h1>
        </div>
        <div className="flex-shrink-0 flex items-center gap-2">
          <IHBrandedPplExportButton />
          <Link
            href="/admin/influencer-hub/branded-ppl/import"
            className="rounded-md border border-slate-200 text-slate-700 hover:border-slate-400 text-[14px] font-semibold px-4 py-2 transition-colors"
          >
            Excel 업로드
          </Link>
          <Link
            href="/admin/influencer-hub/branded-ppl/new"
            className="rounded-md bg-slate-900 hover:bg-slate-800 text-white text-[14px] font-semibold px-4 py-2 shadow-sm transition-colors"
          >
            + PPL 등록
          </Link>
        </div>
      </div>

      <IHBrandedPplListClient />
    </div>
  );
}
