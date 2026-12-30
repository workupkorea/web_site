import Link from "next/link";
import { redirect } from "next/navigation";
import { renderReviewPanels } from "@/app/goldenbell/pages";
import { isAdmin } from "@/lib/admin-auth";
import { createAdminClient } from "@/lib/supabase-server";
import "@/public/goldenbell/admin.css";
import EventControls from "./EventControls";
import EventForm from "./EventForm";
import EventSelect from "./EventSelect";
import ReviewPanels from "./ReviewPanels";
import { entriesPath, eventPhase, eventStatuses, koreaDay, mergeEvents, pickEntryEvent, PROMOTION_SETTINGS_PREFIX } from "./events";

const segment = "inline-flex min-h-11 items-center justify-center whitespace-nowrap rounded-lg border px-4 text-[13px] font-semibold sm:min-h-9";
const button = segment + " border-[var(--admin-line)] bg-white text-slate-700 hover:bg-slate-50";
// 당첨 추첨이 주 행동이다. 추첨 화면이 열려 있으면 한 번 더 눌러 목록으로 돌아간다.
const drawButton = segment + " border-[var(--admin-accent)] bg-[var(--admin-accent)] text-white hover:opacity-90";
// 같은 성격의 버튼끼리 묶고, 묶음 사이는 짧은 세로선으로 나눈다.
const divider = <span aria-hidden="true" className="hidden h-5 w-px bg-[var(--admin-line)] sm:block" />;

export default async function PromotionEntriesPage({ searchParams }: { searchParams: Promise<{ event?: string; edit?: string; new?: string }> }) {
  if (!(await isAdmin())) redirect("/member/login?from=admin");
  const query = await searchParams;
  const { data, error } = await createAdminClient().from("site_settings")
    .select("section, config").like("section", PROMOTION_SETTINGS_PREFIX + "%");
  const all = mergeEvents(data ?? []);
  const events = [...all].sort((a, b) => Number(a.status === "archived") - Number(b.status === "archived")
    || b.start.localeCompare(a.start) || a.name.localeCompare(b.name, "ko"));
  // 선택이 없으면 고객 화면에 나가고 있는 이벤트를 보여준다.
  const current = pickEntryEvent(all);
  const selected = all.find((event) => event.id === query.event) ?? all.find((event) => event.id === current.id) ?? current;
  const phase = eventPhase(selected);
  const selectedHref = entriesPath + "?event=" + selected.id;
  const adding = query.new === "1";
  const editing = query.edit === "1";
  const isEntry = Boolean(selected.entry);

  return (
    <section className="promo-page min-w-0 space-y-2">
      <header className="promo-header space-y-2">
        <div className="promo-title flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5">
          <h2 className="sr-only">프로모션</h2>
          <EventSelect events={events} selectedId={selected.id} />
          <span className="rounded-full bg-[var(--admin-info-bg)] px-3 py-1 text-xs font-semibold text-[var(--admin-info)]">{eventStatuses[phase]}{selected.override ? " · 수동" : ""}</span>
          {(selected.start || selected.end) && <span className="text-[13px] tabular-nums text-slate-600">{[selected.start, selected.end].filter(Boolean).join(" ~ ")}</span>}
        </div>
        <div className="promo-actions flex flex-wrap items-center gap-2">
          {isEntry && (
            <>
              {/* 추첨 화면 전환과 팝업은 public/goldenbell/admin-draw.js 가 처리한다. */}
              <button type="button" data-draw-open="draw" aria-pressed="false" className={drawButton}>이벤트 추첨</button>
              {divider}
            </>
          )}
          {isEntry && selected.id === current.id && <a href="/workup_luckup" target="_blank" rel="noopener noreferrer" className={button}>고객 응모</a>}
          {selected.publicUrl && <a href={selected.publicUrl} target="_blank" rel="noopener noreferrer" className={button}>{isEntry ? "공개 안내" : "공개 링크"}</a>}
          {!error && (
            <>
              {(isEntry || selected.publicUrl) && divider}
              {isEntry && <button type="button" data-draw-open="results" aria-haspopup="dialog" className={button}>이벤트 결과</button>}
              {isEntry && <EventControls key={selected.id} id={selected.id} phase={phase} override={selected.override ?? ""} ended={Boolean(selected.end) && koreaDay() > selected.end} className={button} />}
              <Link href={selectedHref + "&edit=1"} className={button}>이벤트 수정</Link>
              <Link href={selectedHref + "&new=1"} className={segment + " border-blue-300 bg-white text-blue-700 hover:bg-blue-50"}>+ 이벤트 추가</Link>
            </>
          )}
        </div>
      </header>
      {error && <p role="alert" className="text-sm text-rose-700">프로모션 목록을 불러오지 못했습니다. 잠시 후 다시 확인해 주세요.</p>}
      {!error && (adding || editing) && <EventForm key={adding ? "new" : selected.id} event={adding ? undefined : selected} cancelHref={selectedHref} />}

      <section aria-label={`${selected.name} 응모 검수`}>
        {isEntry ? <ReviewPanels key={selected.id} eventId={selected.id} html={renderReviewPanels(false, { compact: true, event: selected.id })} /> : (
          <p className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-600">이 이벤트에 연결된 응모 검수 화면이 없습니다.</p>
        )}
      </section>
    </section>
  );
}
