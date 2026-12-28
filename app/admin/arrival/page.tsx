import { redirect } from "next/navigation";
import ArrivalScreen from "./_tabs/ArrivalScreen";

export const metadata = { title: "입고스케쥴" };

export default async function AdminArrivalPage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = await searchParams;
  // 기존 즐겨찾기와 공유된 출고패스 탭 주소도 새 페이지로 연결한다.
  if (query.tab === "pass") {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(query)) {
      if (key === "tab" || value === undefined) continue;
      for (const entry of Array.isArray(value) ? value : [value]) params.append(key, entry);
    }
    const suffix = params.toString();
    redirect(`/admin/pass${suffix ? `?${suffix}` : ""}`);
  }
  return <ArrivalScreen />;
}
