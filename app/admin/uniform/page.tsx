import { redirect } from "next/navigation";
import UniformAdmin from "./_components/UniformAdmin";
import { isAdmin } from "@/lib/admin-auth";

export const metadata = { title: "단체주문 관리" };
export const dynamic = "force-dynamic";

export default async function Page() {
  if (!(await isAdmin())) redirect("/admin");
  return <UniformAdmin />;
}
