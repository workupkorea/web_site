import type { SupabaseClient } from "@supabase/supabase-js";

// Supabase는 한 번에 최대 1,000행만 돌려준다. 여러 공지의 패스 기록은 이를 훌쩍 넘으므로
// 반드시 이 함수로 끝까지 나눠 읽는다(안 그러면 최근 공지의 패스가 빠져 0%·출고로 보인다).
const PAGE_SIZE = 1000;
const ID_CHUNK = 100; // 요청 URL이 너무 길어지지 않게 공지 ID를 나눠 보낸다.

export type PassEntryRow = { notice_id: string; store_id: number; status: string; updated_at: string | null };

export async function fetchPassEntries(sb: SupabaseClient, noticeIds: string[]): Promise<PassEntryRow[]> {
  const rows: PassEntryRow[] = [];
  for (let i = 0; i < noticeIds.length; i += ID_CHUNK) {
    const ids = noticeIds.slice(i, i + ID_CHUNK);
    for (let from = 0; ; from += PAGE_SIZE) {
      const { data, error } = await sb
        .from("pass_entries")
        .select("notice_id, store_id, status, updated_at")
        .in("notice_id", ids)
        .order("notice_id")
        .order("store_id")
        .range(from, from + PAGE_SIZE - 1);
      if (error) throw new Error(error.message);
      rows.push(...((data ?? []) as PassEntryRow[]));
      if ((data ?? []).length < PAGE_SIZE) break;
    }
  }
  return rows;
}
