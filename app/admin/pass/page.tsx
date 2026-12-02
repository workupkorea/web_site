import PassTab, { PassNewWindowButton } from "../arrival/_tabs/PassTab";

export const metadata = { title: "출고패스" };

export default function AdminPassPage() {
  return (
    <>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold text-slate-900">출고패스</h1>
        <PassNewWindowButton />
      </div>
      <PassTab />
    </>
  );
}
