import { createAdminClient } from "@/lib/supabase-server";
import { goldenbellEvent, mergeEvents, pickEntryEvent, PROMOTION_SETTINGS_PREFIX } from "@/app/admin/promotions/entries/events";

async function loadEvents() {
  const { data, error } = await createAdminClient().from("site_settings")
    .select("section, config").like("section", PROMOTION_SETTINGS_PREFIX + "%");
  if (error) throw error;
  return mergeEvents(data ?? []);
}

/** 고객 화면의 현재 이벤트. 설정을 못 읽으면 기본 이벤트의 날짜 규칙을 따른다. */
export async function currentEntryEvent() {
  try {
    return pickEntryEvent(await loadEvents());
  } catch (error) {
    console.error("[goldenbell] failed to load events", error);
    return goldenbellEvent;
  }
}

/** 당첨기의 추첨 인원을 저장한다. */
export async function saveQuota(eventId: string, prize: "coffee" | "gold", quota: number) {
  const event = (await loadEvents()).find((item) => item.id === eventId);
  if (!event) throw new Error("Unknown promotion event");
  const { id, ...config } = { ...event, quotas: { ...event.quotas, [prize]: quota } };
  const { error } = await createAdminClient().from("site_settings")
    .upsert({ section: PROMOTION_SETTINGS_PREFIX + id, config, updated_at: new Date().toISOString() }, { onConflict: "section" });
  if (error) throw error;
}

/** 관리자 API 의 ?event= 값. 없으면 현재 이벤트, 모르는 값이면 null */
export async function adminEvent(id: string | null) {
  if (!id) return currentEntryEvent();
  return (await loadEvents()).find((item) => item.id === id && item.entry) ?? null;
}
