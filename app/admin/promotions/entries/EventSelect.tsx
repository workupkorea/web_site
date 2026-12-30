"use client";

import { useRouter } from "next/navigation";
import { entriesPath, eventPhase, eventStatuses, type PromotionEvent } from "./events";

export default function EventSelect({ events, selectedId }: { events: PromotionEvent[]; selectedId: string }) {
  const router = useRouter();
  return (
    <select
      aria-label="이벤트 선택"
      value={selectedId}
      onChange={(event) => router.push(`${entriesPath}?${new URLSearchParams({ event: event.target.value })}`)}
      className="min-h-11 min-w-0 max-w-full rounded-lg border border-[var(--admin-line)] bg-white px-3 text-base font-bold text-slate-900 sm:max-w-md"
    >
      {events.map((event) => <option key={event.id} value={event.id}>{event.name}{event.id === selectedId ? "" : " · " + eventStatuses[eventPhase(event)]}</option>)}
    </select>
  );
}
