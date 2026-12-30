"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isAdmin } from "@/lib/admin-auth";
import { createAdminClient } from "@/lib/supabase-server";
import { entriesPath, goldenbellEvent, mergeEvents, PROMOTION_SETTINGS_PREFIX, type EventOverride, type PromotionEvent } from "./events";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const base = "https://workup.example";

async function findEvent(id: string) {
  const { data, error } = await createAdminClient().from("site_settings")
    .select("section, config").eq("section", PROMOTION_SETTINGS_PREFIX + id);
  if (error) throw error;
  return mergeEvents(data ?? []).find((event) => event.id === id);
}

function saveConfig({ id, ...config }: PromotionEvent) {
  return createAdminClient().from("site_settings")
    .upsert({ section: PROMOTION_SETTINGS_PREFIX + id, config, updated_at: new Date().toISOString() }, { onConflict: "section" });
}

export async function setPromotionOverride(id: string, override: EventOverride): Promise<string> {
  if (!(await isAdmin())) return "관리자 로그인이 필요합니다.";
  if ((id !== goldenbellEvent.id && !uuid.test(id)) || !["", "open", "closed"].includes(override)) return "이벤트를 다시 선택해 주세요.";
  const event = await findEvent(id);
  if (!event) return "이벤트를 다시 선택해 주세요.";
  const { error } = await saveConfig({ ...event, override });
  if (error) return "이벤트 상태를 바꾸지 못했습니다. 잠시 후 다시 시도해 주세요.";
  revalidatePath(entriesPath);
  return "";
}

function validDay(value: string) {
  if (!value) return true;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const day = new Date(value);
  return !Number.isNaN(day.getTime()) && day.toISOString().slice(0, 10) === value;
}

function normalizePublicUrl(value: string) {
  if (!value) return "";
  if (value.length > 500 || /\s|\\/.test(value)) return null;
  try {
    const parsed = new URL(value, base);
    if (value.startsWith("/") && !value.startsWith("//") && parsed.origin === base && !parsed.pathname.startsWith("//")) {
      return parsed.pathname + parsed.search + parsed.hash;
    }
    if (/^https?:\/\//i.test(value) && !parsed.username && !parsed.password) return parsed.href;
  } catch {
    return null;
  }
  return null;
}

export async function savePromotionEvent(_previous: string, form: FormData): Promise<string> {
  if (!(await isAdmin())) return "관리자 로그인이 필요합니다.";

  const field = (name: string) => String(form.get(name) ?? "").trim();
  const id = field("id");
  const name = field("name");
  const start = field("start");
  const end = field("end");
  const entry = form.get("entry") === "on";
  const archived = form.get("archived") === "on";
  const publicUrl = normalizePublicUrl(field("publicUrl"));

  if (id && id !== goldenbellEvent.id && !uuid.test(id)) return "이벤트를 다시 선택해 주세요.";
  if (!name || name.length > 80) return "이벤트명을 1~80자로 입력해 주세요.";
  if (!validDay(start) || !validDay(end) || (start && end && end < start)) return "이벤트 기간을 확인해 주세요.";
  if (entry && (!start || !end)) return "영수증 응모 이벤트는 시작일과 종료일이 필요합니다.";
  if (publicUrl === null) return "안내·응모 링크를 확인해 주세요.";

  const previous = id ? await findEvent(id) : undefined;
  if (id && !previous) return "이벤트를 다시 선택해 주세요.";
  const target = id || randomUUID();
  const { error } = await saveConfig({
    id: target, name, start, end, publicUrl, entry,
    status: archived ? "archived" : "planned", override: previous?.override ?? "",
    quotas: previous?.quotas,
  });

  if (error) return "이벤트를 저장하지 못했습니다. 잠시 후 다시 시도해 주세요.";
  revalidatePath(entriesPath);
  redirect(entriesPath + "?event=" + target);
}
