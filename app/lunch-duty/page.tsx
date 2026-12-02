import { notFound, redirect } from "next/navigation";
import { getAdminMember } from "@/lib/admin-auth";
import { getShareToken } from "@/lib/lunch-duty-server";

export const dynamic = "force-dynamic";

// 관리자 로그인 상태면 공유 링크로 보내고, 아니면 존재를 숨긴다(404).
export default async function LunchDutyEntry() {
  if (await getAdminMember()) {
    const token = await getShareToken(true);
    if (token) redirect(`/lunch-duty/${token}`);
  }
  notFound();
}
