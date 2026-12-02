import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

// 단독 페이지는 /lunch-duty/pop 입니다.
export default function LunchDutyEntry() {
  redirect("/lunch-duty/pop");
}
