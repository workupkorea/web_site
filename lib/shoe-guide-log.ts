// 안전화 가이드 수정 내역·수정 요청 저장(서버 전용). site_settings.shoe_guide_log 한 행에 모아 둔다(새 테이블 불필요).
import { createAdminClient } from "@/lib/supabase-server";

const SECTION = "shoe_guide_log";
const MAX_HISTORY = 200;
const MAX_REQUESTS = 100;

export type HistoryEntry = { id: string; savedAt: string; savedBy: string; lines: string[] };
export type EditRequest = { id: string; createdAt: string; createdBy: string; memo: string };
export type GuideLog = { history: HistoryEntry[]; requests: EditRequest[] };

const uid = (p: string) => `${p}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

async function read(): Promise<{ log: GuideLog; updatedAt: string | null }> {
  const { data, error } = await createAdminClient().from("site_settings").select("config, updated_at").eq("section", SECTION).maybeSingle();
  if (error) throw new Error(error.message);
  const c = (data?.config ?? {}) as Partial<GuideLog>;
  return { log: { history: Array.isArray(c.history) ? c.history : [], requests: Array.isArray(c.requests) ? c.requests : [] }, updatedAt: data?.updated_at ?? null };
}

export async function readGuideLog(): Promise<GuideLog> { return (await read()).log; }

// 읽은 시점 그대로일 때만 쓰고, 동시에 저장되면 다시 읽어 재시도한다.
async function mutate(fn: (log: GuideLog) => GuideLog): Promise<void> {
  const table = createAdminClient().from("site_settings");
  for (let attempt = 0; attempt < 3; attempt++) {
    const { log, updatedAt } = await read();
    const next = fn(log);
    const now = new Date().toISOString();
    const res = updatedAt
      ? await table.update({ config: next, updated_at: now }).eq("section", SECTION).eq("updated_at", updatedAt).select("updated_at")
      : await table.insert({ section: SECTION, config: next, updated_at: now }).select("updated_at");
    if (res.error && res.error.code !== "23505") throw new Error(res.error.message);
    if (!res.error && res.data?.length) return;
  }
  throw new Error("다른 사람이 동시에 저장하고 있습니다. 잠시 뒤 다시 시도해 주세요.");
}

export async function appendHistory(savedBy: string, lines: string[]): Promise<void> {
  if (!lines.length) return;
  const entry: HistoryEntry = { id: uid("h"), savedAt: new Date().toISOString(), savedBy, lines };
  await mutate((log) => ({ ...log, history: [entry, ...log.history].slice(0, MAX_HISTORY) }));
}

export async function addRequest(createdBy: string, memo: string): Promise<EditRequest> {
  const req: EditRequest = { id: uid("r"), createdAt: new Date().toISOString(), createdBy, memo: memo.slice(0, 500) };
  await mutate((log) => ({ ...log, requests: [req, ...log.requests].slice(0, MAX_REQUESTS) }));
  return req;
}
