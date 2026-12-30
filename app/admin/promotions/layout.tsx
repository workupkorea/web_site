import { requireSuperAdminPage } from "@/lib/require-super-admin";

export default async function Layout({ children }: { children: React.ReactNode }) {
  await requireSuperAdminPage();
  return children;
}
