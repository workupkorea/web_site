"use client";

import VercelTab from "./VercelTab";
import DbStatusTab from "./DbStatusTab";

// 배포와 DB 입력을 한 화면에 — 왼쪽 배포, 오른쪽 SQL
export default function DeployDbTab() {
  return (
    <div className="grid items-stretch gap-4 xl:grid-cols-2">
      <section aria-label="배포" className="min-w-0"><VercelTab /></section>
      <section aria-label="DB 입력" className="flex min-w-0 flex-col"><DbStatusTab /></section>
    </div>
  );
}
