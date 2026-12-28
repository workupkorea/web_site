// 지점 출고 패스 공지 — 마감 자동화(크론)와 관리자 수동 버튼이 공유하는 헬퍼.
// 모든 DB 접근은 이 저장소 관례대로 서비스 롤 클라이언트(createAdminClient)를 사용한다.
// 마감 관리는 개별 공지가 아니라 "오늘 등록된 모든 공지"를 한 번에 여닫는 전사 단위 동작이다.
import { createAdminClient } from "./supabase-server";
import { logAudit } from "./audit-server";
import { sendPushToAllStores } from "./push";
import { todayKST } from "@/lib/store-changes";
import { addDays, monthStart } from "@/lib/kst";

export type NoticeStatus = "대기" | "진행중" | "마감";
export type PassStatus = "출고" | "패스";

export type NoticeSchedule = { openTime: string; closeTime: string };
const DEFAULT_SCHEDULE: NoticeSchedule = { openTime: "11:00", closeTime: "14:00" };

// 마감 관리 화면에서 설정하는 오픈/마감 시각 — site_settings(section+config) 재사용, 새 테이블 없음.
export async function getNoticeSchedule(): Promise<NoticeSchedule> {
  const sb = createAdminClient();
  const { data } = await sb.from("site_settings").select("config").eq("section", "notice_schedule").maybeSingle();
  const cfg = data?.config as Partial<NoticeSchedule> | null;
  return { openTime: cfg?.openTime || DEFAULT_SCHEDULE.openTime, closeTime: cfg?.closeTime || DEFAULT_SCHEDULE.closeTime };
}

// 오픈/마감이 자동(시스템)인지 수동(관리자)인지 notices.open_mode/close_mode에 기록한다.
// 컬럼이 아직 없는 DB에서도 상태 전환이 멈추지 않도록, 컬럼 오류면 모드 없이 한 번 더 시도한다.
export async function updateWithMode<R extends { error: { message: string } | null }>(
  run: (extra: Record<string, string | null>) => PromiseLike<R>,
  extra: Record<string, string | null>
): Promise<R> {
  const r = await run(extra);
  if (r.error && /open_mode|close_mode/.test(r.error.message)) return run({});
  return r;
}

// 오늘 날짜의 "대기" 공지를 전부 "진행중"으로 전환 — 11:00 크론 또는 관리자의 "지금 전체 오픈하기"에서 호출
export async function openTodaysNotices(opts?: { manual?: boolean }) {
  const sb = createAdminClient();
  // 크론은 11:00 고정이므로, 설정한 전체 오픈 시각이 아직 안 됐으면 열지 않는다(수동은 즉시).
  if (!opts?.manual && !isPastKstTime((await getNoticeSchedule()).openTime)) return [];
  const today = todayKST();
  const { data, error } = await updateWithMode(
    (x) =>
      sb
        .from("notices")
        .update({ status: "진행중", opened_at: new Date().toISOString(), ...x })
        .eq("notice_date", today)
        .eq("status", "대기")
        .is("open_time", null) // 개별 오픈 시각이 있는 공지는 syncScheduledNotices가 처리한다
        .select("id"),
    { open_mode: opts?.manual ? "manual" : "auto" }
  );
  if (error) throw new Error(error.message);
  const rows = data ?? [];
  if (rows.length > 0) {
    await logAudit({
      action: "update",
      resource: "notices",
      resourceLabel: "공지",
      summary: `${opts?.manual ? "수동 전체" : "자동"} 오픈 (${rows.length}건)`,
      actorName: opts?.manual ? undefined : "시스템",
    });
    await sendPushToAllStores({
      title: "지점 출고 패스",
      body: `오늘의 공지 ${rows.length}건이 열렸습니다. 출고·패스 여부를 확인해 주세요.`,
    }).catch(() => {});
  }
  return rows;
}

// "진행중"인 공지를 전부 "마감"으로 전환 — 14:00 크론 또는 관리자의 "지금 전체 마감하기"에서 호출
export async function closeOpenNotices(opts?: { manual?: boolean }) {
  const sb = createAdminClient();
  // 크론은 vercel.json에 14:00 고정이므로, 설정한 전체 마감 시각이 아직 안 됐으면 마감하지 않는다(수동은 즉시).
  if (!opts?.manual && !isPastKstTime((await getNoticeSchedule()).closeTime)) return [];
  const { data, error } = await updateWithMode(
    (x) =>
      sb
        .from("notices")
        .update({ status: "마감", closed_at: new Date().toISOString(), ...x })
        .eq("status", "진행중")
        .is("close_time", null) // 개별 마감 시각이 있는 공지는 syncScheduledNotices가 처리한다
        .select("id"),
    { close_mode: opts?.manual ? "manual" : "auto" }
  );
  if (error) throw new Error(error.message);
  const rows = data ?? [];
  if (rows.length > 0) {
    await logAudit({
      action: "update",
      resource: "notices",
      resourceLabel: "공지",
      summary: `${opts?.manual ? "수동 전체" : "자동"} 마감 (${rows.length}건)`,
      actorName: opts?.manual ? undefined : "시스템",
    });
  }
  return rows;
}

// "HH:MM" 형식 검증 — 개별 시간 입력값 정리용(빈 값/잘못된 값은 null = 전체 시각을 따름)
export function normalizeNoticeTime(v: unknown): string | null {
  return typeof v === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : null;
}

// 개별 오픈·마감 시각이 지정된 공지의 상태를 현재 시각에 맞춰 DB에 반영한다.
// 전체 크론(11:00/14:00)은 개별 시각이 없는 공지만 처리하므로, 개별 시각 공지는 화면·API가 읽힐 때
// 이 함수가 대신 전환한다(크론 호출량을 늘리지 않기 위함). 컬럼 미적용 DB에서는 조용히 건너뛴다.
export async function syncScheduledNotices() {
  try {
    const sb = createAdminClient();
    const today = todayKST();
    const nowHm = new Date().toLocaleTimeString("en-GB", { timeZone: "Asia/Seoul", hour: "2-digit", minute: "2-digit", hour12: false });

    // 개별 시각 도달한 "대기" → "진행중" (오늘 공지만)
    const { data: toOpen } = await sb
      .from("notices")
      .select("id, open_time")
      .eq("status", "대기")
      .eq("notice_date", today)
      .not("open_time", "is", null);
    const openIds = (toOpen ?? []).filter((n) => n.open_time <= nowHm).map((n) => n.id);
    if (openIds.length) {
      // eq("status","대기")로 실제 전환된 행만 돌려받는다 — 동시에 여러 화면이 읽어도 알림은 한 번만 나간다.
      const { data: opened } = await updateWithMode(
        (x) =>
          sb
            .from("notices")
            .update({ status: "진행중", opened_at: new Date().toISOString(), ...x })
            .in("id", openIds)
            .eq("status", "대기")
            .select("id"),
        { open_mode: "auto" }
      );
      if (opened?.length) {
        await logAudit({
          action: "update",
          resource: "notices",
          resourceLabel: "공지",
          summary: `개별 시각 자동 오픈 (${opened.length}건)`,
          actorName: "시스템",
        });
        await sendPushToAllStores({
          title: "지점 출고 패스",
          body: `오늘의 공지 ${opened.length}건이 열렸습니다. 출고·패스 여부를 확인해 주세요.`,
        }).catch(() => {});
      }
    }

    // 개별 마감 시각 도달한 "진행중" → "마감" (지난 날짜 공지는 시각과 무관하게 마감)
    const { data: toClose } = await sb
      .from("notices")
      .select("id, close_time, notice_date")
      .eq("status", "진행중")
      .not("close_time", "is", null);
    const closeIds = (toClose ?? [])
      .filter((n) => n.notice_date < today || n.close_time <= nowHm)
      .map((n) => n.id);
    if (closeIds.length) {
      await updateWithMode(
        (x) => sb.from("notices").update({ status: "마감", closed_at: new Date().toISOString(), ...x }).in("id", closeIds).eq("status", "진행중"),
        { close_mode: "auto" }
      );
    }

    // 개별 시각이 없는 공지는 전체 시각(마감 관리 설정)을 따른다 — 크론 시각이 고정이라 읽기 시점에 맞춰 전환한다.
    const schedule = await getNoticeSchedule();
    const closeInstant = new Date(`${today}T${schedule.closeTime}:00+09:00`).toISOString();
    if (nowHm >= schedule.closeTime) {
      // 마감 시각 이후에 관리자가 수동으로 다시 연 공지(opened_at이 마감 시각 이후)는 건드리지 않는다.
      await updateWithMode(
        (x) =>
          sb.from("notices").update({ status: "마감", closed_at: new Date().toISOString(), ...x })
            .eq("status", "진행중").eq("notice_date", today).is("close_time", null)
            .or(`opened_at.is.null,opened_at.lte.${closeInstant}`),
        { close_mode: "auto" }
      );
    }
  } catch {
    // 마이그레이션 전(open_time/close_time 컬럼 없음) 등 — 본 화면은 계속 동작해야 한다.
  }
}

export type NoticeCard = {
  notice: {
    id: string;
    status: NoticeStatus;
    notice_date: string;
    badge: string | null;
    description: string | null;
    extraImages: string[];
    // 대표 썸네일이 세로형이면 잘라내지 않고 전체를 보여준다(컬럼 미적용 시 항상 false).
    imagePortrait: boolean;
    // 공지별 개별 마감 시각("HH:MM"). null이면 전체 마감 시각을 따른다(컬럼 미적용 시 항상 null).
    closeTime: string | null;
  };
  product: {
    // 실제 상품(products 테이블) 연결이 있으면 그 id, 마감패스 전용(공지에만 존재)이면 null.
    id: string | null;
    name: string;
    tagline: string | null;
    image_url: string | null;
    // 임시등록의 "나머지 사진"은 상세페이지(detail_blocks)에 등록되는 형태로 저장된다. 마감패스 전용은 항상 빈 배열.
    detail_image_urls: string[];
    isTempOnly: boolean;
  } | null;
  passStatus: PassStatus;
  updatedAt: string | null;
};

export type PassContext = {
  store: { id: number; name: string; manager_name: string | null };
  notices: NoticeCard[];
};

// 토큰 → 지점 → 공지 조회. date를 주면 그 날짜에 등록된 공지(과거 이력 포함)를 그대로 보여주고,
// 주지 않으면 기본("오늘" 실시간) 동작이다. 지점 인증은 토큰 매칭이 전부다(별도 로그인 없음).
export async function getPassContextByToken(token: string, date?: string): Promise<PassContext | null> {
  const sb = createAdminClient();
  await syncScheduledNotices();

  const { data: store, error: storeErr } = await sb
    .from("stores")
    .select("id, name, manager_name")
    .eq("pass_link_token", token)
    .eq("is_active", true)
    .maybeSingle();
  if (storeErr || !store) return null;

  // KST 벽시계 기준 "오늘" — 서버가 UTC로 돌아도 자정 근처에서 어긋나지 않도록.
  const todayKst = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Seoul" });

  let query = sb
    .from("notices")
    .select("id, status, notice_date, badge, product_id, description, extra_images, temp_name, temp_image_url, temp_tagline")
    .order("created_at", { ascending: true });

  if (date) {
    // 캘린더로 특정 날짜를 선택한 경우 — 그날 등록된 공지를 보여준다(이력 조회).
    // "대기"는 오픈된 적 없어 지점이 패스할 기회가 없었으므로 제외한다(패스현황과 동일 기준).
    query = query.eq("notice_date", date).neq("status", "대기");
  } else {
    // 기본(실시간) 화면 — "진행중"인 공지는 날짜와 무관하게 보여준다(마감 처리가 하루를 넘겨 늦어지는
    // 경우 누락 방지). "마감"된 공지는 오늘 것만 보여준다. "대기" 상태는 아직 오픈 전이므로 노출하지 않는다.
    query = query.or(`status.eq.진행중,and(status.eq.마감,notice_date.eq.${todayKst})`);
  }

  const { data: noticeRows } = await query;

  const noticeList = noticeRows ?? [];
  if (!noticeList.length) return { store, notices: [] };

  const productIds = [...new Set(noticeList.map((n) => n.product_id).filter((id): id is string => Boolean(id)))];
  const { data: products } = productIds.length
    ? await sb.from("products").select("id, name, tagline, image_url, detail_blocks").in("id", productIds)
    : { data: [] as { id: string; name: string; tagline: string | null; image_url: string | null; detail_blocks: unknown }[] };
  const productById = new Map((products ?? []).map((p) => [p.id, p]));

  const noticeIds = noticeList.map((n) => n.id);
  // 세로 플래그는 별도 조회 — 마이그레이션 전이라 컬럼이 없어도 본 화면이 깨지지 않게 오류는 무시한다.
  const { data: portraitRows } = await sb.from("notices").select("id, temp_image_portrait").in("id", noticeIds);
  const portraitById = new Map((portraitRows ?? []).map((r) => [r.id as string, Boolean(r.temp_image_portrait)]));
  const { data: timeRows } = await sb.from("notices").select("id, close_time").in("id", noticeIds);
  const closeTimeById = new Map((timeRows ?? []).map((r) => [r.id as string, (r.close_time as string | null) ?? null]));
  const { data: entries } = await sb
    .from("pass_entries")
    .select("notice_id, status, updated_at")
    .in("notice_id", noticeIds)
    .eq("store_id", store.id);
  const entryByNotice = new Map((entries ?? []).map((e) => [e.notice_id, e]));

  const notices: NoticeCard[] = noticeList.map((n) => {
    const entry = entryByNotice.get(n.id);
    const p = n.product_id ? productById.get(n.product_id) : undefined;
    const product: NoticeCard["product"] = p
      ? {
          id: p.id,
          name: p.name,
          tagline: p.tagline,
          image_url: p.image_url,
          detail_image_urls: ((p.detail_blocks ?? []) as { imageUrl?: string }[])
            .map((b) => b.imageUrl)
            .filter((u): u is string => Boolean(u)),
          isTempOnly: false,
        }
      : {
          id: null,
          name: n.temp_name ?? "상품 정보 없음",
          tagline: n.temp_tagline,
          image_url: n.temp_image_url,
          detail_image_urls: [],
          isTempOnly: true,
        };
    return {
      notice: {
        id: n.id,
        status: n.status as NoticeStatus,
        notice_date: n.notice_date,
        badge: (n.badge ?? null) as string | null,
        description: n.description ?? null,
        extraImages: (n.extra_images ?? []) as string[],
        imagePortrait: portraitById.get(n.id) ?? false,
        closeTime: closeTimeById.get(n.id) ?? null,
      },
      product,
      passStatus: (entry?.status as PassStatus) ?? "출고",
      updatedAt: entry?.updated_at ?? null,
    };
  });

  return { store, notices };
}

// "HH:MM"(KST 벽시계 기준)이 이미 지났는지 — 서버가 UTC로 돌아도 정확히 비교되도록 +09:00을 명시한다.
export function isPastKstTime(hhmm: string): boolean {
  const todayKst = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Seoul" });
  const closeInstant = new Date(`${todayKst}T${hhmm}:00+09:00`);
  return Date.now() > closeInstant.getTime();
}

// 지점의 패스 상태 변경 — 마감 후에는 절대 허용하지 않는다(서버측 강제).
// notice.status만 믿으면 안 된다: 14:00 마감 크론이 아직 안 돌았을 때도(지연·실패 등)
// 실제 시계가 마감 시각을 지났으면 거부해야 한다.
export async function setPassStatus(noticeId: string, storeId: number, status: PassStatus) {
  const sb = createAdminClient();
  await syncScheduledNotices();
  const { data: notice, error: noticeErr } = await sb
    .from("notices")
    .select("id, status")
    .eq("id", noticeId)
    .maybeSingle();
  // 공지별 개별 마감 시각(없으면 전체 시각). 컬럼 미적용 DB에서는 null로 처리된다.
  const { data: timeRow } = await sb.from("notices").select("close_time").eq("id", noticeId).maybeSingle();
  if (noticeErr || !notice) throw new Error("공지를 찾을 수 없습니다.");
  if (notice.status !== "진행중") throw new Error("마감된 공지는 수정할 수 없습니다.");

  const schedule = await getNoticeSchedule();
  if (isPastKstTime((timeRow?.close_time as string | null) || schedule.closeTime)) throw new Error("마감된 공지는 수정할 수 없습니다.");

  const { data, error } = await sb
    .from("pass_entries")
    .upsert(
      { notice_id: noticeId, store_id: storeId, status, updated_at: new Date().toISOString() },
      { onConflict: "notice_id,store_id" }
    )
    .select()
    .single();
  if (error) throw new Error(error.message);
  return data;
}

export type PassHistoryItem = {
  noticeId: string;
  noticeDate: string;
  productName: string;
  productImage: string | null;
  passStatus: PassStatus | null;
};

export async function getStorePassHistoryByToken(
  token: string,
  year: number,
  month: number
): Promise<{ storeName: string; items: PassHistoryItem[] } | null> {
  const sb = createAdminClient();

  const { data: store } = await sb
    .from("stores")
    .select("id, name")
    .eq("pass_link_token", token)
    .eq("is_active", true)
    .maybeSingle();
  if (!store) return null;

  const mm = String(month).padStart(2, "0");
  const startDate = `${year}-${mm}-01`;
  const endDate = addDays(monthStart(`${year}-${String(month).padStart(2, "0")}-01`, 1), -1);

  const { data: noticeRows } = await sb
    .from("notices")
    .select("id, notice_date, product_id, temp_name, temp_image_url")
    .gte("notice_date", startDate)
    .lte("notice_date", endDate)
    .neq("status", "대기")
    .order("notice_date", { ascending: false });

  const noticeList = noticeRows ?? [];
  if (!noticeList.length) return { storeName: store.name, items: [] };

  const productIds = [...new Set(noticeList.map((n) => n.product_id).filter((id): id is string => Boolean(id)))];
  const { data: products } = productIds.length
    ? await sb.from("products").select("id, name, image_url").in("id", productIds)
    : { data: [] as { id: string; name: string; image_url: string | null }[] };
  const productById = new Map((products ?? []).map((p) => [p.id, p]));

  const noticeIds = noticeList.map((n) => n.id);
  const { data: entries } = await sb
    .from("pass_entries")
    .select("notice_id, status")
    .in("notice_id", noticeIds)
    .eq("store_id", store.id);
  const entryByNotice = new Map((entries ?? []).map((e) => [e.notice_id, e.status as PassStatus]));

  const items: PassHistoryItem[] = noticeList.map((n) => {
    const p = n.product_id ? productById.get(n.product_id) : undefined;
    return {
      noticeId: n.id,
      noticeDate: n.notice_date,
      productName: p?.name ?? n.temp_name ?? "상품 정보 없음",
      productImage: p?.image_url ?? n.temp_image_url ?? null,
      passStatus: entryByNotice.get(n.id) ?? null,
    };
  });

  return { storeName: store.name, items };
}

export type DatePassCounts = Record<string, { outbound: number; pass: number }>;

export async function getNoticeDateCounts(storeId: number): Promise<DatePassCounts> {
  const sb = createAdminClient();

  // 전체 공지 날짜 목록
  // "대기"(오픈 전) 공지는 지점 화면에 노출되지 않으므로 건수에서도 제외한다.
  const { data: notices } = await sb.from("notices").select("id, notice_date").neq("status", "대기");
  // 이 지점의 pass_entries (패스한 것만)
  const { data: entries } = await sb
    .from("pass_entries")
    .select("notice_id, status")
    .eq("store_id", storeId)
    .eq("status", "패스");

  const passSet = new Set((entries ?? []).map((e) => e.notice_id));

  const counts: DatePassCounts = {};
  for (const n of notices ?? []) {
    if (!n.notice_date) continue;
    const cur = counts[n.notice_date] ?? { outbound: 0, pass: 0 };
    if (passSet.has(n.id)) cur.pass += 1;
    else cur.outbound += 1;
    counts[n.notice_date] = cur;
  }
  return counts;
}
