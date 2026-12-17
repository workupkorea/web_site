"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { deleteMateActivityByAdmin } from "@/app/admin/mate/activities/actions";

export default function MateActivityDeleteButton({ round, activity, activityLabel = `${activity}회차` }: { round: number; activity: number; activityLabel?: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  function remove() {
    if (!window.confirm(`${round}기 ${activityLabel}를 삭제하시겠습니까?\n이 그룹의 제품 설정, 대상 인원, 응답, 결과물 링크, 평가와 코멘트가 함께 삭제됩니다.\n삭제 후 복구할 수 없습니다.`)) return;
    startTransition(async () => {
      try {
        const result = await deleteMateActivityByAdmin(round, activity);
        if (result.error) { setError(result.error); return; }
        router.replace(`/admin/mate?round=${round}&stage=operations`);
        router.refresh();
      } catch { setError("회차 삭제 상태를 확인하지 못했습니다. 새로고침해 주세요."); }
    });
  }
  return <>
    <button type="button" onClick={remove} disabled={pending} className="inline-flex min-h-9 items-center rounded-md border border-red-200 bg-white px-3 text-sm font-bold text-red-700 hover:bg-red-50 disabled:opacity-50">{pending ? "삭제 중…" : "회차 삭제"}</button>
    {error && <span role="alert" className="text-xs text-red-700">{error}</span>}
  </>;
}
