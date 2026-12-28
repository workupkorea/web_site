// 지점 SNS(릴스) 마케팅 비용 지원 — 클라이언트·서버 공용 타입과 검증 규칙
export const SUPPORT_BUCKET = "branch-support-files";
export const SUPPORT_MAX_FILE_MB = 10;
export const SUPPORT_MAX_FILE_BYTES = SUPPORT_MAX_FILE_MB * 1024 * 1024;
export const SUPPORT_MAX_FILES_PER_KIND = 3;
export const SUPPORT_ALLOWED_EXT = ["pdf", "jpg", "jpeg", "png", "webp", "heic"] as const;
export const SUPPORT_ACCEPT_ATTR = SUPPORT_ALLOWED_EXT.map((e) => "." + e).join(",");

/** 증빙 종류 — 3종 모두 최소 1개 필수 */
export const SUPPORT_FILE_KINDS = [
  { key: "estimate", label: "촬영비 견적서", short: "견적서" },
  { key: "deposit", label: "입금내역(송금 증빙)", short: "입금내역" },
  { key: "insight", label: "인스타그램 인사이트 캡처", short: "인사이트" },
] as const;
export type SupportFileKind = (typeof SUPPORT_FILE_KINDS)[number]["key"];

export const SUPPORT_STATUSES = ["접수", "보완요청", "승인", "지급완료", "반려"] as const;
export type SupportStatus = (typeof SUPPORT_STATUSES)[number];

export type SupportFile = { kind: SupportFileKind; path: string; name: string; size: number };

export type SupportCampaign = {
  id: number;
  title: string;
  start_date: string;
  end_date: string;
  support_amount: number;
  min_cost: number;
  min_followers: number;
  intro_text: string | null;
  contact_text: string | null;
  is_active: boolean;
};

export type SupportApplication = {
  id: number;
  campaign_id: number;
  store_id: number;
  influencer_handle: string;
  followers: number;
  cost: number;
  reels_url: string | null;
  contact_name: string | null;
  contact_phone: string | null;
  files: SupportFile[];
  status: SupportStatus;
  admin_memo: string | null;
  pay_month: string | null;
  acknowledged_at?: string | null;   // 지점이 지급완료를 확인한 시각(배너 숨김 기준)
  created_at: string;
  updated_at: string;
};

/** 관리자 미리보기(시뮬레이션)용 가상 신청 — 저장하지 않고 화면에서만 쓴다. 상태가 올바르지 않으면 null. */
export function makeSampleApplication(campaignId: number, storeId: number, status: string | undefined): SupportApplication | null {
  if (!status || !(SUPPORT_STATUSES as readonly string[]).includes(status)) return null;
  const st = status as SupportStatus;
  return {
    id: -1, campaign_id: campaignId, store_id: storeId, influencer_handle: "workup_influencer", followers: 31000, cost: 350000,
    reels_url: "https://www.instagram.com/reel/sample/", contact_name: "홍길동", contact_phone: "010-1234-5678", files: [], status: st,
    admin_memo: st === "보완요청" ? "입금내역에 입금자명이 보이지 않습니다. 다시 확인해 주세요." : st === "반려" ? "팔로워 1만명 미만입니다." : null,
    pay_month: st === "승인" || st === "지급완료" ? "2027-02" : null,
    created_at: new Date().toISOString(), updated_at: new Date().toISOString(),
  };
}

export function extOf(name: string): string {
  const i = name.lastIndexOf(".");
  return i >= 0 ? name.slice(i + 1).toLowerCase() : "";
}

export function validateSupportFileMeta(name: string, size: number): string | null {
  if (!(SUPPORT_ALLOWED_EXT as readonly string[]).includes(extOf(name))) {
    return `'${name}'은(는) 첨부할 수 없는 형식입니다. (PDF·이미지만 가능)`;
  }
  if (size <= 0) return `'${name}' 파일이 비어 있습니다.`;
  if (size > SUPPORT_MAX_FILE_BYTES) return `'${name}'은(는) ${SUPPORT_MAX_FILE_MB}MB를 넘습니다.`;
  return null;
}

export function fmtSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return (bytes / 1024 / 1024).toFixed(1) + "MB";
  return Math.max(1, Math.round(bytes / 1024)) + "KB";
}

export function fmtWon(n: number): string {
  return n.toLocaleString("ko-KR") + "원";
}

/** KST 기준 오늘(yyyy-mm-dd) */
export function todayKst(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Seoul" });
}

export function isWithinPeriod(c: Pick<SupportCampaign, "start_date" | "end_date">, today = todayKst()): boolean {
  return today >= c.start_date && today <= c.end_date;
}

/** 인스타 계정 정규화: URL·@ 제거 후 영문/숫자/._ 만 허용. 유효하지 않으면 null */
export function normalizeHandle(raw: string): string | null {
  let h = raw.trim().replace(/^https?:\/\/(www\.)?instagram\.com\//i, "").replace(/[/?#].*$/, "").replace(/^@/, "");
  h = h.toLowerCase();
  return /^[a-z0-9._]{1,30}$/.test(h) ? h : null;
}

/** 신청 입력값 검증 — 문제가 있으면 안내 문구, 없으면 null */
export function validateApplicationInput(
  c: Pick<SupportCampaign, "min_cost" | "min_followers">,
  input: { followers: number; cost: number; files: SupportFile[] },
): string | null {
  if (!Number.isInteger(input.followers) || input.followers < c.min_followers) {
    return `팔로워 ${c.min_followers.toLocaleString()}명 이상 계정만 지원됩니다.`;
  }
  if (!Number.isInteger(input.cost) || input.cost < c.min_cost) {
    return `촬영비 ${fmtWon(c.min_cost)} 이상만 지원됩니다.`;
  }
  for (const k of SUPPORT_FILE_KINDS) {
    if (!input.files.some((f) => f.kind === k.key)) return `${k.label}을(를) 첨부해 주세요. (증빙 미제출 시 지급 불가)`;
  }
  return null;
}

/** 신청 상태가 바뀌었음을 관리자 사이드바에 알리는 브라우저 이벤트 */
export const SUPPORT_CHANGED_EVENT = "support-changed";
