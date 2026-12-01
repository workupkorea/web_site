import { redirect } from "next/navigation";
import UniformAdmin from "./_components/UniformAdmin";
import { isSuperAdmin } from "@/lib/admin-auth";

export const metadata = { title: "유니폼 관리" };
export const dynamic = "force-dynamic";

export default async function Page() {
  if (!(await isSuperAdmin())) redirect("/admin");
  return <UniformAdmin />;
}
