// 지점 SNS(릴스) 마케팅 비용 지원 — 서버 전용 조회·저장 헬퍼
import { createAdminClient } from "./supabase-server";
import {
  SUPPORT_BUCKET, SUPPORT_FILE_KINDS, SUPPORT_MAX_FILES_PER_KIND, SUPPORT_MAX_FILE_BYTES,
  isWithinPeriod, normalizeHandle, validateApplicationInput, validateSupportFileMeta,
  type SupportApplication, type SupportCampaign, type SupportFile,
} from "./branch-support";

/** 출고패스 토큰 → 활성 지점. 공지 동기화 등 무거운 작업 없이 지점만 확인한다. */
export async function getStoreByToken(token: string): Promise<{ id: number; name: string; manager_name: string | null } | null> {
  const sb = createAdminClient();
  const { data } = await sb
    .from("stores").select("id, name, manager_name")
    .eq("pass_link_token", token).eq("is_active", true).maybeSingle();
  return data ?? null;
}

/** 지점 화면에 노출할 회차 — 활성 상태이고 운영기간 안인 가장 최신 회차. 테이블이 없으면 null. */
export async function getOpenCampaign(): Promise<SupportCampaign | null> {
  const sb = createAdminClient();
  const { data, error } = await sb
    .from("branch_support_campaigns").select("*").eq("is_active", true)
    .order("start_date", { ascending: false });
  if (error || !data) return null;
  return (data as SupportCampaign[]).find((c) => isWithinPeriod(c)) ?? null;
}

/** 관리자 미리보기용 — 기간·노출 설정과 무관하게 가장 최근 회차 */
export async function getLatestCampaign(): Promise<SupportCampaign | null> {
  const { data } = await createAdminClient().from("branch_support_campaigns").select("*").order("start_date", { ascending: false }).limit(1);
  return (data?.[0] as SupportCampaign | undefined) ?? null;
}

/** 지점의 해당 회차 신청(반려 건보다 진행 중인 건을 우선, 없으면 가장 최근 건) */
export async function getStoreApplication(campaignId: number, storeId: number): Promise<SupportApplication | null> {
  const sb = createAdminClient();
  const { data } = await sb
    .from("branch_support_applications").select("*")
    .eq("campaign_id", campaignId).eq("store_id", storeId)
    .order("created_at", { ascending: false });
  const rows = (data ?? []) as SupportApplication[];
  return rows.find((r) => r.status !== "반려") ?? rows[0] ?? null;
}

type SubmitInput = {
  handle: string; followers: number; cost: number; reelsUrl: string;
  contactName: string; contactPhone: string; files: SupportFile[];
};

/** 신청 저장 — 검증 실패 시 Error(안내 문구). 중복은 DB 부분 유니크 인덱스가 한 번 더 막는다. */
export async function submitApplication(campaign: SupportCampaign, storeId: number, input: SubmitInput): Promise<SupportApplication> {
  if (!isWithinPeriod(campaign)) throw new Error("신청 기간이 아닙니다.");

  const handle = normalizeHandle(input.handle);
  if (!handle) throw new Error("인스타그램 계정을 올바르게 입력해 주세요.");
  const reelsUrl = input.reelsUrl.trim();
  if (!/^https?:\/\//i.test(reelsUrl)) throw new Error("업로드된 릴스 주소를 https://로 시작하는 주소로 입력해 주세요.");

  // 파일: 이 지점 폴더(apply/<storeId>/…)에 올린 것만 허용 + 개수·형식·종류 검증
  const prefix = `apply/${storeId}/`;
  const files = input.files.filter((f) => SUPPORT_FILE_KINDS.some((k) => k.key === f.kind));
  for (const f of files) {
    if (typeof f.path !== "string" || !f.path.startsWith(prefix) || f.path.includes("..")) throw new Error("잘못된 첨부파일입니다.");
    const err = validateSupportFileMeta(String(f.name), Number(f.size));
    if (err) throw new Error(err);
  }
  for (const k of SUPPORT_FILE_KINDS) {
    if (files.filter((f) => f.kind === k.key).length > SUPPORT_MAX_FILES_PER_KIND) {
      throw new Error(`${k.label}은(는) 최대 ${SUPPORT_MAX_FILES_PER_KIND}개까지 첨부할 수 있습니다.`);
    }
  }
  const invalid = validateApplicationInput(campaign, { followers: input.followers, cost: input.cost, files });
  if (invalid) throw new Error(invalid);

  const sb = createAdminClient();
  const { data, error } = await sb.from("branch_support_applications").insert({
    campaign_id: campaign.id, store_id: storeId, influencer_handle: handle,
    followers: input.followers, cost: input.cost, reels_url: reelsUrl || null,
    contact_name: input.contactName.trim() || null, contact_phone: input.contactPhone.trim() || null,
    files: files.map((f) => ({ kind: f.kind, path: f.path, name: f.name, size: f.size })),
  }).select("*").single();
  if (error) {
    if (error.code === "23505") throw new Error("이미 이번 회차에 신청한 지점입니다. (지점당 1회)");
    throw new Error("신청 저장에 실패했습니다. 잠시 후 다시 시도해 주세요.");
  }
  return data as SupportApplication;
}

/** 첨부용 비공개 버킷이 없으면 생성(파일당 용량 제한 포함) */
export async function ensureSupportBucket(): Promise<boolean> {
  const sb = createAdminClient();
  const { data: buckets, error } = await sb.storage.listBuckets();
  if (error) return false;
  if (!buckets?.find((b) => b.name === SUPPORT_BUCKET)) {
    const { error: e } = await sb.storage.createBucket(SUPPORT_BUCKET, { public: false, fileSizeLimit: SUPPORT_MAX_FILE_BYTES });
    if (e) return false;
  }
  return true;
}
