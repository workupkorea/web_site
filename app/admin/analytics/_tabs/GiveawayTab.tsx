"use client";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ADMIN_SECTION_NAV_IN_CONTENT } from "@/components/admin/AdminSectionNav";
import GiveawayClaimPanel from "./GiveawayClaimPanel";
import { useStageRecorder } from "./useStageRecorder";
import {
  analyze,
  analyzeChoices,
  keyMatches,
  parsePrizeLines,
  downloadText,
  drawOne,
  drawPicks,
  fetchInstagramComments,
  insights,
  listInstagramMedia,
  parseChoices,
  parseComments,
  participantsFingerprint,
  rollNames,
  runConfetti,
  sleep,
  stampNow,
  toCsv,
  type GwChoiceAnalysis,
  type GwComment,
  type GwInsights,
  type GwMedia,
  type GwOptions,
} from "@/lib/giveaway";
import { kstDate } from "@/lib/kst";

/** 신청 마감 시각(ISO) → "11월 20일(목) 오후 11:59" */
function fmtDeadlineKo(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const wd = ["일", "월", "화", "수", "목", "금", "토"][d.getDay()];
  const h = d.getHours();
  const ap = h < 12 ? "오전" : "오후";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${d.getMonth() + 1}월 ${d.getDate()}일(${wd}) ${ap} ${h12}:${String(d.getMinutes()).padStart(2, "0")}`;
}

/** 인스타 공지(게시물·스토리)에 붙여 넣을 당첨자 발표 문구 — 상단 문구 · 당첨자 목록 · 하단 문구(신청 마감일 포함). 예비는 제외. */
function buildAnnounce(title: string, winners: { prize: string; user: string }[], deadline: string): string {
  const order: string[] = [];
  const by = new Map<string, string[]>();
  for (const w of winners) {
    const name = w.prize || "상품";
    if (!by.has(name)) {
      by.set(name, []);
      order.push(name);
    }
    by.get(name)!.push(`@${w.user}`);
  }
  const list =
    order.length > 1 ? order.map((n) => [`🎁 ${n}`, ...by.get(n)!].join("\n")).join("\n\n") : order.length ? by.get(order[0])!.join("\n") : "";
  return [
    "🎉",
    title || "이벤트",
    "당첨자를 발표합니다!",
    "",
    "이벤트에 참여해주신 모든 분께 감사드립니다.",
    "행운의 당첨자를 발표합니다.",
    "당첨되신 분들 모두 축하드려요!",
    "",
    "당첨자",
    "",
    list,
    "",
    "당첨자분들께는 DM으로 수령 정보 입력 링크를 안내드릴 예정입니다.",
    `${deadline ? `${deadline}까지` : "신청 마감일까지"} 링크를 통해 정보를 보내주세요.`,
    "",
    "⦁ 이벤트 참여 조건을 충족하지 않았거나 비공개 계정·스크랩 계정 등은 당첨 대상에서 제외 되었습니다.",
  ].join("\n");
}
/** 배송 정보 수집(신청 링크)의 마감 시각을 읽어 문구용으로 돌려준다 — 아직 링크를 만들지 않았으면 빈 문자열 */
async function fetchClaimDeadline(eventId: string): Promise<string> {
  try {
    const r = await fetch(`/api/admin/giveaway/claims/${eventId}`);
    if (!r.ok) return "";
    const j = (await r.json()) as { deadline?: string; doc?: { deadline?: string } };
    return fmtDeadlineKo(j.deadline || j.doc?.deadline || "");
  } catch {
    return "";
  }
}

/** 기록 시각("2026. 11. 18. 오전 10:49:58") → 간결하게 "11/18 10:49" */
const shortAt = (at: string) => {
  const m = at.match(/(\d{4})\.\s*(\d+)\.\s*(\d+)\.\s*(오전|오후)\s*(\d+):(\d+)/);
  if (!m) return at;
  let h = Number(m[5]) % 12;
  if (m[4] === "오후") h += 12;
  return `${Number(m[2])}/${Number(m[3])} ${String(h).padStart(2, "0")}:${m[6]}`;
};
const DAY_MS = 86400000;
/** 만료가 이 일수 이하로 남으면 경고색으로 보여준다 */
const TOKEN_WARN_DAYS = 14;

/** 서버 토큰의 만료 안내 문구 — 만료 시각은 초 단위이고 0은 만료 없음. 데이터 접근 만료도 지나면 조회가 막힌다. */
function tokenExpiryNote(j: { expiresAt?: number; dataAccessExpiresAt?: number; tokenError?: string }) {
  if (j.tokenError) return { text: `토큰 사용 불가: ${j.tokenError}`, warn: true };
  const parts: string[] = [];
  let warn = false;
  const dated = (name: string, sec: number) => {
    const daysLeft = Math.floor((sec * 1000 - Date.now()) / DAY_MS);
    if (daysLeft <= TOKEN_WARN_DAYS) warn = true;
    const date = new Date(sec * 1000).toLocaleDateString("ko-KR");
    parts.push(`${name} ${date} (${daysLeft >= 0 ? `D-${daysLeft}` : "지남"})`);
  };
  if (j.expiresAt === 0) parts.push("토큰 만료 없음");
  else if (j.expiresAt) dated("토큰 만료일", j.expiresAt);
  if (j.dataAccessExpiresAt) dated("데이터 접근 만료일", j.dataAccessExpiresAt);
  return parts.length ? { text: parts.join(" · "), warn } : null;
}
/** 11/18(수) */
const fmtMD = (ms: number) => {
  const d = new Date(ms);
  return `${d.getMonth() + 1}/${d.getDate()}(${["일", "월", "화", "수", "목", "금", "토"][d.getDay()]})`;
};
/** datetime-local 입력용 "YYYY-MM-DDTHH:mm" (로컬 시각) */
const toLocalInputMs = (ms: number) => {
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};

const HISTORY_KEY = "workup_giveaway_history_v1";
const DRAFT_KEY = "workup_giveaway_draft_v1";
const SAMPLE = [
  "minji_01 @friend1 @friend2 이벤트 참여해요! #이벤트",
  "jun.park: @sujin 같이 가고 싶어요 #이벤트",
  "@dahye99, 당첨되고 싶어요 #이벤트 @eunji",
  "haru_day @mina @yuri 너무 가고 싶어요 #이벤트",
  "sora.kim 참여합니다",
  "minji_01 @friend3 한 번 더 참여! #이벤트",
  "workup_official_kr 감사합니다 :)",
  "tae_yang @bomi @sena @ari #이벤트 응원해요",
  "nari_0412 @hyun 신청합니다 #이벤트",
  "gaon.lee @doyun #이벤트 꼭 되고 싶어요",
].join("\n");

/** 상품과 당첨 인원 (상품별로 몇 명을 뽑을지) */
interface Prize {
  id: string;
  name: string;
  count: number;
  /** 대상 키워드(쉼표 구분). 비우면 유효 참여자 전체가 대상 */
  keys?: string;
}

const prizeName = (p: { name: string }) => p.name.trim() || "상품";
const prizeKeys = (p: { keys?: string }) => (p.keys ?? "").split(",").map((k) => k.trim().toLowerCase()).filter(Boolean);
/** 당첨 항목이 이 상품의 것인지 (옛 임시 저장본에는 prizeId 가 없어 이름으로 맞춘다) */
const belongsTo = (r: { prizeId?: string; prize: string }, p: Prize) => (r.prizeId ? r.prizeId === p.id : r.prize === prizeName(p));

interface ResultItem {
  comment: GwComment;
  role: "winner" | "backup";
  label: string;
  /** 이 당첨자가 받는 상품 (예비는 승급될 때 배정) */
  prize: string;
  prizeId?: string;
  status: "ok" | "void";
  note?: string;
  /** 팔로우 확인 완료 여부 (인스타 API로는 확인 불가 → 수동 체크) */
  followOk: boolean;
  /** 취소·교체된 항목이 되돌릴 수 있도록, 누가 이 자리를 대신 맡았는지 기록 */
  link?: { kind: "promote" | "extra" | "replace" | "none"; user: string; flagged?: boolean; /** 이 취소로 새로 켠 표시 종류 (되돌릴 때 함께 해제). 없으면 비팔로우 */ flagKind?: "noFollow" | "cherry" | "inactive" };
  /** 승급·추가·교체로 이 사람이 차지한 원래 당첨 자리 이름(상품 순번). 확정할 때 라벨로 사용한다. */
  slot?: string;
}

interface DrawRecord {
  id: string;
  at: string;
  /** 이벤트 이름 (이력 관리용). 옛 기록에는 없음 */
  eventName?: string;
  postUrl: string;
  participants: number;
  validComments: number;
  fingerprint: string;
  conditions: string;
  prizes?: { name: string; count: number }[];
  winners: { label: string; prize?: string; user: string; status: string; followOk?: boolean; note?: string; commentId?: string }[];
  /** 추첨 당시 참여자 명단이 서버에 저장돼 있는지 (옛 기록은 없음) */
  hasDetail?: boolean;
  /** 참여 분석 결과(지표·차트·제품 선택). 확정 시 자동 저장되고, 기록에서 갱신할 수 있다 */
  analysis?: { ins: GwInsights; choices?: GwChoiceAnalysis };
  /** 이벤트 완료 처리 시각 (모든 당첨자 발송 후) */
  completedAt?: string;
  /** 같은 이벤트를 상품별로 나눠 만든 기록을 하나로 묶는 그룹 (기록은 각각 유지되고 목록에서만 한 줄로 보인다) */
  groupId?: string;
  groupName?: string;
  /** 운영기간 (YYYY-MM-DD). 확정할 때 자동으로 채우고 이벤트 기록에서 고칠 수 있다 */
  period?: Period;
}

type Period = { from: string; to: string };

/** 댓글 작성 시각의 처음~끝 날짜. 시각이 없으면(직접 입력) 빈 값 */
const periodFrom = (list: { ts?: string }[]): Period => {
  const days = list.flatMap((c) => (c.ts ? [kstDate(c.ts)] : [])).sort();
  return { from: days[0] ?? "", to: days[days.length - 1] ?? "" };
};
const shortDay = (d: string) => (d ? `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}` : "");
/** 여러 기록(병합)은 가장 이른 시작 ~ 가장 늦은 종료 */
const periodText = (list: { period?: Period }[]) => {
  const from = list.map((h) => h.period?.from).filter(Boolean).sort()[0] ?? "";
  const ends = list.map((h) => h.period?.to).filter(Boolean).sort();
  const to = ends[ends.length - 1] ?? "";
  return from || to ? `${shortDay(from)} ~ ${shortDay(to)}` : "미설정";
};

/** 선택 분석 결과 표시 (참여 분석·이벤트 기록에서 함께 사용) */
function ChoiceSummary({ res, name }: { res: GwChoiceAnalysis; name: string }) {
  const n = (v: number) => v.toLocaleString("ko-KR");
  const sorted = [...res.options].sort((a, b) => b.users.length - a.users.length);
  const max = Math.max(1, sorted[0]?.users.length || 1);
  const pctOf = (c: number) => (res.matchedUsers ? Math.round((c / res.matchedUsers) * 1000) / 10 : 0);
  return (
    <div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-gray-600 mb-2">
        <span>참여자 <b>{n(res.totalUsers)}</b>명</span>
        <span>선택 확인 <b>{n(res.matchedUsers)}</b>명</span>
        <span>해당 없음 <b>{n(res.unmatchedUsers)}</b>명</span>
        {res.multiUsers > 0 && <span>2개 이상 선택 <b>{n(res.multiUsers)}</b>명</span>}
        <button
          className="text-gray-500 hover:text-[#303236] hover:underline"
          onClick={() =>
            downloadText(
              `giveaway-choices-${name.replace(/[\\/:*?"<>|]/g, "").slice(0, 30) || "event"}.csv`,
              toCsv(["제품", "선택 인원", "비율(%)", "선택한 아이디"], sorted.map((o) => [o.label, o.users.length, pctOf(o.users.length), o.users.join(" ")])),
            )
          }
        >
          CSV 저장
        </button>
      </div>
      <ol className="space-y-2">
        {sorted.map((o, i) => (
          <li key={o.label + i} className="text-[14px]">
            <div className="flex items-center gap-2">
              <span className="w-6 text-gray-400 text-right">{i + 1}</span>
              <span className="w-40 truncate font-semibold text-gray-800" title={o.label}>{o.label}</span>
              <div className="flex-1 bg-gray-100 rounded h-4">
                <div className={`h-4 rounded ${i === 0 && o.users.length > 0 ? "bg-blue-600" : "bg-blue-300"}`} style={{ width: `${(o.users.length / max) * 100}%` }} />
              </div>
              <span className="w-24 text-right font-bold text-[#303236]">{n(o.users.length)}명 <span className="font-normal text-gray-400">{pctOf(o.users.length)}%</span></span>
            </div>
            {o.users.length > 0 && (
              <details className="ml-8">
                <summary className="cursor-pointer text-[12px] text-gray-400 hover:underline">선택한 아이디 보기</summary>
                <p className="mt-1 text-[12px] text-gray-500 break-all">{o.users.map((u) => "@" + u).join(" ")}</p>
              </details>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}

/** 참여 분석 차트·지표 (추첨 화면의 2번과 이벤트 기록에서 함께 사용) */
function AnalysisCharts({ ins }: { ins: GwInsights }) {
  // 24시간을 3시간씩 8칸으로 묶어 09시부터 보여준다
  const slots = [9, 12, 15, 18, 21, 0, 3, 6].map((h) => ({ h, count: ins.hourly[h] + ins.hourly[h + 1] + ins.hourly[h + 2] }));
  const maxSlot = Math.max(1, ...slots.map((x) => x.count));
  const maxDay = Math.max(1, ...ins.daily.map((d) => d.count));
  const shade = (ratio: number) => (ratio >= 1 ? "bg-blue-600" : ratio >= 0.75 ? "bg-blue-400" : ratio >= 0.45 ? "bg-blue-300" : ratio >= 0.25 ? "bg-blue-200" : "bg-blue-100");
  const box = "border border-slate-200 rounded-lg p-3 min-w-0";
  const title = "text-xs font-bold text-slate-800 mb-2.5";
  return (
    <>
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 mb-4">
        {[
          { l: "전체 댓글", v: fmt(ins.comments) },
          { l: "참여자", v: fmt(ins.users), accent: true },
          { l: "평균 멘션", v: ins.avgMentions.toFixed(1) },
          { l: "도달 추정", v: fmt(ins.uniqueMentioned), tip: "멘션된 계정 수" },
          { l: "댓글 좋아요", v: ins.totalLikes ? fmt(ins.totalLikes) : "-" },
        ].map((k) => (
          <div key={k.l} className="bg-slate-50 border border-slate-200/80 rounded-lg p-3" title={k.tip}>
            <div className="text-[11px] text-slate-500 font-medium">{k.l}</div>
            <div className={`text-base font-bold mt-0.5 ${k.accent ? "text-blue-600" : "text-slate-900"}`}>{k.v}</div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-3">
        <div className={box}>
          <div className={title}>시간대별 댓글 수</div>
          {ins.hasTime ? (
            <div className="flex items-end justify-between gap-1.5 h-24">
              {slots.map((x) => (
                <div key={x.h} className="flex-1 h-full flex flex-col items-center justify-end gap-1" title={`${x.h}~${x.h + 2}시 · ${x.count}개`}>
                  <div className={`w-full rounded-t ${shade(x.count / maxSlot)}`} style={{ height: `${x.count ? Math.max(4, (x.count / maxSlot) * 76) : 0}px` }} />
                  <span className={`text-[10px] ${x.count === maxSlot ? "text-slate-700 font-bold" : "text-slate-400"}`}>{String(x.h).padStart(2, "0")}시</span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-400">주소로 불러온 댓글에서만 시간 분석이 가능합니다.</p>
          )}
        </div>
        <div className={box}>
          <div className={title}>일자별 댓글 수</div>
          {ins.hasTime ? (
            <div className="space-y-2 text-xs max-h-24 overflow-y-auto pr-1">
              {ins.daily.map((d) => (
                <div key={d.date} className="flex items-center gap-2">
                  <span className="w-12 text-slate-500">{d.date.slice(5).replace("-", "/")}</span>
                  <div className="flex-1 bg-slate-100 rounded-full h-2 overflow-hidden">
                    <div className={`h-full rounded-full ${shade(d.count / maxDay)}`} style={{ width: `${(d.count / maxDay) * 85}%` }} />
                  </div>
                  <span className="w-9 text-right font-semibold text-slate-700">{fmt(d.count)}</span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-400">-</p>
          )}
        </div>
        <div className={box}>
          <div className={title}>댓글 많은 계정 TOP 5</div>
          <ul className="space-y-1.5 text-xs">
            {ins.topCommenters.map((t, i) => (
              <li key={t.user} className="flex items-center justify-between gap-2">
                <span className="text-slate-700 font-medium truncate">{i + 1}. @{t.user}</span>
                <span className="text-slate-500 shrink-0">{t.count}건</span>
              </li>
            ))}
          </ul>
        </div>
        <div className={box}>
          <div className={title}>많이 쓰인 해시태그</div>
          {ins.topTags.length ? (
            <div className="flex flex-wrap gap-1.5">
              {ins.topTags.map((t) => (
                <span key={t.tag} className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 text-[11px] font-medium">
                  {t.tag} ({t.count})
                </span>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-400">해시태그가 없습니다.</p>
          )}
        </div>
      </div>
    </>
  );
}

/** 이벤트 상세(추첨 당시 참여자·댓글) */
interface EventDetail {
  savedAt?: string;
  totalComments?: number;
  participants: { user: string; text: string; ts?: string; likes?: number; isReply?: boolean }[];
}

/** 참여자 표시: 팔로우 안 하고 참여한 사람 / 체리피커(경품만 노리는 사람) */
interface UserFlag {
  user: string;
  cherry: boolean;
  noFollow: boolean;
  /** 관리자가 직접 확인한 팔로우 기록. 자동 조회 결과가 아님. */
  following?: boolean;
  followCheckedAt?: string;
  /** 악플·비정상 행동 계정 (옛 데이터에는 없음 → false 취급) */
  bad?: boolean;
  /** 비활성 계정 — 제외하지 않고 '비활성' 표기만 함 (옛 데이터에는 없음 → false 취급) */
  inactive?: boolean;
  /** 악성 등록 사유 메모 */
  reason?: string;
  /** 비팔로우로 표시된 이벤트 이름들 */
  events: string[];
  at: string;
}
type Flags = Record<string, UserFlag>;

const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
/** 댓글 안에서 추첨 조건과 일치하는 부분을 표시 — 필수 키워드는 노란색, 제외 단어는 빨간색 (대소문자 무시) */
function highlightKeywords(text: string, keywords: string[], banWords: string[] = []): React.ReactNode {
  const ks = keywords.filter(Boolean);
  const bans = banWords.filter(Boolean);
  const all = [...ks, ...bans];
  if (!all.length) return text;
  const re = new RegExp(`(${all.map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`, "gi");
  const banSet = new Set(bans.map((k) => k.toLowerCase()));
  const keySet = new Set(ks.map((k) => k.toLowerCase()));
  return text.split(re).map((part, i) => {
    const low = part.toLowerCase();
    if (banSet.has(low)) return <mark key={i} className="bg-red-200 text-red-900 font-semibold rounded-sm px-0.5" title="제외 단어">{part}</mark>;
    if (keySet.has(low)) return <mark key={i} className="bg-yellow-200 text-gray-900 font-semibold rounded-sm px-0.5">{part}</mark>;
    return part;
  });
}
const igUrl = (u: string) => `https://www.instagram.com/${encodeURIComponent(u)}/`;

const clamp = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n));
const fmt = (n: number) => n.toLocaleString("ko-KR");

// 이벤트 기록 표: 머리글과 각 줄이 같은 열 폭을 쓴다 (휴대폰에서는 줄바꿈)
const HIST_ROW = "min-w-0 flex flex-wrap items-center gap-x-3 gap-y-1 sm:grid sm:grid-cols-[0.75rem_8rem_minmax(0,1fr)_4.5rem_3.5rem_4.5rem_6rem]";
export default function GiveawayTab() {
  // ── 입력 ────────────────────────────────────────────────────────────────
  const [url, setUrl] = useState("");
  const [igId, setIgId] = useState("");
  const [token, setToken] = useState("");
  const [includeReplies, setIncludeReplies] = useState(false);
  const [fetching, setFetching] = useState(false);
  const [fetchMsg, setFetchMsg] = useState("");
  const [source, setSource] = useState<"api" | "paste">("paste");
  const [apiRows, setApiRows] = useState<GwComment[]>([]);
  const [pasteText, setPasteText] = useState("");
  const [showPaste, setShowPaste] = useState(false);
  // 서버(Vercel 환경변수)에 토큰이 있으면 입력 없이 불러온다. null = 확인 중
  const [serverReady, setServerReady] = useState<boolean | null>(null);
  const [manualToken, setManualToken] = useState(false);
  const useServer = serverReady === true && !manualToken;
  const [tokenNote, setTokenNote] = useState<{ text: string; warn: boolean } | null>(null);

  // 최근 게시물에서 선택
  const [mediaList, setMediaList] = useState<GwMedia[] | null>(null);
  const [mediaLoading, setMediaLoading] = useState(false);
  const [mediaMsg, setMediaMsg] = useState("");

  // ── 이벤트 · 상품 ────────────────────────────────────────────────────────
  const [eventName, setEventName] = useState("");
  const [prizes, setPrizes] = useState<Prize[]>([{ id: "p1", name: "경품", count: 3 }]);

  // ── 조건 ────────────────────────────────────────────────────────────────
  const [minMentions, setMinMentions] = useState(0);
  const [keywords, setKeywords] = useState("");
  const [banWords, setBanWords] = useState(""); // 이 단어가 들어간 댓글은 제외
  const [exclude, setExclude] = useState("workup_official_kr");
  const [dedupe, setDedupe] = useState(true);
  const [minLength, setMinLength] = useState(0);
  // 댓글 조건(멘션·글자 수·키워드·제외 단어)은 쓸 때만 연다. 값이 있으면(복원 포함) 숨은 조건이 생기지 않게 항상 펼친다.
  const [commentCondOn, setCommentCondOn] = useState(false);
  // 값이 들어온 순간 켜 두어, 입력칸을 지우는 도중에 영역이 닫히지 않게 한다.
  if (!commentCondOn && (minMentions > 0 || minLength > 0 || keywords || banWords)) setCommentCondOn(true);
  /** 끄면 입력값도 비워 추첨에 적용되지 않게 한다 */
  const toggleCommentCond = (on: boolean) => {
    setCommentCondOn(on);
    if (on) return;
    setMinMentions(0);
    setMinLength(0);
    setKeywords("");
    setBanWords("");
  };
  const [fromStr, setFromStr] = useState("");
  const [toStr, setToStr] = useState("");

  // ── 추첨 ────────────────────────────────────────────────────────────────
  const [drawing, setDrawing] = useState(false);
  const [stageLabel, setStageLabel] = useState("");
  const [stageName, setStageName] = useState("");
  const [results, setResults] = useState<ResultItem[]>([]);
  const [msg, setMsg] = useState("");
  const [record, setRecord] = useState<DrawRecord | null>(null);
  const [history, setHistory] = useState<DrawRecord[]>([]);
  const [flags, setFlags] = useState<Flags>({});
  const stateRef = useRef<{ history: DrawRecord[]; flags: Flags }>({ history: [], flags: {} });
  /** 추첨 시점의 명단·조건 스냅샷. 확정할 때 이 값으로 기록을 만든다(그 사이 조건을 바꿔도 추첨 당시 값 유지). */
  const drawSnap = useRef<{
    stamp: { id: string; at: string };
    postUrl: string;
    participants: number;
    validComments: number;
    fingerprint: string;
    conditions: string;
    prizes: { name: string; count: number }[];
    valid: GwComment[];
    total: number;
  } | null>(null);
  const [confirming, setConfirming] = useState(false);
  // 당첨자 교체: 교체 입력을 열어 둔 행 번호와 입력값
  const [replaceIdx, setReplaceIdx] = useState<number | null>(null);
  const [replaceInput, setReplaceInput] = useState("");
  const [flagQuery, setFlagQuery] = useState("");
  const [flagAdd, setFlagAdd] = useState("");
  const [flagReason, setFlagReason] = useState("");
  const [stateMsg, setStateMsg] = useState("");
  const [histQuery, setHistQuery] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const [expandId, setExpandId] = useState<string | null>(null);
  const [detail, setDetail] = useState<EventDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailQuery, setDetailQuery] = useState("");
  const [copied, setCopied] = useState("");
  const confettiRef = useRef<HTMLCanvasElement>(null);

  const [supersedeId, setSupersedeId] = useState<string | null>(null); // 재추첨 진행 중 — 대체될 이전 확정 기록
  const [excludePast, setExcludePast] = useState(false); // 이전 이벤트 당첨자 제외
  const [bulk, setBulk] = useState<string | null>(null); // 상품 여러 줄 입력 (null = 닫힘)
  const [view, setView] = useState<"draw" | "ship" | "flags" | "hist">("draw");

  // 아이디별 과거 당첨 횟수 — 이력(서버 저장)에서 집계. 지금 진행 중인 추첨 건은 제외해 "이전" 횟수만 센다.
  // 확정된 당첨자만 센다: 예비 번호는 승급된 경우만, 취소·미팔로우로 빠진 사람은 제외.
  const winCounts = useMemo(() => {
    const m = new Map<string, number>();
    for (const h of history) {
      if (h.id === record?.id || h.id === supersedeId) continue;
      for (const w of h.winners) {
        const won = w.status === "확정" && (!w.label.startsWith("예비") || (w.note || "").includes("승급"));
        if (won) m.set(w.user.toLowerCase(), (m.get(w.user.toLowerCase()) || 0) + 1);
      }
    }
    return m;
  }, [history, record, supersedeId]);
  const winBadge = (user: string) => {
    const n = winCounts.get(user.toLowerCase()) || 0;
    return n > 0 ? (
      <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[11px] font-bold shrink-0 whitespace-nowrap" title="이전 이벤트에서 당첨된 횟수">
        {n}회 당첨
      </span>
    ) : null;
  };

  const rows = useMemo<GwComment[]>(() => (source === "api" ? apiRows : parseComments(pasteText)), [source, apiRows, pasteText]);
  // 불러온 댓글에서 아이디별 가장 최근 댓글 ID — 기록에 댓글 ID가 없을 때(예전 기록·복원) DM 발송 대상 찾기용
  // DM 자동 발송(댓글 비공개 답장)은 "댓글을 단 지 7일 이내"만 가능 → 이벤트 기간을 정할 때 참고하는 추천 일정
  //  · 가장 이른 댓글(아직 댓글이 없으면 오늘)을 시작으로 보고, 그날 + 7일이 자동 DM 가능 기한
  //  · 추천 마감 = 기한 − 2일 (마감 후 2일 안에 추첨·확정·DM 발송을 끝낼 여유)
  const dmPlan = useMemo(() => {
    const times = rows.map((r) => (r.ts ? Date.parse(r.ts) : NaN)).filter((n) => !Number.isNaN(n));
    const first = times.length ? Math.min(...times) : null;
    const now = Date.now();
    const base = first ?? now;
    const limit = base + 7 * DAY_MS;
    const end = new Date(base + 5 * DAY_MS);
    end.setHours(23, 59, 0, 0);
    return {
      hasComments: first !== null,
      base,
      limit,
      recommendedEnd: end.getTime(),
      expired: times.filter((t) => now - t > 7 * DAY_MS).length,
      total: times.length,
      daysLeft: Math.floor((limit - now) / DAY_MS),
    };
  }, [rows]);
  const [fetchedIds, setFetchedIds] = useState<Record<string, string>>({});
  const commentIdByUser = useMemo(() => {
    const m: Record<string, string> = { ...fetchedIds };
    const ts: Record<string, number> = {};
    for (const c of rows) {
      if (!c.id) continue;
      const k = c.user.toLowerCase();
      const t = c.ts ? Date.parse(c.ts) : 0;
      if (!(k in m) || t >= ts[k]) {
        m[k] = c.id;
        ts[k] = t;
      }
    }
    return m;
  }, [rows, fetchedIds]);

  const opts = useMemo<GwOptions>(
    () => ({
      minMentions: clamp(minMentions || 0, 0, 20),
      keywords: keywords
        .split(/[,\n]/)
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean),
      banWords: banWords
        .split(/[,\n]/)
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean),
      exclude: new Set([
        ...exclude
          .split(/[\s,]+/)
          .map((s) => s.replace(/^@/, "").toLowerCase())
          .filter(Boolean),
        // 체리피커·비팔로우 이력자 자동 제외 (표시 목록 기준)
        ...Object.values(flags)
          .filter((f) => f.cherry || f.bad)
          .map((f) => f.user.toLowerCase()),
        ...(excludePast ? winCounts.keys() : []),
      ]),
      dedupe,
      from: fromStr ? Date.parse(fromStr) : undefined,
      to: toStr ? Date.parse(toStr) : undefined,
      minLength: clamp(minLength || 0, 0, 500),
    }),
    [minMentions, keywords, banWords, exclude, dedupe, fromStr, toStr, minLength, flags, excludePast, winCounts],
  );

  const an = useMemo(() => analyze(rows, opts), [rows, opts]);
  const ins = useMemo(() => insights(rows), [rows]);

  // 선택형 이벤트 분석: 제품(선택지)을 하나씩 추가한다. 제품명 + 댓글에서 찾을 키워드(쉼표 구분, 비우면 제품명).
  // 입력값은 이 브라우저에 기억해 둔다.
  const CHOICE_KEY = "workup_gw_choice_items_v1";
  const [choiceItems, setChoiceItems] = useState<{ id: string; name: string; keys: string }[]>(() => {
    const blank = [{ id: newId(), name: "", keys: "" }];
    try {
      if (typeof window === "undefined") return blank;
      const raw = localStorage.getItem(CHOICE_KEY);
      if (raw) {
        const list = JSON.parse(raw) as { id: string; name: string; keys: string }[];
        if (Array.isArray(list) && list.length) return list;
      }
      // 예전 한 칸 입력 방식("제품명 = 키워드")으로 저장된 값을 옮긴다.
      const old = parseChoices(localStorage.getItem("workup_gw_choices_v1") || "");
      if (old.length) return old.map((c) => ({ id: newId(), name: c.label, keys: c.keys.join(", ") }));
    } catch {}
    return blank;
  });
  // 선택 분석은 필요한 이벤트에서만 켠다 (켬/끔은 이 브라우저에 기억)
  const CHOICE_ON_KEY = "workup_gw_choice_on_v1";
  const [choiceOn, setChoiceOn] = useState(() => {
    try {
      return typeof window !== "undefined" && localStorage.getItem(CHOICE_ON_KEY) === "1";
    } catch {
      return false;
    }
  });
  const toggleChoice = (on: boolean) => {
    setChoiceOn(on);
    try {
      localStorage.setItem(CHOICE_ON_KEY, on ? "1" : "0");
    } catch {}
  };
  const choiceRes = useMemo(() => {
    if (!choiceOn) return null;
    const choices = choiceItems
      .filter((i) => i.name.trim())
      .map((i) => ({
        label: i.name.trim(),
        keys: (i.keys.trim() || i.name).split(",").map((k) => k.trim().toLowerCase()).filter(Boolean),
      }));
    if (!choices.length) return null;
    const ex = new Set(exclude.split(/[\s,]+/).map((x) => x.replace(/^@/, "").toLowerCase()).filter(Boolean));
    return analyzeChoices(rows, choices, ex);
  }, [choiceOn, choiceItems, rows, exclude]);
  const updateChoiceItems = (next: { id: string; name: string; keys: string }[]) => {
    setChoiceItems(next);
    try {
      localStorage.setItem(CHOICE_KEY, JSON.stringify(next));
    } catch {}
  };

  // 불러온 댓글(참여 분석의 원본)을 이 브라우저에 임시 저장 → 새로고침·탭 이동 후에도 추첨 확정 전까지 그대로 쓴다.
  // 확정하면 지우고(분석 결과는 이벤트 기록에 저장됨), 다시 불러오면 덮어쓴다.
  const [draftAt, setDraftAt] = useState("");
  const stage = useStageRecorder();
  // 이벤트 기록 목록 — 지금 다시 추첨 중인 이벤트의 이전 기록은 숨긴다(진행 중인 건 기록에 섞이지 않게)
  // 방금 확정한 현재 이벤트(record)도 숨긴다 — 다음 이벤트를 시작(댓글 새로 불러오기·비우기)하면 그때 리포트 목록에 들어간다.
  const pastHistory = useMemo(
    () =>
      history.filter((h) => {
        if (h.id === supersedeId || h.id === record?.id) return false;
        // 확정 전 재추첨이 진행 중이면, 같은 게시물·같은 이름의 이전 확정 기록(= 같은 이벤트)도 진행 중 항목이므로 숨긴다.
        if (results.length > 0 && !record && h.postUrl === url.trim() && (h.eventName || "") === eventName.trim()) return false;
        return true;
      }),
    [history, supersedeId, record, results.length, url, eventName],
  );

  // ── 이벤트 기록 병합(묶기): 같은 이벤트를 상품별로 나눠 추첨한 기록을 한 줄로 묶어 본다 ──
  const [mergeSel, setMergeSel] = useState<string[]>([]);
  const [mergeMode, setMergeMode] = useState(false); // 병합할 때만 체크박스를 보여준다
  const [openGroups, setOpenGroups] = useState<string[]>([]);
  const historyView = useMemo(() => {
    const shown = pastHistory.filter((h) => !histQuery.trim() || ((h.eventName || "") + (h.groupName || "")).toLowerCase().includes(histQuery.trim().toLowerCase()));
    const groups: Record<string, DrawRecord[]> = {};
    for (const h of shown) if (h.groupId) (groups[h.groupId] ||= []).push(h);
    const seen = new Set<string>();
    const ordered: DrawRecord[] = [];
    for (const h of shown) {
      if (!h.groupId) ordered.push(h);
      else if (!seen.has(h.groupId)) {
        seen.add(h.groupId);
        ordered.push(...groups[h.groupId]);
      }
    }
    return { ordered, groups };
  }, [pastHistory, histQuery]);
  /** 이름들의 공통 앞부분 ("…(패딩)" / "…(스웻셔츠)" → "…") — 병합 이름 기본값 */
  const commonName = (names: string[]) => {
    if (!names.length) return "";
    let p = names[0];
    for (const n of names.slice(1)) {
      let i = 0;
      while (i < p.length && i < n.length && p[i] === n[i]) i++;
      p = p.slice(0, i);
    }
    return p.replace(/[\s(（\[\-–·,]+$/, "").trim();
  };
  const mergeSelected = () => {
    const recs = stateRef.current.history.filter((h) => mergeSel.includes(h.id));
    if (recs.length < 2) return;
    const name = prompt("병합한 이벤트 이름을 입력해 주세요. 기록은 각각 그대로 유지되고, 목록에서 한 줄로 묶여 보입니다.", commonName(recs.map((r) => r.eventName || "")));
    if (name === null) return;
    const gid = `g${Date.now().toString(36)}`;
    const nm = name.trim() || recs[0].eventName || "병합된 이벤트";
    saveHistory(stateRef.current.history.map((h) => (mergeSel.includes(h.id) ? { ...h, groupId: gid, groupName: nm } : h)));
    setMergeSel([]);
    setMergeMode(false);
    setOpenGroups((g) => [...g, gid]);
  };
  const ungroup = (gid: string) => {
    if (!confirm("병합을 해제할까요? 기록은 그대로 남고 각각 따로 보입니다.")) return;
    saveHistory(stateRef.current.history.map((h) => (h.groupId === gid ? { ...h, groupId: undefined, groupName: undefined } : h)));
  };
  /** 확정된 당첨자로 발표 영상 제작 (예비·취소·교체로 빠진 사람 제외, 승급자는 포함) */
  const makeVideo = (h: DrawRecord) => {
    const winners = h.winners
      .filter((w) => w.status === "확정" && (!w.label.startsWith("예비") || (w.note || "").includes("승급")))
      .map((w) => ({ label: w.label, user: w.user, prize: w.prize || w.label.replace(/\s*\d+$/, "") }));
    // 취소·교체로 빠진 번호 때문에 "8, 9, 11, 12 …"처럼 건너뛰지 않도록, 영상에서는 상품별로 1번부터 차례로 다시 매긴다
    const order: string[] = [];
    for (const w of winners) if (!order.includes(w.prize)) order.push(w.prize);
    const numOf = (l: string) => Number(l.match(/(\d+)\s*$/)?.[1] ?? 0);
    winners.sort((a, b) => order.indexOf(a.prize) - order.indexOf(b.prize) || numOf(a.label) - numOf(b.label));
    const count: Record<string, number> = {};
    for (const w of winners) count[w.prize] = (count[w.prize] || 0) + 1;
    const seen: Record<string, number> = {};
    for (const w of winners) {
      seen[w.prize] = (seen[w.prize] || 0) + 1;
      w.label = count[w.prize] > 1 ? `${w.prize} ${seen[w.prize]}` : w.prize;
    }
    if (!winners.length) {
      alert("확정된 당첨자가 없습니다.");
      return;
    }
    // 이름이 굴러갈 때 보여줄 참여자: 같은 게시물 댓글을 불러온 상태일 때만 (아니면 당첨자끼리)
    const pool = rows.length && h.postUrl && h.postUrl === url.trim() ? [...new Set(rows.map((r) => r.user))] : [];
    void stage.make({ title: h.eventName || "당첨자 발표", winners, pool });
  };
  const [showAnalysis, setShowAnalysis] = useState(true); // 2. 참여 분석 펼침
  const [showCond, setShowCond] = useState(false); // 추첨 조건 상세 팝업
  useEffect(() => {
    if (!showCond) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setShowCond(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [showCond]);
  // ── 진행 중 작업 저장: 불러온 댓글 + 추첨 조건. 이 브라우저(즉시) + 서버(다른 PC·재접속) 양쪽에 둔다. ──
  // 추첨을 확정하면 지운다(분석 결과는 이벤트 기록에 저장됨). 확정 전 추첨 결과는 저장하지 않는다.
  const draftReady = useRef(false);
  type Draft = {
    savedMs?: number;
    savedAt?: string;
    url?: string;
    source?: "api" | "paste";
    apiRows?: GwComment[];
    pasteText?: string;
    eventName?: string;
    includeReplies?: boolean;
    prizes?: Prize[];
    minMentions?: number;
    keywords?: string;
    banWords?: string;
    exclude?: string;
    dedupe?: boolean;
    excludePast?: boolean;
    minLength?: number;
    fromStr?: string;
    toStr?: string;
    /** 추첨 결과(예비 당첨자 포함)·추첨 시점 정보·확정 기록 — 확정·DM·배송 완료까지 페이지를 벗어났다 와도 이어서 쓴다 */
    record?: DrawRecord | null;
    /** 재추첨 중이면 대체될 이전 확정 기록 id — 새로고침해도 이벤트 기록 목록에서 계속 숨긴다 */
    supersedeId?: string | null;
    results?: ResultItem[];
    snap?: { stamp: ReturnType<typeof stampNow>; postUrl: string; participants: number; validComments: number; fingerprint: string; conditions: string; prizes: { name: string; count: number }[] };
  };
  /** 화면의 당첨 결과·확정 기록 비우기 (불러온 댓글·추첨 조건은 그대로) */
  function clearDrawState() {
    setResults([]);
    setRecord(null);
    setSupersedeId(null);
    drawSnap.current = null;
    setStageLabel("");
    setStageName("");
  }
  const [restored, setRestored] = useState<{ url: string; eventName: string } | null>(null); // 임시 저장에서 되살린 이벤트
  const applyDraft = (d: Draft) => {
    setRestored({ url: (d.url || "").trim(), eventName: (d.eventName || "").trim() });
    setUrl(d.url || "");
    setEventName(d.eventName || "");
    setApiRows(Array.isArray(d.apiRows) ? d.apiRows : []);
    setPasteText(d.pasteText || "");
    setSource(d.source === "api" ? "api" : "paste");
    if (typeof d.includeReplies === "boolean") setIncludeReplies(d.includeReplies);
    if (Array.isArray(d.prizes) && d.prizes.length) setPrizes(d.prizes);
    if (typeof d.minMentions === "number") setMinMentions(d.minMentions);
    if (typeof d.keywords === "string") setKeywords(d.keywords);
    if (typeof d.banWords === "string") setBanWords(d.banWords);
    if (typeof d.exclude === "string") setExclude(d.exclude);
    if (typeof d.dedupe === "boolean") setDedupe(d.dedupe);
    setExcludePast(!!d.excludePast);
    if (typeof d.minLength === "number") setMinLength(d.minLength);
    if (typeof d.fromStr === "string") setFromStr(d.fromStr);
    if (typeof d.toStr === "string") setToStr(d.toStr);
    // 브라우저 저장본 위에 서버 저장본을 덮을 때 앞의 당첨 결과·기록이 섞여 남지 않도록 먼저 비운다.
    clearDrawState();
    if (d.supersedeId) setSupersedeId(d.supersedeId);
    if (Array.isArray(d.results) && d.results.length && d.snap) {
      setResults(d.results);
      // 참여자 명단(valid·total)은 복원된 댓글·조건으로 다시 계산해 확정 때 채운다(빈 배열 표시)
      drawSnap.current = { ...d.snap, valid: [], total: 0 };
      setStageLabel("추첨 완료");
      setStageName("복원된 추첨 결과 · 확정 전");
      if (d.record) {
        setRecord(d.record); // 확정된 상태면 확정 화면(배송 정보 수집 등)까지 그대로 복원
        foldSetupSections();
      }
    }
    setDraftAt(d.savedAt || "");
  };
  const hasContent = (d: Draft | null | undefined) => !!d && ((d.apiRows?.length ?? 0) > 0 || !!d.pasteText);
  useEffect(() => {
    let local: Draft | null = null;
    try {
      const raw = localStorage.getItem(DRAFT_KEY);
      if (raw) local = JSON.parse(raw) as Draft;
    } catch {
      /* 무시 */
    }
    if (hasContent(local)) applyDraft(local as Draft);
    draftReady.current = true;
    // 서버에 더 최근 저장본이 있으면(다른 PC·브라우저 데이터 삭제 후) 그걸 쓴다.
    fetch("/api/admin/giveaway/draft")
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        const sv = j?.draft as Draft | null | undefined;
        if (hasContent(sv) && (sv!.savedMs || 0) > (local?.savedMs || 0)) applyDraft(sv!);
      })
      .catch(() => null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!draftReady.current) return;
    if (rows.length === 0) return;
    const savedMs = Date.now();
    const savedAt = new Date(savedMs).toLocaleString("ko-KR");
    const sn = drawSnap.current;
    const d: Draft = {
      savedMs, savedAt, url, source, apiRows, pasteText, eventName, includeReplies, prizes, minMentions, keywords, banWords, exclude, dedupe, excludePast, minLength, fromStr, toStr,
      ...(results.length && sn && !drawing
        ? { record, supersedeId, results, snap: { stamp: sn.stamp, postUrl: sn.postUrl, participants: sn.participants, validComments: sn.validComments, fingerprint: sn.fingerprint, conditions: sn.conditions, prizes: sn.prizes } }
        : {}),
    };
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify(d));
    } catch {
      /* 용량 초과 등 — 브라우저 저장만 건너뜀(서버 저장은 계속) */
    }
    setDraftAt(savedAt);
    const t = setTimeout(() => {
      fetch("/api/admin/giveaway/draft", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ draft: d }) }).catch(() => null);
    }, 1500);
    return () => clearTimeout(t);
  }, [url, source, apiRows, pasteText, eventName, includeReplies, prizes, minMentions, keywords, banWords, exclude, dedupe, excludePast, minLength, fromStr, toStr, rows.length, record, results, drawing, supersedeId]);
  /** 확정 전 추첨(당첨자·예비 명단)만 삭제 — 불러온 댓글·조건은 그대로 두어 바로 다시 추첨할 수 있다 */
  const discardDraw = () => {
    if (drawing || record) return;
    if (!confirm("확정하지 않은 이번 추첨 결과(당첨자·예비 명단)를 삭제할까요? 불러온 댓글과 추첨 조건은 그대로 남습니다.")) return;
    setResults([]);
    drawSnap.current = null;
    setStageLabel("");
    setStageName("");
    setReplaceIdx(null);
    setMsg("");
    setSupersedeId(null); // 재추첨을 취소하면 이전 확정 기록은 다시 기록 목록에 보인다
  };
  /** 배송까지 끝난 이벤트 정리: 임시 저장·화면을 비운다(이 이벤트는 이벤트 기록 목록에 들어간다) */
  const finishSession = () => {
    clearDraft();
    setApiRows([]);
    setPasteText("");
    setSource("paste");
    setUrl("");
    setEventName("");
    clearDrawState();
  };
  /** 불러온 게시물 해제 — 불러오기 전 화면으로 되돌린다. 추첨 조건·경품·확정된 이벤트 기록은 그대로 둔다 */
  const unloadPost = () => {
    const ask = record
      ? "불러온 게시물을 해제할까요? 확정한 당첨 기록은 이벤트 기록에 남습니다."
      : results.length
        ? "불러온 게시물을 해제할까요? 확정하지 않은 추첨 결과는 삭제됩니다."
        : "불러온 게시물과 댓글을 해제할까요?";
    if (!confirm(ask)) return;
    finishSession();
    setFromStr("");
    setToStr("");
    setFetchMsg("");
    setFetchedIds({});
    setRestored(null);
  };
  // ── 저장한 추첨 설정 ─────────────────────────────────────────────────────
  type Preset = Pick<Draft, "url" | "includeReplies" | "prizes" | "minMentions" | "minLength" | "keywords" | "banWords" | "exclude" | "dedupe" | "excludePast" | "fromStr" | "toStr"> & { eventName: string; savedAt: string };
  const [presets, setPresets] = useState<Preset[]>([]);
  const [presetMsg, setPresetMsg] = useState("");
  const requestPresets = async (input: string, init?: RequestInit) => {
    const r = await fetch(input, init);
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || `요청 실패 (${r.status})`);
    setPresets(j.list as Preset[]);
  };
  useEffect(() => {
    requestPresets("/api/admin/giveaway/presets").catch(() => setPresetMsg("저장한 설정을 불러오지 못했습니다."));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const savePreset = async () => {
    const name = eventName.trim();
    if (!name) return setPresetMsg("이벤트 이름을 입력하면 저장할 수 있습니다.");
    if (presets.some((p) => p.eventName === name) && !confirm(`"${name}" 설정이 이미 있습니다. 지금 설정으로 덮어쓸까요?`)) return;
    const preset: Preset = {
      eventName: name, savedAt: new Date().toISOString(), url: url.trim(), includeReplies, prizes, minMentions, minLength, keywords, banWords, exclude, dedupe, excludePast, fromStr, toStr,
    };
    try {
      await requestPresets("/api/admin/giveaway/presets", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ preset }) });
      setPresetMsg("저장했습니다.");
    } catch (e) {
      setPresetMsg("저장 실패: " + (e instanceof Error ? e.message : String(e)));
    }
  };
  const loadPreset = (p: Preset) => {
    // 다른 게시물의 댓글이나 추첨 결과가 화면에 있으면 섞이지 않게 비우고 적용한다.
    const reset = results.length > 0 || (rows.length > 0 && (p.url ?? "") !== url.trim());
    if (reset) {
      if (!confirm(record ? "지금 화면을 비우고 저장한 설정을 불러올까요? 확정한 당첨 기록은 이벤트 기록에 남습니다." : "지금 불러온 댓글·추첨 결과를 비우고 저장한 설정을 불러올까요?")) return;
      finishSession();
      setFetchMsg("");
      setFetchedIds({});
      setRestored(null);
    }
    setEventName(p.eventName);
    setUrl(p.url ?? "");
    setIncludeReplies(!!p.includeReplies);
    if (p.prizes?.length) setPrizes(p.prizes);
    toggleCommentCond(false);
    setMinMentions(p.minMentions ?? 0);
    setMinLength(p.minLength ?? 0);
    setKeywords(p.keywords ?? "");
    setBanWords(p.banWords ?? "");
    setExclude(p.exclude ?? "");
    setDedupe(p.dedupe ?? true);
    setExcludePast(!!p.excludePast);
    setFromStr(p.fromStr ?? "");
    setToStr(p.toStr ?? "");
    setBulk(null);
    setPresetMsg("");
  };
  const deletePreset = async (name: string) => {
    if (!confirm(`저장한 설정 "${name}"을(를) 삭제할까요?`)) return;
    try {
      await requestPresets(`/api/admin/giveaway/presets?name=${encodeURIComponent(name)}`, { method: "DELETE" });
      setPresetMsg("");
    } catch (e) {
      setPresetMsg("삭제 실패: " + (e instanceof Error ? e.message : String(e)));
    }
  };
  /**
   * 이벤트 완료 처리/취소 — 배송 정보 수집 패널의 "이벤트 완료 처리"에서 호출(모든 당첨자 발송 후에만 활성화).
   * 현재 진행 중인 이벤트를 완료하면 불러온 댓글·임시 저장을 정리하고 이벤트는 이벤트 기록(완료)으로 들어간다.
   */
  const completeEvent = (id: string, done: boolean) => {
    const at = done ? new Date().toISOString() : undefined;
    const next = stateRef.current.history.map((h) => (h.id === id ? { ...h, completedAt: at } : h));
    saveHistory(next);
    if (record?.id === id) {
      if (done) finishSession();
      else setRecord({ ...record, completedAt: undefined });
    }
  };
  const clearDraft = () => {
    try {
      localStorage.removeItem(DRAFT_KEY);
    } catch {}
    fetch("/api/admin/giveaway/draft", { method: "DELETE" }).catch(() => null);
    setDraftAt("");
  };

  // 다른 PC·탭에 남은 임시 저장본이 이미 완료한 이벤트를 되살리는 경우 — 서버 이력에서 완료 상태면 당첨 결과·기록만 내린다.
  // 불러온 댓글은 다음 이벤트의 것일 수 있어 지우지 않는다.
  const staleDone = !!record && history.some((h) => h.id === record.id && !!h.completedAt);
  useEffect(() => {
    if (staleDone) clearDrawState();
  }, [staleDone]);

  // 임시 저장본이 이미 완료 처리한 이벤트(같은 게시물·같은 이름)면 화면에 남기지 않는다. 이벤트 기록에서만 본다.
  const restoredDone =
    !!restored?.url && history.some((h) => !!h.completedAt && h.postUrl.trim() === restored.url && (h.eventName ?? "").trim() === restored.eventName);
  useEffect(() => {
    if (!restoredDone) return;
    setRestored(null);
    finishSession();
  }, [restoredDone]);

  useEffect(() => {
    fetch("/api/admin/giveaway/comments")
      .then((r) => (r.ok ? r.json() : { configured: false }))
      .then((j) => {
        setServerReady(!!j.configured);
        setTokenNote(tokenExpiryNote(j));
      })
      .catch(() => setServerReady(false));
  }, []);

  // 추첨 이력·표시 목록은 서버(site_settings.giveaway_state)에 저장 → PC가 달라도 같은 이력을 본다. 토큰은 저장하지 않는다.
  const persist = useCallback(async (h: DrawRecord[], f: Flags) => {
    try {
      const r = await fetch("/api/admin/giveaway/state", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ history: h, flags: f }),
      });
      setStateMsg(r.ok ? "" : "서버 저장 실패 — 새로고침하면 변경이 사라질 수 있습니다.");
    } catch {
      setStateMsg("서버 저장 실패 — 네트워크를 확인해 주세요.");
    }
  }, []);
  useEffect(() => {
    fetch("/api/admin/giveaway/state")
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        let h: DrawRecord[] = Array.isArray(j?.history) ? j.history : [];
        const f: Flags = j?.flags && typeof j.flags === "object" ? j.flags : {};
        // 예전에 브라우저(localStorage)에만 있던 이력은 서버가 비어 있을 때 한 번 옮긴다.
        if (!h.length) {
          try {
            const raw = localStorage.getItem(HISTORY_KEY);
            if (raw) h = JSON.parse(raw);
            if (h.length) void persist(h, f);
          } catch {
            /* 무시 */
          }
        }
        stateRef.current = { history: h, flags: f };
        setHistory(h);
        setFlags(f);
      })
      .catch(() => setStateMsg("이력을 불러오지 못했습니다."));
  }, [persist]);
  const saveHistory = useCallback(
    (h: DrawRecord[]) => {
      stateRef.current.history = h;
      setHistory(h);
      void persist(h, stateRef.current.flags);
    },
    [persist],
  );
  const saveFlags = useCallback(
    (f: Flags) => {
      stateRef.current.flags = f;
      setFlags(f);
      void persist(stateRef.current.history, f);
    },
    [persist],
  );
  /** 표시 켜기/끄기. 팔로우 확인을 포함한 모든 표시가 꺼지면 목록에서 제거 */
  const toggleFlag = (user: string, kind: "cherry" | "noFollow" | "bad" | "inactive", event?: string, reason?: string) => {
    const key = user.toLowerCase();
    const cur: UserFlag = stateRef.current.flags[key] ?? { user, cherry: false, noFollow: false, bad: false, events: [], at: new Date().toLocaleString("ko-KR") };
    const next: UserFlag = { ...cur, [kind]: !cur[kind] };
    if (kind === "noFollow") {
      next.events = next.noFollow ? (event ? [...new Set([...cur.events, event])] : cur.events) : [];
      next.following = false;
      next.followCheckedAt = next.noFollow ? new Date().toISOString() : undefined;
    }
    if (kind === "bad") next.reason = next.bad ? reason?.trim() || cur.reason : undefined;
    const all = { ...stateRef.current.flags };
    if (!next.cherry && !next.noFollow && !next.bad && !next.inactive && !next.following) delete all[key];
    else all[key] = next;
    saveFlags(all);
  };
  const setFollowStatus = (user: string, status: "unknown" | "following" | "not_following") => {
    const key = user.toLowerCase();
    const cur = stateRef.current.flags[key] ?? { user, cherry: false, noFollow: false, events: [], at: new Date().toLocaleString("ko-KR") };
    const next: UserFlag = {
      ...cur,
      following: status === "following",
      noFollow: status === "not_following",
      followCheckedAt: status === "unknown" ? undefined : new Date().toISOString(),
      events: status === "not_following" ? [...new Set([...cur.events, eventTitle()])] : [],
    };
    const all = { ...stateRef.current.flags, [key]: next };
    if (!next.cherry && !next.noFollow && !next.bad && !next.inactive && !next.following) delete all[key];
    saveFlags(all);
  };
  const followControl = (user: string, onNoFollow?: () => void, compact = false) => {
    const f = flags[user.toLowerCase()];
    const status = f?.noFollow ? "not_following" : f?.following ? "following" : "unknown";
    const checked = f?.followCheckedAt ? new Date(f.followCheckedAt).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" }) : "확인 시점 기록 없음";
    return (
      <select
        aria-label={`@${user} 팔로우 확인 상태`}
        title={status === "unknown" ? "팔로우 여부를 아직 확인하지 않았습니다. 미확인은 추첨에서 자동 제외하지 않습니다." : `수동 확인 기록 · ${checked} · 현재 상태는 재확인이 필요할 수 있습니다.`}
        className={`max-w-full rounded border px-1 ${compact ? "py-0.5 text-[11px] font-medium" : "min-h-11 text-[12px]"} ${status === "following" ? "border-emerald-200 bg-emerald-50 text-emerald-700" : status === "not_following" ? "border-red-200 bg-red-50 text-red-700" : "border-gray-200 bg-gray-50 text-gray-600"}`}
        value={status}
        onChange={(e) => {
          if (e.target.value === "not_following" && onNoFollow) onNoFollow();
          else setFollowStatus(user, e.target.value as "unknown" | "following" | "not_following");
        }}
      >
        <option value="unknown">미확인</option>
        <option value="following">팔로우 확인</option>
        <option value="not_following">비팔로우</option>
      </select>
    );
  };
  const setPeriod = (id: string, period: Period) =>
    saveHistory(stateRef.current.history.map((h) => (h.id === id ? { ...h, period } : h)));
  /** 옛 기록: 저장해 둔 참여자 댓글 날짜로 운영기간을 채운다 */
  const fillPeriod = async (h: DrawRecord) => {
    try {
      const r = await fetch(`/api/admin/giveaway/event/${h.id}`);
      const period = periodFrom(r.ok ? ((await r.json()) as EventDetail).participants : []);
      if (period.from) setPeriod(h.id, period);
      else alert("저장된 댓글 날짜가 없습니다. 직접 입력해 주세요.");
    } catch {
      alert("불러오지 못했습니다. 잠시 후 다시 시도해 주세요.");
    }
  };
  /** 이력에서 이벤트 상세(추첨 당시 참여자 명단) 열기 */
  const openDetail = async (h: DrawRecord) => {
    if (openId === h.id) {
      setOpenId(null);
      return;
    }
    setOpenId(h.id);
    setDetail(null);
    setDetailQuery("");
    setDetailLoading(true);
    try {
      const r = await fetch(`/api/admin/giveaway/event/${h.id}`);
      setDetail(r.ok ? ((await r.json()) as EventDetail) : { participants: [] });
    } catch {
      setDetail({ participants: [] });
    } finally {
      setDetailLoading(false);
    }
  };
  const deleteEvent = async (h: DrawRecord) => {
    if (!confirm(`"${h.eventName || "이벤트"}" 기록을 삭제할까요? 참여자 명단도 함께 삭제되며 되돌릴 수 없습니다.`)) return;
    saveHistory(stateRef.current.history.filter((x) => x.id !== h.id));
    if (openId === h.id) setOpenId(null);
    if (expandId === h.id) setExpandId(null);
    try {
      await fetch(`/api/admin/giveaway/event/${h.id}`, { method: "DELETE" });
    } catch {
      /* 요약은 이미 삭제됨 — 상세만 남을 수 있음 */
    }
  };
  const flagCount = (k: "cherry" | "noFollow" | "bad" | "inactive") => Object.values(flags).filter((f) => f[k]).length;

  // 최근 게시물 목록 (선택해서 불러오기)
  const loadMedia = async () => {
    setMediaLoading(true);
    setMediaMsg("");
    try {
      let list: GwMedia[];
      if (useServer) {
        const r = await fetch("/api/admin/giveaway/comments", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "media" }),
        });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j.error || `요청 실패 (${r.status})`);
        list = j.media as GwMedia[];
      } else {
        list = await listInstagramMedia({ token, igId, limit: 30, onProgress: setMediaMsg });
      }
      setMediaList(list);
      setMediaMsg(list.length ? "" : "게시물이 없습니다.");
    } catch (e) {
      setMediaMsg("목록 불러오기 실패: " + (e instanceof Error ? e.message : String(e)));
    } finally {
      setMediaLoading(false);
    }
  };
  const pickMedia = (m: GwMedia) => {
    setUrl(m.permalink);
    if (!eventName.trim()) setEventName(m.caption.split("\n")[0].trim().slice(0, 40));
    setMediaList(null);
  };

  // ── 댓글 불러오기 ────────────────────────────────────────────────────────
  const load = async () => {
    setFetching(true);
    setFetchMsg("");
    try {
      let list: GwComment[];
      if (useServer) {
        setFetchMsg("서버에서 댓글을 읽는 중… (댓글이 많으면 시간이 걸립니다)");
        const r = await fetch("/api/admin/giveaway/comments", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url, includeReplies }),
        });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j.error || `요청 실패 (${r.status})`);
        list = j.comments as GwComment[];
      } else {
        list = await fetchInstagramComments({ url, token, igId, includeReplies, onProgress: setFetchMsg });
      }
      setApiRows(list);
      setSource("api");
      setResults([]);
      setRecord(null);
      // 불러온 것이 바로 보이게 1번은 접고 참여 분석을 펼친다 (0개면 안내 문구가 보이게 그대로 둔다)
      if (list.length) {
        setShowAnalysis(true);
      }
      setFetchMsg(`댓글 ${fmt(list.length)}개를 불러왔습니다.`);
    } catch (e) {
      setFetchMsg("불러오기 실패: " + (e instanceof Error ? e.message : String(e)));
    } finally {
      setFetching(false);
    }
  };

  /**
   * 댓글 ID만 다시 불러오기 — 추첨 결과·확정 기록·불러온 댓글은 그대로 두고, 아이디별 최신 댓글 ID만 받아 DM 자동 발송에 쓴다.
   * (댓글 ID 저장 기능이 생기기 전에 만든 기록이나, 복원된 화면에서 필요) 돌려주는 값: 받은 아이디 수
   */
  const loadCommentIds = async (postUrl: string): Promise<number> => {
    const u = (postUrl || url).trim();
    if (!u) throw new Error("게시물 주소가 없습니다. 1. 댓글 불러오기에 게시물 주소를 입력해 주세요.");
    let list: GwComment[];
    if (useServer) {
      const r = await fetch("/api/admin/giveaway/comments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: u, includeReplies: true }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || `요청 실패 (${r.status})`);
      list = j.comments as GwComment[];
    } else {
      list = await fetchInstagramComments({ url: u, token, igId, includeReplies: true, onProgress: () => {} });
    }
    const m: Record<string, string> = {};
    const ts: Record<string, number> = {};
    for (const c of list) {
      if (!c.id) continue;
      const k = c.user.toLowerCase();
      const t = c.ts ? Date.parse(c.ts) : 0;
      if (!(k in m) || t >= ts[k]) {
        m[k] = c.id;
        ts[k] = t;
      }
    }
    setFetchedIds(m);
    return Object.keys(m).length;
  };

  const confetti = () => runConfetti(confettiRef.current);

  // ── 추첨 ────────────────────────────────────────────────────────────────
  // 상품별 대상: 키워드가 있는 상품은 "댓글 중 키워드를 쓴 사람"에서만 뽑는다. 1인 1회면 첫 댓글이 아니어도 인정한다.
  const allValid = useMemo(() => analyze(rows, { ...opts, dedupe: false }).valid, [rows, opts]);
  const poolFor = (pz?: Prize): GwComment[] => {
    const keys = pz ? prizeKeys(pz) : [];
    if (!keys.length) return an.valid;
    const hit = allValid.filter((c) => keys.some((k) => keyMatches(c.text.toLowerCase(), k)));
    if (!dedupe) return hit;
    const seen = new Set<string>();
    return hit.filter((c) => !seen.has(c.user.toLowerCase()) && !!seen.add(c.user.toLowerCase()));
  };
  const prizeOf = (r: ResultItem) => prizes.find((p) => belongsTo(r, p));

  const conditionText = (list: Prize[] = prizes) =>
    [
      `상품: ${list.map((p) => `${prizeName(p)} ${clamp(Number(p.count) || 0, 0, 100)}명${prizeKeys(p).length ? `(대상: ${prizeKeys(p).join("/")})` : ""}`).join(", ")} / 예비 없음(취소 시 추가 추첨)`,
      dedupe ? "1인 1회" : "댓글당 응모권",
      opts.minMentions ? `멘션 ${opts.minMentions}명 이상` : "",
      opts.keywords.length ? `키워드: ${opts.keywords.join(", ")}` : "",
      opts.banWords?.length ? `제외 단어: ${opts.banWords.join(", ")}` : "",
      opts.exclude.size ? `제외: ${[...opts.exclude].filter((u) => !(excludePast && winCounts.has(u))).join(", ")}` : "",
      excludePast ? `이전 당첨자 ${winCounts.size}명 제외` : "",
      fromStr || toStr ? `기간: ${fromStr || "처음"} ~ ${toStr || "끝"}` : "",
    ]
      .filter(Boolean)
      .join(" · ");

  const eventTitle = () => eventName.trim() || `이벤트 ${new Date().toLocaleDateString("ko-KR")}`;

  /**
   * 확정용 정리 — 취소·교체된 사람은 제거하고, 승급·추가로 들어온 사람은 원래 당첨 자리 이름을 이어받으며,
   * "대체·승급" 같은 변경 내역(비고·연결 정보)은 남기지 않는다.
   */
  const finalizeItems = (items: ResultItem[]): ResultItem[] =>
    items
      .filter((r) => r.status === "ok")
      .map((r) => {
        const promoted = r.role === "winner" && (r.label.startsWith("예비") || r.label.startsWith("추가"));
        return { ...r, label: promoted ? r.slot ?? r.label : r.label, note: undefined, link: undefined };
      });

  /** 추첨 기록 생성. 이미 있는 기록을 갱신할 때(팔로우 확인·대체)는 추첨 당시의 명단 지문·조건을 그대로 둔다. */
  const makeRecord = async (items: ResultItem[], prev?: DrawRecord | null): Promise<DrawRecord> => {
    const winners = items.map((i) => ({
      label: i.label,
      prize: i.prize,
      user: i.comment.user,
      status: i.status === "void" ? "취소" : "확정",
      followOk: !!stateRef.current.flags[i.comment.user.toLowerCase()]?.following && !stateRef.current.flags[i.comment.user.toLowerCase()]?.noFollow,
      note: i.note,
      commentId: i.comment.id, // DM 자동 발송(댓글 비공개 답장)용
    }));
    if (prev) return { ...prev, winners };
    const snap = drawSnap.current;
    if (!snap) throw new Error("추첨 결과가 없습니다.");
    return {
      id: stampNow().id,
      at: snap.stamp.at,
      eventName: eventTitle(),
      postUrl: snap.postUrl,
      participants: snap.participants,
      validComments: snap.validComments,
      fingerprint: snap.fingerprint,
      conditions: snap.conditions,
      prizes: snap.prizes.filter((p) => winners.some((w) => w.prize === p.name)),
      winners,
      analysis: { ins, choices: choiceRes ?? undefined },
      period: { from: fromStr.slice(0, 10) || periodFrom(rows).from, to: toStr.slice(0, 10) || periodFrom(rows).to },
    };
  };

  /**
   * 결과 반영. 확정 전(prev 없음)에는 화면에만 반영하고 저장하지 않는다.
   * 이미 확정된 기록이 있으면(prev) 변경 내용을 그 기록에 갱신해 서버에 저장한다.
   */
  const commit = async (items: ResultItem[], prev: DrawRecord | null) => {
    // 확정된 기록은 취소·교체·미팔로우로 빠진 내역을 남기지 않는다(현재 당첨자만 유지).
    const kept = prev ? finalizeItems(items) : items;
    setResults(kept);
    if (!prev) return;
    const rec = await makeRecord(kept, prev);
    setRecord(rec);
    saveHistory([rec, ...stateRef.current.history.filter((h) => h.id !== rec.id)].slice(0, 200));
  };

  /** 지금 화면의 참여 분석 결과를 이벤트 기록에 저장한다 (확정 후에도 추가·갱신 가능) */
  const saveAnalysisTo = (h: DrawRecord) => {
    const rec = { ...h, analysis: { ins, choices: choiceRes ?? undefined } };
    if (record?.id === h.id) setRecord(rec);
    saveHistory(stateRef.current.history.map((x) => (x.id === h.id ? rec : x)));
  };

  /** 당첨 확정 — 이 시점에 이력(서버 DB)과 당첨 횟수에 반영된다. 추첨 당시 참여자 명단도 함께 저장한다. */
  const confirmDraw = async () => {
    const snap = drawSnap.current;
    if (!snap || record || confirming) return;
    const undrawn = prizes.filter((p) => Number(p.count) > 0 && !results.some((r) => belongsTo(r, p)));
    if (undrawn.length && !confirm(`아직 뽑지 않은 상품이 있습니다: ${undrawn.map(prizeName).join(", ")}\n뽑은 상품만 확정할까요?`)) return;
    setConfirming(true);
    try {
      // 당첨 확정 자체는 팔로우 확인이 아니다. 명시적으로 확인한 기록만 반영한다.
      const finalItems = finalizeItems(results.map((r) => ({ ...r, followOk: !!stateRef.current.flags[r.comment.user.toLowerCase()]?.following && !stateRef.current.flags[r.comment.user.toLowerCase()]?.noFollow })));
      const rec = await makeRecord(finalItems, null);
      setResults(finalItems);
      try {
        const r = await fetch(`/api/admin/giveaway/event/${rec.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            totalComments: snap.valid.length ? snap.total : an.total,
            participants: (snap.valid.length ? snap.valid : an.valid).map((c) => ({ user: c.user, text: c.text, ts: c.ts, likes: c.likes, isReply: c.isReply })),
          }),
        });
        rec.hasDetail = r.ok;
      } catch {
        rec.hasDetail = false;
      }
      setRecord(rec);
      foldSetupSections();
      // 같은 이벤트를 다시 추첨해 확정한 경우 이전 확정 기록은 새 결과로 대체한다(기록이 중복되지 않게)
      const old = supersedeId;
      saveHistory([rec, ...stateRef.current.history.filter((h) => h.id !== old)].slice(0, 200));
      if (old) {
        void fetch(`/api/admin/giveaway/event/${old}`, { method: "DELETE" }).catch(() => null);
        setSupersedeId(null);
      }
      // 임시 저장은 지우지 않는다 — DM·배송 완료까지 같은 화면을 이어 쓰고, "작업 완료"를 누를 때 정리한다.
    } finally {
      setConfirming(false);
    }
  };

  /**
   * 추첨. targets 상품의 결과만 새로 뽑고 나머지 상품의 당첨자는 그대로 둔다. 한 사람은 한 상품만 당첨된다.
   * 확정한 기록이 있을 때는 전체를 다시 뽑는 것만 가능하다.
   */
  const draw = async (targets: Prize[]) => {
    if (drawing) return;
    const redrawn = targets.filter((p) => results.some((r) => belongsTo(r, p)));
    if (record && !confirm("이미 확정된 기록이 있습니다. 다시 추첨해 확정하면 기존 기록은 새 결과로 대체됩니다. 계속할까요?")) return;
    if (!record && redrawn.length && !confirm(`${redrawn.map(prizeName).join(", ")}의 확정하지 않은 당첨자가 사라집니다. 다시 뽑을까요?`)) return;
    setMsg("");
    if (!an.users.size) {
      setMsg("조건을 만족하는 참여자가 없습니다. 댓글이나 조건을 확인해 주세요.");
      return;
    }
    const names0 = prizes.map(prizeName);
    if (new Set(names0).size !== names0.length) {
      setMsg("같은 이름의 상품이 있습니다. 상품명을 다르게 적어 주세요.");
      return;
    }
    const keep = record ? [] : results.filter((r) => !targets.some((p) => belongsTo(r, p)));
    if (keep.length && drawSnap.current && drawSnap.current.postUrl !== url.trim()) {
      setMsg("게시물 주소가 바뀌었습니다. \"전체 비우기\" 후 다시 뽑아 주세요.");
      return;
    }
    const taken = new Set(keep.map((r) => r.comment.user.toLowerCase()));
    // 후보가 좁은 상품부터 뽑아야 대상이 겹칠 때 자리가 비지 않는다.
    const order = targets
      .map((pz) => ({ pz, pool: poolFor(pz), narrow: prizeKeys(pz).length > 0 }))
      .sort((x, y) => Number(y.narrow) - Number(x.narrow) || (x.narrow ? x.pool.length - y.pool.length : 0));
    const queue: ResultItem[] = [];
    const short: string[] = [];
    for (const { pz, pool } of order) {
      const n = clamp(Number(pz.count) || 0, 0, 100);
      if (!n) continue;
      const nm = prizeName(pz);
      const picked = drawPicks(pool.filter((c) => !taken.has(c.user.toLowerCase())), n, 0);
      picked.forEach((c, k) => {
        taken.add(c.user.toLowerCase());
        queue.push({ comment: c, role: "winner", label: n > 1 ? `${nm} ${k + 1}` : nm, prize: nm, prizeId: pz.id, status: "ok", followOk: false });
      });
      if (picked.length < n) short.push(`${nm} ${picked.length}/${n}명`);
    }
    if (!queue.length) {
      setMsg(short.length ? `대상 참여자가 없습니다: ${short.join(", ")}` : "상품과 당첨 인원을 1명 이상 설정해 주세요.");
      return;
    }
    if (short.length) setMsg(`대상 참여자가 부족합니다: ${short.join(", ")}`);
    // 화면과 기록에는 상품 설정 순서대로 보인다.
    const rank = (r: ResultItem) => prizes.findIndex((p) => belongsTo(r, p));
    queue.sort((x, y) => rank(x) - rank(y));

    setDrawing(true);
    setResults(keep);
    if (record) setSupersedeId(record.id); // 진행 중인 재추첨이 끝나 확정되기 전까지 기록 목록에서 숨기고, 확정 시 대체
    setRecord(null);
    const names = [...new Set(an.valid.map((r) => r.user))];
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const dur = queue.length <= 5 ? 1800 : queue.length <= 20 ? 800 : 300;
    const items: ResultItem[] = [...keep];

    for (const item of queue) {
      setStageLabel(`${item.label} 추첨 중…`);
      if (!reduced && names.length > 1) {
        await rollNames(names, dur, (n) => setStageName("@" + n));
      }
      setStageName("@" + item.comment.user);
      await sleep(reduced ? 0 : 320);
      items.push(item);
      setResults([...items]);
    }

    const drawn = prizes.filter((p) => items.some((r) => belongsTo(r, p)));
    setStageLabel("추첨 완료");
    setStageName(`당첨 ${items.filter((r) => r.status === "ok" && r.role === "winner").length}명 · 확정 전`);
    drawSnap.current = {
      stamp: stampNow(),
      postUrl: url.trim(),
      participants: an.users.size,
      validComments: an.valid.length,
      fingerprint: await participantsFingerprint(an.valid),
      conditions: conditionText(drawn),
      prizes: drawn.map((pz) => ({ name: prizeName(pz), count: clamp(Number(pz.count) || 0, 0, 100) })),
      valid: an.valid,
      total: an.total,
    };
    await commit(items, null);
    setDrawing(false);
    confetti();
  };

  /** 확정 전, 한 상품의 당첨자만 지운다 (상품 설정을 고치거나 상품을 뺄 때) */
  const clearPrize = (pz: Prize) => {
    if (drawing || record) return false;
    if (!confirm(`${prizeName(pz)}의 당첨자를 지울까요?`)) return false;
    const rest = results.filter((r) => !belongsTo(r, pz));
    setResults(rest);
    setReplaceIdx(null);
    setMsg("");
    if (!rest.length) {
      drawSnap.current = null;
      setStageLabel("");
      setStageName("");
    }
    return true;
  };

  /** 추가 당첨자 뽑기 — 확정 전·후 모두 가능. 이미 결과에 있는 사람(취소된 사람 포함)은 제외하고 무작위로 n명을 더 뽑는다. */
  const [addPrize, setAddPrize] = useState("");
  const [addCount, setAddCount] = useState(1);
  const addWinners = async () => {
    if (drawing) return;
    const prizeNames = (record?.prizes ?? prizes.map((p) => ({ name: p.name.trim() || "상품" }))).map((p) => p.name);
    const prize = addPrize || prizeNames[0] || "상품";
    const n = clamp(Number(addCount) || 0, 1, 100);
    const items = results.map((r) => ({ ...r }));
    const taken = new Set(items.map((r) => r.comment.user.toLowerCase()));
    let added = 0;
    for (let k = 0; k < n; k++) {
      const extra = drawOne(poolFor(prizes.find((p) => prizeName(p) === prize)), taken);
      if (!extra) break;
      taken.add(extra.user.toLowerCase());
      const seq = items.filter((r) => r.label.startsWith("추가") || (r.slot || "").includes("추가")).length + 1;
      items.push({ comment: extra, role: "winner", label: `추가 ${seq}`, prize, prizeId: prizes.find((p) => prizeName(p) === prize)?.id, slot: `${prize} 추가 ${seq}`, status: "ok", followOk: false, note: "추가 당첨" });
      added++;
    }
    if (!added) return setMsg("더 뽑을 참여자가 없습니다.");
    setMsg(added < n ? `참여자가 부족해 ${added}명만 추가로 뽑았습니다.` : `${added}명을 추가로 뽑았습니다.`);
    await commit(items, record);
  };

  /** 비팔로우 참여자로 표시 (이미 표시돼 있으면 그대로 둔다) */
  const markNoFollow = (user: string) => {
    if (!stateRef.current.flags[user.toLowerCase()]?.noFollow) toggleFlag(user, "noFollow", eventTitle());
  };

  /**
   * 당첨 취소 → 예비 승급(상품 승계), 예비가 없으면 한 명 더 추첨.
   * reason "nofollow": 팔로우하지 않고 참여한 경우 — 비팔로우 참여자 목록에도 자동 등록한다.
   */
  const voidWinner = async (idx: number, reason: "cancel" | "nofollow" | "cherry" | "inactive" = "cancel") => {
    const items = results.map((r) => ({ ...r }));
    const target = items[idx];
    if (!target || target.status === "void") return;
    const why = { cancel: "취소", nofollow: "미팔로우", cherry: "체리피커", inactive: "비활성 계정" }[reason];
    target.status = "void";
    target.note = { cancel: "당첨 취소", nofollow: "팔로우 미이행", cherry: "체리피커 취소", inactive: "비활성 계정 취소" }[reason];
    // 표시(비팔로우·체리·비활성)를 이번에 새로 켰는지 기억해 두었다가 되돌릴 때 같이 해제한다.
    const flagKind = reason === "nofollow" ? "noFollow" : reason === "cherry" || reason === "inactive" ? reason : undefined;
    const newlyFlagged = !!flagKind && !stateRef.current.flags[target.comment.user.toLowerCase()]?.[flagKind];
    if (reason === "nofollow") markNoFollow(target.comment.user);
    else if (flagKind && newlyFlagged) toggleFlag(target.comment.user, flagKind);
    // 예비 순번이 취소되는 경우엔 대신 들어올 사람이 없다(당첨자 자리만 채운다)
    if (target.role === "backup") {
      target.link = { kind: "none", user: "", flagged: newlyFlagged, flagKind };
      await commit(items, record);
      return;
    }
    const promote = items.find((r) => r.role === "backup" && r.status === "ok");
    target.link = { kind: "none", user: "", flagged: newlyFlagged, flagKind };
    if (promote) {
      promote.role = "winner";
      promote.prize = target.prize;
      promote.slot = target.slot ?? target.label;
      promote.note = `${target.label} ${why}로 승급`;
      target.link = { kind: "promote", user: promote.comment.user, flagged: newlyFlagged, flagKind };
    } else {
      const taken = new Set(items.map((r) => r.comment.user.toLowerCase()));
      const extra = drawOne(poolFor(prizeOf(target)), taken);
      if (extra) {
        items.push({ comment: extra, role: "winner", label: `추가 ${items.filter((r) => r.label.startsWith("추가")).length + 1}`, prize: target.prize, prizeId: target.prizeId, slot: target.slot ?? target.label, status: "ok", followOk: false, note: `${target.label} ${why}로 추가 추첨` });
        target.link = { kind: "extra", user: extra.user, flagged: newlyFlagged, flagKind };
      } else setMsg("더 뽑을 참여자가 없습니다.");
    }
    await commit(items, record);
  };

  /**
   * 특정 당첨자를 다른 아이디로 교체. 같은 순번·상품 자리를 그대로 이어받고, 원래 사람은 "교체"로 취소 처리된다.
   * userIn 이 있으면 그 아이디로(참여자 명단에서 고르거나 직접 입력), 없으면 남은 참여자 중 무작위로 뽑는다.
   */
  const replaceWinner = async (idx: number, userIn: string | null) => {
    const items = results.map((r) => ({ ...r }));
    const target = items[idx];
    if (!target || target.status === "void") return;
    let comment: GwComment | null = null;
    let outside = false;
    if (userIn !== null) {
      const u = userIn.trim().replace(/^@/, "");
      if (!/^[A-Za-z0-9._]{1,30}$/.test(u)) {
        setMsg("교체할 아이디 형식을 확인해 주세요. (영문·숫자·._, @ 제외)");
        return;
      }
      const dupIdx = items.findIndex((r) => r.status === "ok" && r.comment.user.toLowerCase() === u.toLowerCase());
      if (dupIdx >= 0) {
        const dup = items[dupIdx];
        // 예비는 아직 당첨자가 아니므로, 예비 명단에 있는 아이디로 교체하면 그 예비를 이 자리로 승급시킨다.
        if (dup.role === "backup" && target.role === "winner") {
          target.status = "void";
          target.note = `@${dup.comment.user}로 교체`;
          target.link = { kind: "promote", user: dup.comment.user };
          dup.role = "winner";
          dup.prize = target.prize;
          dup.slot = target.slot ?? target.label;
          dup.note = `${target.label} 교체로 승급`;
          setMsg("");
          setReplaceIdx(null);
          setReplaceInput("");
          await commit(items, record);
          return;
        }
        setMsg("이미 결과에 있는 아이디입니다.");
        return;
      }
      if (stateRef.current.flags[u.toLowerCase()]?.bad && !confirm(`@${u}는 악성 계정으로 등록돼 있습니다. 그래도 교체 당첨자로 지정할까요?`)) return;
      const hit = an.valid.find((c) => c.user.toLowerCase() === u.toLowerCase());
      outside = !hit;
      comment = hit ?? { user: u, text: "" };
    } else {
      comment = drawOne(poolFor(prizeOf(target)), new Set(items.map((r) => r.comment.user.toLowerCase())));
      if (!comment) {
        setMsg("더 뽑을 참여자가 없습니다.");
        return;
      }
    }
    target.status = "void";
    target.note = `@${comment.user}로 교체`;
    target.link = { kind: "replace", user: comment.user };
    items.splice(idx + 1, 0, {
      comment,
      role: target.role,
      label: target.label,
      prize: target.prize,
      prizeId: target.prizeId,
      slot: target.slot,
      status: "ok",
      followOk: false,
      note: `@${target.comment.user} 대체${outside ? " · 참여자 명단 외" : ""}`,
    });
    setMsg("");
    setReplaceIdx(null);
    setReplaceInput("");
    await commit(items, record);
  };

  /**
   * 취소·교체·미팔로우 되돌리기 — 원래 사람이 자리로 돌아오고, 대신 들어왔던 사람은 원래 자리로 돌려보낸다.
   * (예비에서 승급했던 사람 → 다시 예비 / 추가 추첨·교체로 들어온 사람 → 제거)
   * 대신 들어온 사람도 이미 취소돼 있으면, 그 연쇄를 먼저 되돌려 예비 인원들이 모두 원래대로 돌아가게 한다.
   */
  const undoItem = (items: ResultItem[], t: ResultItem, unflag: { user: string; kind: "noFollow" | "cherry" | "inactive" }[]): boolean => {
    const link = t.link;
    if (link && link.kind !== "none") {
      const find = () => items.findIndex((r) => r !== t && r.comment.user.toLowerCase() === link.user.toLowerCase());
      let j = find();
      if (j < 0) return false;
      if (items[j].status === "void") {
        if (!undoItem(items, items[j], unflag)) return false;
        j = find();
        if (j < 0) return false;
      }
      if (items[j].status !== "ok") return false;
      if (link.kind === "promote") {
        items[j].role = "backup";
        items[j].prize = "";
        items[j].slot = undefined;
        items[j].note = undefined;
      } else {
        items.splice(j, 1);
      }
    }
    if (link?.flagged) unflag.push({ user: t.comment.user, kind: link.flagKind ?? "noFollow" });
    t.status = "ok";
    t.note = undefined;
    t.link = undefined;
    return true;
  };

  const undoVoid = async (idx: number) => {
    const items = results.map((r) => ({ ...r }));
    const t = items[idx];
    if (!t || t.status !== "void") return;
    const unflag: { user: string; kind: "noFollow" | "cherry" | "inactive" }[] = [];
    if (!undoItem(items, t, unflag)) {
      setMsg("되돌릴 수 없는 상태입니다. 대신 들어온 사람의 기록이 바뀌었습니다.");
      return;
    }
    unflag.forEach(({ user, kind }) => {
      if (stateRef.current.flags[user.toLowerCase()]?.[kind]) toggleFlag(user, kind);
    });
    setMsg("");
    await commit(items, record);
  };


  // ── 내보내기 ─────────────────────────────────────────────────────────────
  const flash = (k: string) => {
    setCopied(k);
    setTimeout(() => setCopied(""), 1500);
  };
  const resultText = () =>
    results
      .filter((r) => r.status === "ok")
      .map((r) => `${r.role === "winner" ? "당첨" : "예비"} @${r.comment.user}`)
      .join("\n");
  const announceText = (deadline: string) => {
    const live = results.filter((r) => r.status === "ok" && r.role === "winner");
    return buildAnnounce((record?.eventName || eventName).trim(), live.map((r) => ({ prize: r.prize || "상품", user: r.comment.user })), deadline);
  };
  const copyAnnounce = async () => {
    try {
      const dl = record ? await fetchClaimDeadline(record.id) : "";
      await navigator.clipboard.writeText(announceText(dl));
      flash("ann");
    } catch {
      flash("fail");
    }
  };
  /** 이벤트를 열 때 게시물 본문에 붙이는 참여 안내 문구 — 지금 설정한 상품·조건으로 만든다 */
  const copyGuide = async () => {
    const tags = keywords.split(/[,\n]/).map((k) => k.trim()).filter(Boolean);
    const day = (v: string) => (v ? fmtMD(Date.parse(v)) : "");
    const text = [
      `🎁 ${eventName.trim() || "댓글 이벤트"}`,
      "",
      "✅ 참여 방법",
      "- 워크업 계정 팔로우",
      `- 이 게시물에 댓글 남기기${minMentions > 0 ? ` (친구 ${minMentions}명 태그)` : ""}`,
      ...(tags.length ? [`- 댓글에 ${tags.join(", ")} 포함`] : []),
      "",
      "🎉 당첨 상품",
      ...prizes.map((p) => `- ${prizeName(p)} ${clamp(Number(p.count) || 0, 0, 100)}명${prizeKeys(p).length ? ` (댓글에 ${prizeKeys(p).join(" 또는 ")} 포함)` : ""}`),
      ...(fromStr || toStr ? ["", `📅 기간: ${day(fromStr)} ~ ${day(toStr)}`] : []),
      "",
      "※ 비공개 계정·스크랩 계정은 당첨에서 제외될 수 있습니다.",
      "📍 가까운 워크업 매장에서 직접 입어보고 만나보세요.",
    ].join("\n");
    try {
      await navigator.clipboard.writeText(text);
      flash("guide");
    } catch {
      flash("fail");
    }
  };
  const stamp = () => kstDate();
  /** 응모자 CSV — 불러온 댓글 전체(필터 적용 전). "추첨 대상" 열로 조건을 통과한 댓글과 제외된 댓글을 구분한다. */
  const exportParticipants = () => {
    const validSet = new Set(an.valid);
    downloadText(
      `giveaway-participants-${stamp()}.csv`,
      toCsv(
        ["아이디", "댓글", "작성시각", "좋아요", "대댓글", "추첨 대상"],
        rows.map((r) => [r.user, r.text, r.ts || "", r.likes ?? "", r.isReply ? "Y" : "", validSet.has(r) ? "대상" : "제외(조건 미충족)"]),
      ),
    );
  };
  const exportWinners = () =>
    downloadText(
      `giveaway-winners-${stamp()}.csv`,
      toCsv(
        ["구분", "상품", "아이디", "상태", "팔로우확인", "댓글", "비고"],
        results.map((r) => {
          const f = flags[r.comment.user.toLowerCase()];
          return [r.label, r.prize, r.comment.user, r.status === "void" ? "취소" : "확정", f?.noFollow ? "비팔로우" : f?.following ? "팔로우 확인" : "미확인", r.comment.text, r.note];
        }),
      ),
    );
  // ── 저장된 이벤트 기록용 내보내기 (추첨 직후 화면이 아니어도 기록에서 바로 쓴다) ──
  const recWinners = (h: DrawRecord) => h.winners.filter((w) => w.status === "확정" && (!w.label.startsWith("예비") || (w.note || "").includes("승급")));
  const recCopy = async (h: DrawRecord, kind: "copy" | "ann") => {
    const live = h.winners.filter((w) => w.status === "확정");
    let text: string;
    if (kind === "copy") {
      text = live.map((w) => `${recWinners(h).includes(w) ? "당첨" : "예비"} @${w.user}`).join("\n");
    } else {
      const dl = await fetchClaimDeadline(h.id);
      text = buildAnnounce((h.eventName || "").trim(), recWinners(h).map((w) => ({ prize: w.prize || "상품", user: w.user })), dl);
    }
    try {
      await navigator.clipboard.writeText(text);
      flash(`${kind}-${h.id}`);
    } catch {
      flash("fail");
    }
  };
  const recCsv = (h: DrawRecord) =>
    downloadText(
      `giveaway-winners-${h.id}.csv`,
      toCsv(["구분", "상품", "아이디", "팔로우확인", "비고"], recWinners(h).map((w) => [w.label, w.prize, w.user, w.followOk ? "완료" : "", w.note])),
    );
  /**
   * 당첨자 프로필 열기 — 브라우저는 버튼 한 번에 새 탭을 여러 개 여는 것을 팝업으로 막는다(첫 탭만 열리거나 전부 막힘).
   * 그래서 목록 창을 띄우고, "다음 프로필 열기"를 누를 때마다 한 탭씩 연다(클릭 한 번에 한 탭은 항상 허용).
   */
  const [profileUsers, setProfileUsers] = useState<string[] | null>(null);
  const [profileOpened, setProfileOpened] = useState<string[]>([]);
  const openProfiles = (list: { user: string }[]) => {
    const users = [...new Set(list.map((x) => x.user))];
    setProfileOpened([]);
    setProfileUsers(users);
  };
  const openProfileNext = () => {
    const next = (profileUsers ?? []).find((u) => !profileOpened.includes(u));
    if (!next) return;
    window.open(igUrl(next), "_blank", "noopener");
    setProfileOpened((o) => [...o, next]);
  };
  const dropParts = [
    an.dropped.excluded && `제외 ${an.dropped.excluded}`,
    an.dropped.filtered && `미충족 ${an.dropped.filtered}`,
    an.dropped.outOfRange && `기간밖 ${an.dropped.outOfRange}`,
    an.dropped.short && `짧음 ${an.dropped.short}`,
    an.dropped.dup && `중복 ${an.dropped.dup}`,
  ].filter(Boolean);

  /** 추첨 결과 제목 앞에 붙일 제품명 (여러 제품이면 · 로 연결) */
  const prizeTitle = [...new Set(results.filter((r) => r.role === "winner" && r.prize).map((r) => r.prize!.trim()))].join(" · ");
  /** 목록에서는 제품명을 빼고 번호만 보인다: "울트라 웜기어 3" → "3" (제품명이 라벨에 없으면 그대로) */
  const shortLabel = (r: ResultItem) => {
    const p = (r.prize || "").trim();
    if (!p || !r.label.startsWith(p)) return r.label;
    return r.label.slice(p.length).trim() || r.label;
  };
  /** 추첨 확정 후에는 참여 분석을 접어 결과가 먼저 보이게 한다 */
  function foldSetupSections() {
    setShowAnalysis(false);
  }

  const card = "bg-white border border-gray-200 rounded-xl p-6";
  const label = "block text-[13px] font-semibold text-gray-600 mb-1";
  const cInput =
    "w-full border border-gray-300 rounded-lg px-3 py-2 text-[14px] focus:outline-none focus:border-blue-600";

  const step = record ? 3 : results.length ? 2 : rows.length ? 1 : 0;
  const drawnPrizes = prizes.filter((p) => results.some((r) => belongsTo(r, p)));
  const remaining = prizes.filter((p) => Number(p.count) > 0 && !drawnPrizes.includes(p));
  const partial = !record && drawnPrizes.length > 0 && remaining.length > 0;
  const openBulk = () =>
    setBulk(prizes.filter((p) => p.name.trim()).map((p) => `${p.name.trim()} ${p.count}${p.keys?.trim() ? ` : ${p.keys.trim()}` : ""}`).join("\n"));
  const applyBulk = () => {
    const list = parsePrizeLines(bulk ?? "");
    if (!list.length) return setBulk(null);
    setPrizes(list.map((x) => ({ id: newId(), ...x })));
    setBulk(null);
  };
  // 결과 목록은 상품 순서로 묶어 보여준다 (원래 순번 i 는 그대로 써야 취소·교체가 맞게 동작한다)
  const prizeRank = (r: ResultItem) => {
    const k = prizes.findIndex((p) => belongsTo(r, p));
    return k < 0 ? prizes.length : k;
  };
  const rowsByPrize = results.map((r, i) => ({ r, i })).sort((x, y) => prizeRank(x.r) - prizeRank(y.r));
  const grouped = new Set(results.map((r) => r.prize)).size > 1;

  const tabs = [
    ["draw", "추첨하기"],
    ["ship", "배송 정보 수집"],
    ["flags", "참여자 표시 관리"],
    ["hist", `이벤트 기록 (${pastHistory.length})`],
  ] as const;

  const winnersCount = results.filter((r) => r.status === "ok" && r.role === "winner").length;
  const panel = "bg-white border border-slate-200 rounded-xl p-4 shadow-sm";
  const heading = "text-sm font-bold text-slate-900";
  const outline = "px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap";
  const primary = "font-bold text-white bg-blue-600 rounded-lg hover:bg-blue-700 shadow-sm disabled:opacity-50 whitespace-nowrap";
  const field = "w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-blue-600";
  const small = "border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs focus:outline-none focus:border-blue-600";
  const rowBtn = "px-1.5 py-0.5 text-[11px] border rounded whitespace-nowrap";
  const th = "py-2.5 px-3 !text-left";
  const td = "py-2.5 px-3 align-middle";

  return (
    <div className="space-y-3">
      {/* 제목 옆에 화면 탭 — 탭 상태가 이 컴포넌트에 있어 제목 줄도 여기서 그린다 */}
      <div className={`flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-[var(--admin-line)] px-3 sm:px-5 lg:px-6 py-2 ${ADMIN_SECTION_NAV_IN_CONTENT}`}>
        <h1 className="whitespace-nowrap text-xl font-bold text-slate-900">댓글 추첨기</h1>
        <nav className="flex flex-wrap items-center gap-1.5" aria-label="댓글추첨기 화면">
          {tabs.map(([key, name]) => (
            <button key={key} type="button" aria-current={view === key ? "page" : undefined} onClick={() => setView(key)} className={`px-3 py-1.5 rounded-lg border text-xs ${view === key ? "font-bold bg-blue-600 border-blue-600 text-white shadow-sm" : "font-medium text-slate-600 bg-white border-slate-200 hover:bg-slate-50"}`}>
              {name}
            </button>
          ))}
        </nav>
        {serverReady !== null && (
          <div className="ml-auto flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
            <span className={`w-2 h-2 rounded-full inline-block ${useServer && !tokenNote?.warn ? "bg-green-500" : "bg-amber-500"}`} />
            <span className={tokenNote?.warn ? "text-red-600 font-semibold" : ""}>
              {useServer ? `서버 토큰 사용${tokenNote ? ` · ${tokenNote.text}` : ""}` : serverReady ? "토큰 직접 입력 중" : "서버 토큰 없음"}
            </span>
            {serverReady && (
              <button className="underline text-slate-400 hover:text-slate-700" onClick={() => setManualToken((v) => !v)}>
                {useServer ? "직접 입력" : "서버 토큰 사용"}
              </button>
            )}
          </div>
        )}
      </div>

      {stateMsg && <p className="text-xs text-red-600" role="alert">{stateMsg}</p>}

      {view === "draw" && (
        <>
          <ol className="bg-white border border-slate-200 rounded-lg px-4 py-2.5 flex flex-wrap items-center gap-2 sm:gap-4 text-xs shadow-sm">
            {["댓글 불러오기", "조건 설정", "추첨", "확정·배송"].map((name, i) => (
              <Fragment key={name}>
                {i > 0 && <li aria-hidden="true" className="text-slate-300">→</li>}
                <li aria-current={i === step ? "step" : undefined} className={`flex items-center gap-1.5 ${i === step ? "px-2.5 py-1 rounded-full bg-blue-50 text-blue-600 font-bold" : i < step ? "text-blue-600 font-semibold" : "text-slate-400 font-medium"}`}>
                  {i < step && (
                    <svg className="w-4 h-4" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                      <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.7-9.3a1 1 0 00-1.4-1.4L9 10.6 7.7 9.3a1 1 0 00-1.4 1.4l2 2a1 1 0 001.4 0l4-4z" clipRule="evenodd" />
                    </svg>
                  )}
                  {"①②③④"[i]} {name}
                </li>
              </Fragment>
            ))}
          </ol>

          <div className="flex flex-col lg:flex-row items-start gap-5 pt-1">
            <div className="w-full lg:w-[68%] min-w-0 flex flex-col gap-5">
              {/* 댓글 불러오기 */}
              <section className={panel}>
                <h2 className={`${heading} mb-3`}>댓글 불러오기</h2>
                <div className="flex flex-wrap items-center gap-2">
                  <input className={`${field} !w-auto flex-1 min-w-[220px]`} value={url} onChange={(e) => setUrl(e.target.value)} placeholder="게시물·릴스 주소" aria-label="게시물 · 릴스 주소" />
                  <button className={`${outline} !py-2 !px-3`} onClick={loadMedia} disabled={mediaLoading}>
                    {mediaLoading ? "불러오는 중…" : "내 게시물에서 선택"}
                  </button>
                  <button className={`${primary} px-4 py-2 text-xs`} onClick={load} disabled={fetching}>
                    {fetching ? "불러오는 중…" : "댓글 불러오기"}
                  </button>
                  {rows.length > 0 && (
                    <button type="button" className={`${outline} !py-2 !px-3`} onClick={unloadPost} disabled={fetching || drawing}>
                      불러오기 해제
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 mt-2.5">
                  <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer">
                    <input type="checkbox" checked={includeReplies} onChange={(e) => setIncludeReplies(e.target.checked)} />
                    <span>대댓글 포함</span>
                  </label>
                  <button className="text-xs font-medium text-blue-600 hover:underline" onClick={() => setShowPaste((v) => !v)}>
                    {showPaste ? "직접 붙여넣기 닫기" : "직접 붙여넣기"}
                  </button>
                </div>
                {fetchMsg && <p className={`mt-2 text-xs ${fetchMsg.startsWith("불러오기 실패") ? "text-red-600" : "text-slate-500"}`} role="status">{fetchMsg}</p>}
                {mediaMsg && <p className="mt-2 text-xs text-red-600">{mediaMsg}</p>}
                {mediaList && mediaList.length > 0 && (
                  <>
                    <div className="mt-3 text-right">
                      <button className="text-xs text-slate-400 underline" onClick={() => setMediaList(null)}>게시물 목록 닫기</button>
                    </div>
                    <div className="mt-1 grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3 max-h-[440px] overflow-y-auto pr-1">
                      {mediaList.map((m) => (
                        <button key={m.id} onClick={() => pickMedia(m)} className={`text-left border rounded-lg overflow-hidden hover:border-blue-600 ${url.trim() === m.permalink ? "border-blue-600 ring-1 ring-blue-600" : "border-slate-200"}`}>
                          {m.thumb ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={m.thumb} alt="" loading="lazy" className="w-full aspect-square object-cover bg-slate-100" />
                          ) : (
                            <div className="w-full aspect-square bg-slate-100" />
                          )}
                          <div className="p-2">
                            <p className="text-[11px] text-slate-400">{m.timestamp ? kstDate(m.timestamp) : ""} · 댓글 {m.comments ?? "-"}</p>
                            <p className="text-xs text-slate-700 line-clamp-2 break-words">{m.caption || "(캡션 없음)"}</p>
                          </div>
                        </button>
                      ))}
                    </div>
                  </>
                )}
                {!useServer && serverReady !== null && (
                  <div className="mt-3 grid md:grid-cols-2 gap-2">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">인스타그램 계정 ID (Facebook 로그인 방식 토큰이면 입력)</label>
                      <input className={field} name="gw-ig-id" autoComplete="off" value={igId} onChange={(e) => setIgId(e.target.value.replace(/\D/g, ""))} placeholder="17841473476577810" inputMode="numeric" />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">액세스 토큰 (이 페이지 메모리에만 있고 저장·전송되지 않습니다)</label>
                      {/* type=password는 브라우저가 저장된 비밀번호를 자동 입력하므로, 텍스트 입력 + 마스킹으로 처리 */}
                      <input className={field} type="text" name="gw-access-token" autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} data-lpignore="true" data-1p-ignore="true" style={{ WebkitTextSecurity: "disc" } as React.CSSProperties} value={token} onChange={(e) => setToken(e.target.value)} placeholder="토큰을 붙여넣으세요" />
                      {token && <p className="mt-1 text-[11px] text-slate-400">입력된 길이: {token.trim().length}자 (정상 토큰은 보통 100자 이상)</p>}
                    </div>
                  </div>
                )}
                {/* DM 자동 발송 가능 기간 안내 */}
                <div className={`mt-3 border rounded-lg px-3 py-2 flex flex-wrap items-center justify-between gap-2 ${dmPlan.hasComments && dmPlan.expired > 0 ? "bg-amber-50 border-amber-200" : "bg-blue-50/70 border-blue-100"}`}>
                  <div className="flex items-center gap-2 text-xs text-slate-700 min-w-0 flex-1">
                    <svg className="w-4 h-4 shrink-0 text-blue-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} aria-hidden="true">
                      <circle cx="12" cy="12" r="9" />
                      <path strokeLinecap="round" d="M12 11v5m0-8h.01" />
                    </svg>
                    {dmPlan.hasComments ? (
                      <span>
                        DM 기한 <strong className="text-slate-900">{fmtMD(dmPlan.limit)} {dmPlan.daysLeft >= 0 ? `(D-${dmPlan.daysLeft})` : "지남"}</strong>
                        {dmPlan.expired > 0 && ` · 직접 발송 ${fmt(dmPlan.expired)}개`}
                      </span>
                    ) : (
                      <span>
                        권장 마감 <strong className="text-slate-900">{fmtMD(dmPlan.recommendedEnd)}</strong> · DM 기한 {fmtMD(dmPlan.limit)}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    className="px-2.5 py-1 text-[11px] font-semibold text-blue-600 bg-white border border-blue-200 rounded hover:bg-blue-50 whitespace-nowrap"
                    onClick={() => {
                      setFromStr(toLocalInputMs(dmPlan.base));
                      setToStr(toLocalInputMs(dmPlan.recommendedEnd));
                    }}
                    title="댓글 시작·마감 시각에 추천 기간(시작 ~ 시작+5일 23:59)을 넣습니다."
                  >
                    추천 기간 적용
                  </button>
                </div>
                {showPaste && (
                  <div className="mt-3">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">줄마다 “아이디 댓글내용” 형식 (인스타 웹에서 복사한 댓글도 가능)</label>
                    <textarea
                      className={`${field} h-40 font-mono text-xs`}
                      value={source === "paste" ? pasteText : rows.map((r) => `${r.user} ${r.text}`).join("\n")}
                      onChange={(e) => {
                        setSource("paste");
                        setPasteText(e.target.value);
                      }}
                    />
                    <div className="flex gap-3 mt-1">
                      <button className="text-xs text-slate-500 underline" onClick={() => { setSource("paste"); setPasteText(SAMPLE); }}>예시 넣기</button>
                      <button className="text-xs text-slate-500 underline" onClick={() => { setSource("paste"); setPasteText(""); setApiRows([]); setResults([]); setRecord(null); clearDraft(); }}>비우기</button>
                    </div>
                  </div>
                )}
              </section>

              {/* 참여 분석 */}
              <section className={panel}>
                <div className={`flex items-center justify-between gap-3 flex-wrap ${showAnalysis ? "mb-3" : ""}`}>
                  <h2 className={heading}>참여 분석</h2>
                  <div className="flex items-center gap-3 flex-wrap">
                    {rows.length > 0 && !record && draftAt && (
                      <span className="text-[11px] text-slate-400" title="추첨을 확정하면 정리됩니다">
                        임시 저장 {draftAt}{" "}
                        <button className="underline hover:text-red-600" onClick={() => { if (confirm("저장된 댓글·분석을 지울까요?")) { setApiRows([]); setPasteText(""); setSource("paste"); setResults([]); clearDraft(); } }}>지우기</button>
                      </span>
                    )}
                    <button className="flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-800" onClick={() => setShowAnalysis((v) => !v)} aria-expanded={showAnalysis}>
                      {showAnalysis ? "접기" : "펼치기"}
                      <svg className={`w-4 h-4 ${showAnalysis ? "" : "rotate-180"}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M6 15l6-6 6 6" />
                      </svg>
                    </button>
                  </div>
                </div>
                {!showAnalysis ? null : rows.length === 0 ? (
                  <p className="text-xs text-slate-400">아직 불러온 댓글이 없습니다.</p>
                ) : (
                  <>
                    <AnalysisCharts ins={ins} />
                    <div className="pt-2 border-t border-slate-100">
                      <div className="flex items-center gap-3 flex-wrap">
                        <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                          <input type="checkbox" checked={choiceOn} onChange={(e) => toggleChoice(e.target.checked)} />
                          <span>선택 분석 (댓글로 제품 고르는 이벤트)</span>
                        </label>
                        {choiceOn && (
                          <button type="button" className="ml-auto px-2.5 py-1 text-[11px] font-semibold text-blue-600 bg-blue-50 border border-blue-200 rounded-lg" onClick={() => updateChoiceItems([...choiceItems, { id: newId(), name: "", keys: "" }])}>
                            + 제품 추가
                          </button>
                        )}
                      </div>
                      {choiceOn && (
                        <div className="mt-2 flex flex-col gap-3">
                          <div className="space-y-2">
                            {choiceItems.map((it) => (
                              <div key={it.id} className="flex items-center gap-1.5">
                                <input className={`${small} w-32 shrink-0`} value={it.name} onChange={(e) => updateChoiceItems(choiceItems.map((x) => (x.id === it.id ? { ...x, name: e.target.value } : x)))} placeholder="제품명" aria-label="제품명" />
                                <input className={`${small} flex-1 min-w-0`} value={it.keys} onChange={(e) => updateChoiceItems(choiceItems.map((x) => (x.id === it.id ? { ...x, keys: e.target.value } : x)))} placeholder="찾을 키워드 (쉼표 구분, 비우면 제품명)" aria-label="찾을 키워드" />
                                <button className="px-2 py-1.5 text-xs text-slate-500 border border-slate-200 rounded-lg hover:text-red-600 disabled:opacity-30" onClick={() => updateChoiceItems(choiceItems.filter((x) => x.id !== it.id))} disabled={choiceItems.length <= 1}>삭제</button>
                              </div>
                            ))}
                          </div>
                          {choiceRes ? <ChoiceSummary res={choiceRes} name={eventName || "event"} /> : <p className="text-xs text-slate-400">제품과 키워드를 입력하면 결과가 여기에 표시됩니다.</p>}
                          <p className="text-[11px] text-slate-400">중복 선택은 1명 · 숫자 1은 01·1번 포함, 10·12 제외 · 제외 아이디 미집계</p>
                        </div>
                      )}
                    </div>
                  </>
                )}
              </section>

              {/* 추첨 결과 */}
              <section className={`${panel} relative overflow-hidden`}>
                <canvas ref={confettiRef} className="absolute inset-0 w-full h-full pointer-events-none" />
                <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                  <div className="flex items-center gap-2 min-w-0">
                    <h2 className={heading}>추첨 결과</h2>
                    <span className="text-xs font-semibold text-blue-600 bg-blue-50 px-2 py-0.5 rounded-full" title={prizeTitle}>
                      당첨 {winnersCount}명 · {record ? "확정됨" : "확정 전"}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-lg px-2 py-1" title="이미 뽑힌 사람을 제외하고 무작위로 더 뽑습니다. 확정 후에도 가능합니다.">
                      <span className="text-[11px] font-medium text-slate-600">추가 당첨자 뽑기</span>
                      <select className="text-xs border border-slate-200 rounded py-0.5 px-1 bg-white max-w-[140px]" value={addPrize} onChange={(e) => setAddPrize(e.target.value)} aria-label="추가 당첨 상품">
                        {(record?.prizes ?? prizes.map((p) => ({ name: p.name.trim() || "상품" }))).map((p, i) => (
                          <option key={i} value={p.name}>{p.name}</option>
                        ))}
                      </select>
                      <input type="number" min={1} max={100} className="w-12 text-xs border border-slate-200 rounded py-0.5 px-1.5 bg-white text-center" value={addCount} onChange={(e) => setAddCount(Number(e.target.value))} aria-label="추가 인원" />
                      <button className="px-2 py-0.5 text-[11px] font-bold text-blue-600 bg-blue-50 rounded hover:bg-blue-100 disabled:opacity-40" onClick={addWinners} disabled={drawing || !results.length}>뽑기</button>
                    </div>
                    <button className="px-2.5 py-1.5 text-xs font-semibold text-red-600 bg-white border border-red-200 rounded-lg hover:bg-red-50 disabled:opacity-40" onClick={discardDraw} disabled={drawing || !!record || !results.length} title={record ? "확정한 결과는 이벤트 기록에서 삭제합니다" : "당첨자 명단을 비웁니다. 불러온 댓글과 조건은 남습니다."}>
                      전체 비우기
                    </button>
                  </div>
                </div>

                {drawing && (
                  <div className="mb-3 bg-blue-50 border border-blue-100 rounded-lg px-4 py-3 text-center" role="status">
                    <span className="text-xs text-slate-500 mr-3">{stageLabel}</span>
                    <span className="text-xl font-black text-blue-700 break-all">{stageName}</span>
                  </div>
                )}
                {msg && <p className="mb-2 text-xs text-amber-700">{msg}</p>}
                <datalist id="gw-users">
                  {[...new Set(an.valid.map((c) => c.user))].slice(0, 1000).map((u) => (
                    <option key={u} value={u} />
                  ))}
                </datalist>

                <div className="overflow-x-auto border border-slate-200 rounded-lg">
                  <table className="w-full min-w-[600px] table-fixed border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-600">
                        <th className={`${th} w-20`}>구분</th>
                        <th className={`${th} w-36`}>아이디</th>
                        <th className={th}>댓글 내용</th>
                        <th className={`${th} w-28`}>팔로우 확인</th>
                        <th className="py-2.5 px-3 !text-right w-48">처리</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {results.length === 0 && (
                        <tr>
                          <td colSpan={5} className="py-8 px-3 text-center text-slate-400">&quot;추첨하기&quot;를 누르면 당첨자가 여기에 표시됩니다.</td>
                        </tr>
                      )}
                      {rowsByPrize.map(({ r, i }, at) => {
                        const head = grouped && r.prize !== rowsByPrize[at - 1]?.r.prize;
                        const f = flags[r.comment.user.toLowerCase()];
                        const live = r.status === "ok";
                        const flagBtn = (kind: "cherry" | "inactive" | "noFollow", text: string, onColor: string) => (
                          <button
                            className={`${rowBtn} ${f?.[kind] ? onColor : "text-slate-600 border-slate-200 hover:bg-slate-100"}`}
                            onClick={() => (f?.[kind] ? toggleFlag(r.comment.user, kind) : voidWinner(i, kind === "noFollow" ? "nofollow" : kind))}
                            title={f?.[kind] ? `${text} 해제` : `${text}(으)로 표시하고 당첨을 자동 취소합니다`}
                          >
                            {text}
                          </button>
                        );
                        return (
                          <Fragment key={r.comment.user + i}>
                            {head && (
                              <tr className="bg-blue-50/60">
                                <td data-align-start colSpan={5} className="py-1.5 px-3 text-xs font-bold text-slate-800">
                                  {r.prize} <span className="font-medium text-slate-500">{results.filter((x) => x.prize === r.prize && x.status === "ok" && x.role === "winner").length}명</span>
                                </td>
                              </tr>
                            )}
                            <tr className={live ? "" : "opacity-50"}>
                              <td data-align-start className={td}>
                                <span className={`inline-flex px-2 py-0.5 rounded text-[11px] font-bold ${!live ? "bg-slate-100 text-slate-500" : r.role === "winner" ? "bg-blue-50 text-blue-600" : "bg-amber-50 text-amber-700"}`}>
                                  {!live ? "취소" : r.role === "winner" ? "당첨" : "예비"}
                                </span>
                                <span className="block mt-0.5 text-[10px] text-slate-400 break-words">{shortLabel(r)}</span>
                              </td>
                              <td data-align-start className={`${td} font-semibold text-slate-900 break-all`}>
                                <a className={`hover:underline ${!live ? "line-through" : ""}`} href={igUrl(r.comment.user)} target="_blank" rel="noopener noreferrer">@{r.comment.user}</a>
                                <span className="flex flex-wrap gap-1 mt-0.5 font-normal">
                                  {winBadge(r.comment.user)}
                                  {f?.cherry && <span className="px-1 rounded bg-purple-100 text-purple-700 text-[10px]">체리피커</span>}
                                  {f?.noFollow && <span className="px-1 rounded bg-red-100 text-red-700 text-[10px]">비팔로우 이력</span>}
                                  {f?.bad && <span className="px-1 rounded bg-slate-800 text-white text-[10px]" title={f.reason || "악성 계정"}>악성</span>}
                                  {f?.inactive && <span className="px-1 rounded bg-amber-100 text-amber-800 text-[10px]">비활성</span>}
                                </span>
                              </td>
                              <td data-align-start className={`${td} text-slate-600 break-words`}>
                                {r.comment.text?.trim() ? highlightKeywords(r.comment.text, opts.keywords, opts.banWords) : "-"}
                                {r.note && <span className="block text-[11px] text-emerald-700">{r.note}</span>}
                              </td>
                              <td data-align-start className={td}>{followControl(r.comment.user, live ? () => { void voidWinner(i, "nofollow"); } : undefined, true)}</td>
                              <td className={`${td} !text-right`}>
                                {!live && !drawing && !record && (
                                  <button className={`${rowBtn} text-slate-700 border-slate-200`} onClick={() => undoVoid(i)}>되돌리기</button>
                                )}
                                {live && !drawing && (
                                  <div className="flex flex-col items-end gap-1">
                                    <div className="inline-flex items-center gap-1">
                                      {flagBtn("cherry", "체리", "bg-purple-100 border-purple-300 text-purple-700")}
                                      {flagBtn("inactive", "비활성", "bg-amber-100 border-amber-300 text-amber-800")}
                                      {flagBtn("noFollow", "비팔로우", "bg-red-100 border-red-300 text-red-700")}
                                    </div>
                                    <div className="inline-flex gap-2">
                                      <button className="text-[11px] text-slate-500 hover:underline" onClick={() => { setReplaceIdx(replaceIdx === i ? null : i); setReplaceInput(""); }}>교체</button>
                                      <button className="text-[11px] text-slate-400 hover:text-red-600" onClick={() => voidWinner(i, "cancel")}>취소</button>
                                    </div>
                                  </div>
                                )}
                              </td>
                            </tr>
                            {replaceIdx === i && live && (
                              <tr className="bg-slate-50">
                                <td data-align-start colSpan={5} className={td}>
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span className="text-slate-600 whitespace-nowrap">@{r.comment.user} →</span>
                                    <input className={`${small} w-56`} list="gw-users" value={replaceInput} onChange={(e) => setReplaceInput(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && replaceInput.trim()) void replaceWinner(i, replaceInput); }} placeholder="교체할 아이디 (명단 선택·직접 입력)" autoFocus />
                                    <button className={`${primary} px-3 py-1.5 text-xs`} disabled={!replaceInput.trim()} onClick={() => replaceWinner(i, replaceInput)}>교체</button>
                                    <button className={outline} onClick={() => replaceWinner(i, null)}>랜덤으로</button>
                                    <button className="text-slate-400 hover:underline" onClick={() => { setReplaceIdx(null); setReplaceInput(""); }}>닫기</button>
                                  </div>
                                </td>
                              </tr>
                            )}
                          </Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {record && !drawing && (
                  <p className="mt-2 text-[11px] text-emerald-700 break-all">✓ 확정됨 · {shortAt(record.at)} · 참여자 {fmt(record.participants)}명 · 명단 지문 {record.fingerprint.slice(0, 12)}…</p>
                )}
                {!record && results.length > 0 && !drawing && (
                  <p className="mt-2 text-[11px] text-slate-500">확정하면 이력과 당첨 횟수에 반영되고, 취소·교체 내역은 삭제됩니다.</p>
                )}
                <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
                  {results.length > 0 && !drawing && (
                    <div className="mr-auto flex flex-wrap gap-1.5">
                      <button className={outline} onClick={copyAnnounce} title="상품별 당첨 아이디를 묶은 인스타 공지 문구를 복사합니다">{copied === "ann" ? "복사됨" : "공지용 복사"}</button>
                      <button className={outline} onClick={() => openProfiles(results.filter((r) => r.status === "ok" && r.role === "winner").map((r) => ({ user: r.comment.user })))}>프로필 모두 열기</button>
                      <button className={outline} onClick={exportWinners}>당첨자 CSV</button>
                      <button className={outline} onClick={exportParticipants} title="불러온 댓글 전체를 담습니다">응모자 CSV</button>
                      {record && <button className={outline} onClick={() => makeVideo(record)}>발표 영상 만들기</button>}
                    </div>
                  )}
                  {record ? (
                    <button className={`${primary} px-4 py-2 text-xs`} onClick={() => setView("ship")}>배송 정보 수집으로</button>
                  ) : (
                    <button className={`${primary} px-4 py-2 text-xs`} onClick={confirmDraw} disabled={confirming || drawing || !results.length}>
                      {confirming ? "저장 중…" : "당첨자 확정"}
                    </button>
                  )}
                </div>
              </section>
            </div>

            {/* 추첨 설정 — 넓은 화면에서는 오른쪽에 고정 */}
            <aside className="w-full lg:w-[32%] min-w-0 lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:overflow-y-auto">
              <div className={`${panel} flex flex-col gap-4`}>
                <h2 className={heading}>추첨 설정</h2>
                {presets.length > 0 && (
                  <div>
                    <p className="text-xs font-semibold text-slate-700 mb-1.5">저장한 설정</p>
                    <ul className="border border-slate-200 rounded-lg divide-y divide-slate-100 max-h-40 overflow-y-auto">
                      {presets.map((p) => (
                        <li key={p.eventName} className="flex items-center gap-2 px-2.5 py-1.5">
                          <span className="flex-1 min-w-0 truncate text-xs text-slate-700" title={p.url || "게시물 주소 없음"}>{p.eventName}</span>
                          <span className="text-[11px] text-slate-400 whitespace-nowrap">{kstDate(p.savedAt)}</span>
                          <button type="button" className="px-2 py-1 text-[11px] font-semibold text-blue-600 border border-blue-200 rounded hover:bg-blue-50 disabled:opacity-40 whitespace-nowrap" onClick={() => loadPreset(p)} disabled={drawing || fetching}>
                            불러오기
                          </button>
                          <button type="button" className="px-1.5 py-1 text-[11px] text-slate-400 hover:text-red-600 whitespace-nowrap" onClick={() => deletePreset(p.eventName)}>
                            삭제
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5" htmlFor="gw-event-name">이벤트 이름</label>
                  <input id="gw-event-name" className={field} value={eventName} onChange={(e) => setEventName(e.target.value)} placeholder="예: 11월 신상 오픈 댓글 이벤트" />
                </div>
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <p className="text-xs font-semibold text-slate-700">상품 · 당첨 인원</p>
                    <button
                      className="text-xs font-medium text-blue-600 hover:underline disabled:opacity-40 disabled:no-underline"
                      onClick={() => (bulk === null ? openBulk() : setBulk(null))}
                      disabled={!record && results.length > 0}
                      title={!record && results.length > 0 ? "추첨한 당첨자를 비운 뒤 사용할 수 있습니다" : undefined}
                    >
                      {bulk === null ? "여러 줄 입력" : "입력 닫기"}
                    </button>
                  </div>
                  {bulk !== null ? (
                    <div>
                      <textarea className={`${small} w-full h-32`} value={bulk} onChange={(e) => setBulk(e.target.value)} placeholder={"울트라 웜기어 30\n볼컴 패딩 10 : 패딩, 클로그\n볼컴 스웻셔츠 10 : 스웻"} aria-label="상품 여러 줄 입력" autoFocus />
                      <p className="mt-1 text-[11px] text-slate-400">한 줄에 &quot;상품명 인원 : 대상 키워드&quot;. 키워드를 생략하면 전체가 대상입니다.</p>
                      <button className={`${primary} mt-2 w-full py-1.5 text-xs`} onClick={applyBulk}>적용</button>
                    </div>
                  ) : (
                    <>
                      <div className="space-y-2">
                        {prizes.map((pz) => {
                          const drawn = drawnPrizes.includes(pz);
                          const locked = drawing || (!record && drawn);
                          const count = clamp(Number(pz.count) || 0, 0, 100);
                          const candidates = rows.length ? new Set(poolFor(pz).map((c) => c.user.toLowerCase())).size : null;
                          const set = (patch: Partial<Prize>) => setPrizes((l) => l.map((x) => (x.id === pz.id ? { ...x, ...patch } : x)));
                          return (
                            <div key={pz.id} className={`border rounded-lg p-2 space-y-1.5 ${drawn ? "border-blue-200 bg-blue-50/40" : "border-slate-200"}`}>
                              <div className="flex items-center gap-1.5">
                                <input className={`${small} flex-1 min-w-0 bg-white disabled:text-slate-500`} value={pz.name} onChange={(e) => set({ name: e.target.value })} disabled={locked} placeholder="상품명" aria-label="상품명" />
                                <input className={`${small} w-14 !px-2 text-center bg-white disabled:text-slate-500`} type="number" min={0} max={100} value={pz.count} onChange={(e) => set({ count: Number(e.target.value) })} disabled={locked} aria-label={`${prizeName(pz)} 당첨 인원`} />
                                <button
                                  className="px-2 py-1.5 text-xs text-slate-500 border border-slate-200 bg-white rounded-lg hover:text-red-600 hover:bg-red-50 disabled:opacity-30 whitespace-nowrap"
                                  onClick={() => { if (!record && drawn && !clearPrize(pz)) return; setPrizes((l) => l.filter((x) => x.id !== pz.id)); }}
                                  disabled={drawing || prizes.length <= 1}
                                >
                                  삭제
                                </button>
                              </div>
                              <input className={`${small} w-full bg-white disabled:text-slate-500`} value={pz.keys ?? ""} onChange={(e) => set({ keys: e.target.value })} disabled={locked} placeholder="대상 키워드 (비우면 전체)" aria-label={`${prizeName(pz)} 대상 키워드`} />
                              <div className="flex items-center justify-between gap-2 text-[11px]">
                                <span className={candidates !== null && candidates < count ? "font-semibold text-red-600" : "text-slate-500"}>
                                  {candidates === null ? "" : `후보 ${fmt(candidates)}명`}
                                </span>
                                {!record && (
                                  <span className="flex gap-1">
                                    {drawn && <button className="px-2 py-1 text-slate-500 hover:text-red-600 disabled:opacity-40" onClick={() => clearPrize(pz)} disabled={drawing}>결과 지우기</button>}
                                    <button className="px-2 py-1 font-semibold text-blue-600 bg-white border border-blue-200 rounded hover:bg-blue-50 disabled:opacity-40" onClick={() => draw([pz])} disabled={drawing || !count || !candidates}>
                                      {drawn ? "다시 뽑기" : "이 상품 추첨"}
                                    </button>
                                  </span>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                      <button className="mt-2 w-full py-1.5 text-xs font-semibold text-blue-600 bg-blue-50/70 border border-blue-200 rounded-lg hover:bg-blue-50" onClick={() => setPrizes((l) => [...l, { id: newId(), name: "", count: 1 }])}>
                        + 상품 추가
                      </button>
                    </>
                  )}
                </div>
                <div className="space-y-2.5 pt-2 border-t border-slate-100">
                  <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer" title="끄면 유효 댓글 1개가 응모권 1장">
                    <input type="checkbox" checked={dedupe} onChange={(e) => setDedupe(e.target.checked)} />
                    <span>1인 1회</span>
                  </label>
                  <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer" title="저장된 이벤트 기록의 당첨자를 이번 추첨에서 뺍니다">
                    <input type="checkbox" checked={excludePast} onChange={(e) => setExcludePast(e.target.checked)} />
                    <span>이전 당첨자 제외 ({fmt(winCounts.size)}명)</span>
                  </label>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-slate-700">댓글 조건 (멘션·글자 수·키워드·제외 단어)</span>
                    <button type="button" role="switch" aria-checked={commentCondOn} aria-label="댓글 조건" onClick={() => toggleCommentCond(!commentCondOn)} className={`relative shrink-0 w-9 h-5 rounded-full transition-colors ${commentCondOn ? "bg-blue-600" : "bg-slate-200"}`}>
                      <span className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${commentCondOn ? "translate-x-4" : ""}`} />
                    </button>
                  </div>
                  {commentCondOn && (
                    <div className="grid grid-cols-2 gap-2">
                      <label className="text-[11px] text-slate-600">최소 멘션
                        <input className={`${small} w-full mt-1`} type="number" min={0} max={20} value={minMentions} onChange={(e) => setMinMentions(Number(e.target.value))} />
                      </label>
                      <label className="text-[11px] text-slate-600">최소 글자
                        <input className={`${small} w-full mt-1`} type="number" min={0} max={500} value={minLength} onChange={(e) => setMinLength(Number(e.target.value))} />
                      </label>
                      <label className="col-span-2 text-[11px] text-slate-600">필수 키워드 · 해시태그
                        <input className={`${small} w-full mt-1`} value={keywords} onChange={(e) => setKeywords(e.target.value)} placeholder="#워크업이벤트, 참여 (쉼표 구분)" />
                      </label>
                      <label className="col-span-2 text-[11px] text-slate-600">제외 단어
                        <input className={`${small} w-full mt-1`} value={banWords} onChange={(e) => setBanWords(e.target.value)} placeholder="바위, 보 (쉼표 구분)" />
                      </label>
                    </div>
                  )}
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-2.5">
                  <div className="text-xs font-bold text-slate-800" title={dropParts.join(" · ")}>
                    {rows.length ? `댓글 ${fmt(an.total)} → 유효 ${fmt(an.valid.length)} · 참여자 ${fmt(an.users.size)}` : "불러온 댓글이 없습니다."}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {([["cherry", "체리"], ["noFollow", "비팔로우"], ["bad", "악성"], ["inactive", "비활성"]] as const).map(([k, name]) => (
                      <span key={k} className="px-2 py-0.5 rounded bg-white border border-slate-200 text-[11px] text-slate-600">{name} {flagCount(k)}</span>
                    ))}
                  </div>
                  <button className="text-xs font-semibold text-blue-600 hover:underline" onClick={() => setShowCond(true)}>제외 아이디·기간 설정</button>
                </div>
                <div>
                  <button className={`${primary} w-full py-2.5 text-sm`} onClick={() => draw(partial ? remaining : prizes)} disabled={drawing || !an.users.size || bulk !== null}>
                    {drawing ? "추첨 중…" : partial ? `남은 상품 ${remaining.length}개 추첨` : results.length ? "전체 다시 추첨" : "추첨하기"}
                  </button>
                  <button type="button" className={`${outline} mt-2 w-full !py-2`} onClick={savePreset}>
                    추첨 설정 저장
                  </button>
                  {presetMsg && <p className={`mt-1.5 text-center text-[11px] ${presetMsg === "저장했습니다." ? "text-slate-500" : "text-red-600"}`} role="status">{presetMsg}</p>}
                  <button className="mt-2 w-full text-xs font-medium text-slate-500 hover:text-blue-600 hover:underline" onClick={copyGuide} title="지금 설정한 상품·조건으로 게시물에 붙일 참여 안내 문구를 복사합니다">
                    {copied === "guide" ? "복사됨" : "참여 안내 문구 복사"}
                  </button>
                </div>
              </div>
            </aside>
          </div>
        {/* 조건 상세 설정 팝업 */}
        {showCond && (
          <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 p-4 overflow-y-auto" onClick={() => setShowCond(false)} role="dialog" aria-modal="true" aria-label="추첨 조건 상세 설정">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl my-10 p-6" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-bold text-gray-800">제외 아이디 · 댓글 기간 설정</h3>
                <button className="px-3 py-1.5 rounded-lg border border-gray-300 text-[14px] font-semibold text-gray-700 hover:bg-gray-50" onClick={() => setShowCond(false)}>
                  닫기 ✕
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="md:col-span-2">
                  <label className={label}>제외 아이디</label>
                  <input className={cInput} value={exclude} onChange={(e) => setExclude(e.target.value)} placeholder="공백·쉼표로 구분" />
                </div>
                <div>
                  <label className={label}>댓글 시작 시각</label>
                  <input className={cInput} type="datetime-local" value={fromStr} onChange={(e) => setFromStr(e.target.value)} />
                </div>
                <div>
                  <label className={label}>댓글 마감 시각</label>
                  <input className={cInput} type="datetime-local" value={toStr} onChange={(e) => setToStr(e.target.value)} />
                </div>
              </div>
              {/* 표시된 참여자 (비팔로우·체리·악성) — 칩의 글자를 눌러 해제 */}
              <div className="mt-5 border-t border-gray-100 pt-4">
                <p className="text-[14px] font-bold text-gray-800 mb-2">
                  표시된 참여자 <span className="font-normal text-[13px] text-gray-500">비팔로우 {flagCount("noFollow")} · 체리 {flagCount("cherry")} · 악성 {flagCount("bad")} · 비활성 {flagCount("inactive")}</span>
                </p>
                {Object.keys(flags).length === 0 ? (
                  <p className="text-[13px] text-gray-400">표시된 참여자가 없습니다. &quot;참여자 표시 관리&quot; 탭에서 추가할 수 있습니다.</p>
                ) : (
                  <div className="flex flex-wrap gap-1.5 items-center">
                    {Object.values(flags)
                      .sort((x, y) => x.user.localeCompare(y.user))
                      .map((f) => (
                        <span key={f.user} className="inline-flex items-center gap-1 pl-2 pr-1 py-0.5 rounded-full bg-gray-100 text-[12px]" title={[f.events.length ? `비팔로우: ${f.events.join(", ")}` : "", f.bad && f.reason ? `악성 사유: ${f.reason}` : ""].filter(Boolean).join(" / ") || undefined}>
                          <a className="hover:underline" href={igUrl(f.user)} target="_blank" rel="noopener noreferrer">@{f.user}</a>
                          {f.noFollow && <button className="px-1 rounded bg-red-100 text-red-700 font-bold" onClick={() => toggleFlag(f.user, "noFollow", eventTitle())} title="비팔로우 해제">비</button>}
                          {f.following && !f.noFollow && <button className="px-1 rounded bg-emerald-100 text-emerald-700 font-bold" onClick={() => setFollowStatus(f.user, "unknown")} title="팔로우 확인 기록 해제">팔로우 확인</button>}
                          {f.cherry && <button className="px-1 rounded bg-purple-100 text-purple-700 font-bold" onClick={() => toggleFlag(f.user, "cherry")} title="체리피커 해제">체</button>}
                          {f.bad && <button className="px-1 rounded bg-gray-800 text-white font-bold" onClick={() => toggleFlag(f.user, "bad")} title={`악성 해제${f.reason ? ` (사유: ${f.reason})` : ""}`}>악</button>}
                          {f.inactive && <button className="px-1 rounded bg-amber-100 text-amber-800 font-bold" onClick={() => toggleFlag(f.user, "inactive")} title="비활성 해제">휴</button>}
                          {f.bad && f.reason && <span className="text-gray-500 max-w-[10rem] truncate">{f.reason}</span>}
                          {winBadge(f.user)}
                        </span>
                      ))}
                  </div>
                )}
              </div>
              <div className="mt-5 text-right">
                <button className="min-h-[40px] px-5 rounded-lg bg-[#303236] text-white text-[14px] font-semibold hover:bg-black" onClick={() => setShowCond(false)}>
                  확인
                </button>
              </div>
            </div>
          </div>
        )}

        {msg && <p className="mt-3 text-[14px] text-amber-700">{msg}</p>}
        {/* 추첨 진행·결과 한 줄 배너 */}
        {(drawing || results.length > 0) && (
          <div className="mt-3 bg-[#0f172a] rounded-xl px-6 py-4 flex items-center justify-center gap-x-4 gap-y-1 flex-wrap text-center">
            <span className="text-slate-400 text-[14px]">{stageLabel}</span>
            <span className="text-white text-2xl font-black break-all">
              {!drawing && record ? `당첨 ${results.filter((r) => r.status === "ok" && r.role === "winner").length}명 · 확정됨` : stageName}
            </span>
          </div>
        )}
        </>
      )}

      {view === "ship" && (
        <section className={card}>
          {record && !drawing ? (
            <GiveawayClaimPanel key={record.id} record={record} bare title={<h2 className="text-lg font-bold text-gray-800">배송 정보 수집</h2>} commentIdByUser={commentIdByUser} onLoadCommentIds={loadCommentIds} onComplete={completeEvent} />
          ) : (
            <p className="text-[14px] text-gray-500">당첨을 확정하면 여기에서 배송 정보를 수집합니다. 지난 이벤트는 &quot;이벤트 기록&quot; 탭에서 열 수 있습니다.</p>
          )}
        </section>
      )}

      {view === "flags" && (
        <>
      {/* 4. 참여자 표시 관리 (비팔로우 · 체리피커) */}
      <section className={card}>
        <div className="flex items-baseline gap-x-3 gap-y-1 flex-wrap mb-3">
          {<h2 className="text-lg font-bold text-gray-800">참여자 표시 관리</h2>}
          <span className="text-[13px] text-gray-400">비팔로우·체리피커·악성(악플·비정상 행동) 계정을 표시해 두면 다음 추첨에서 자동 제외할 수 있습니다 (비활성 계정은 표기만, 제외 안 함) · 서버 저장(PC 공통)</span>
        </div>
        <p className="mb-2 text-[13px] text-gray-500">팔로우 상태는 수동 확인 기록입니다. 확인 전에는 ‘미확인’이며 자동 제외하지 않습니다. 확인 기록은 다음 로딩에도 유지되며, 현재 팔로우 여부를 자동 조회한 결과는 아닙니다.</p>

        {/* 직접 추가 + 이번 게시물 검색 (한 줄) */}
        <div className="flex flex-wrap gap-2 items-center">
          <input className={`${cInput} !w-52`} value={flagAdd} onChange={(e) => setFlagAdd(e.target.value.replace(/[^A-Za-z0-9._@]/g, "").replace(/^@/, ""))} placeholder="아이디 직접 추가" />
          <button className="px-3 py-2 rounded-lg border border-red-200 text-[13px] font-semibold text-red-600 hover:bg-red-50 disabled:opacity-40 whitespace-nowrap" disabled={!flagAdd} onClick={() => { if (!flags[flagAdd.toLowerCase()]?.noFollow) toggleFlag(flagAdd, "noFollow", eventTitle()); setFlagAdd(""); }}>
            비팔로우 추가
          </button>
          <button className="px-3 py-2 rounded-lg border border-purple-200 text-[13px] font-semibold text-purple-700 hover:bg-purple-50 disabled:opacity-40 whitespace-nowrap" disabled={!flagAdd} onClick={() => { if (!flags[flagAdd.toLowerCase()]?.cherry) toggleFlag(flagAdd, "cherry"); setFlagAdd(""); }}>
            체리피커 추가
          </button>
          <input className={`${cInput} !w-44`} value={flagReason} onChange={(e) => setFlagReason(e.target.value.slice(0, 60))} placeholder="악성 사유 메모(선택)" />
          <button className="px-3 py-2 rounded-lg border border-blue-600 text-[13px] font-semibold text-gray-800 hover:bg-gray-100 disabled:opacity-40 whitespace-nowrap" disabled={!flagAdd} onClick={() => { if (!flags[flagAdd.toLowerCase()]?.bad) toggleFlag(flagAdd, "bad", undefined, flagReason); setFlagAdd(""); setFlagReason(""); }}>
            악성 계정 추가
          </button>
          <button className="px-3 py-2 rounded-lg border border-amber-300 text-[13px] font-semibold text-amber-800 hover:bg-amber-50 disabled:opacity-40 whitespace-nowrap" disabled={!flagAdd} onClick={() => { if (!flags[flagAdd.toLowerCase()]?.inactive) toggleFlag(flagAdd, "inactive"); setFlagAdd(""); }}>
            비활성 추가
          </button>
          {rows.length > 0 && <input className={`${cInput} !w-52 md:ml-auto`} value={flagQuery} onChange={(e) => setFlagQuery(e.target.value)} placeholder="이번 게시물 참여자 검색" />}
        </div>

        {/* 표시된 참여자 — 있을 때만, 칩 형태로 */}

        {/* 이번 게시물 참여자 — 여러 열로 촘촘하게 */}
        {rows.length > 0 && (
          <ul className="mt-3 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-x-6 max-h-56 overflow-y-auto pr-1">
            {[...new Set(rows.map((r) => r.user))]
              .filter((u) => !flagQuery.trim() || u.toLowerCase().includes(flagQuery.trim().toLowerCase().replace(/^@/, "")))
              .slice(0, 60)
              .map((u) => {
                const f = flags[u.toLowerCase()];
                return (
                  <li key={u} className="py-1 flex flex-wrap items-center gap-2 text-[13px] border-b border-gray-100">
                    <a className="truncate hover:underline min-w-0" href={igUrl(u)} target="_blank" rel="noopener noreferrer">@{u}</a>
                    {winBadge(u)}
                    <span className="ml-auto flex items-center gap-2 shrink-0">
                      {followControl(u)}
                      <button className={`hover:underline ${f?.cherry ? "text-purple-700 font-bold" : "text-gray-400"}`} onClick={() => toggleFlag(u, "cherry")}>{f?.cherry ? "체리✓" : "체리"}</button>
                      <button className={`hover:underline ${f?.bad ? "text-gray-900 font-bold" : "text-gray-400"}`} onClick={() => toggleFlag(u, "bad")}>{f?.bad ? "악성✓" : "악성"}</button>
                      <button className={`hover:underline ${f?.inactive ? "text-amber-800 font-bold" : "text-gray-400"}`} onClick={() => toggleFlag(u, "inactive")}>{f?.inactive ? "비활성✓" : "비활성"}</button>
                    </span>
                    {f?.followCheckedAt && <span className="basis-full text-[11px] text-gray-500">수동 확인: {new Date(f.followCheckedAt).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" })}</span>}
                  </li>
                );
              })}
          </ul>
        )}
      </section>

        </>
      )}

      {view === "hist" && (
        <>
      {/* 5. 이벤트 기록 (서버 DB 저장) — 기본은 한 줄 요약, 눌러서 펼치면 상세 */}
      {results.length > 0 && (
        <section className={card}>
          {/* 지금 진행 중인 이벤트 — 기록(리포트) 팝업에는 들어가지 않고 여기 따로 보인다. 작업 완료 후 기록으로 이동 */}
          {(() => {
            const winnersLive = results.filter((r) => r.status === "ok" && r.role === "winner");
            return (
              <div>
                <p className="text-[13px] font-semibold text-gray-500 mb-1">진행 중</p>
                <div className="flex items-center gap-2 rounded-lg border border-[#E5541B]/40 bg-orange-50 pr-3">
                <button
                  className="flex-1 min-w-0 flex items-center gap-3 py-2.5 px-3 text-left rounded-lg hover:bg-orange-100/60"
                  onClick={() => setView("draw")}
                  title="추첨 화면으로 이동"
                >
                  <span className="px-2 py-0.5 rounded-full text-[12px] font-bold bg-[#E5541B] text-white whitespace-nowrap">{record ? "확정됨 · 진행 중" : "확정 전"}</span>
                  <span className="font-bold text-gray-900 truncate min-w-0 flex-1">{eventName.trim() || record?.eventName || "(이름 없는 이벤트)"}</span>
                  <span className="text-gray-500 text-[13px] whitespace-nowrap">참여 {fmt(an.users.size)}</span>
                  <span className="text-gray-700 text-[13px] whitespace-nowrap">당첨 {winnersLive.length}</span>
                  <span className="text-gray-400 text-[12px] whitespace-nowrap hidden sm:inline">추첨 화면</span>
                </button>
                {!record && (
                  <button className="shrink-0 px-3 py-1.5 rounded-lg border border-red-200 bg-white text-[13px] font-semibold text-red-600 hover:bg-red-50 whitespace-nowrap" onClick={discardDraw} disabled={drawing} title="확정하지 않은 이번 추첨 결과(당첨자·예비 명단)를 삭제합니다. 불러온 댓글과 조건은 그대로 남습니다.">
                    추첨 삭제
                  </button>
                )}
                </div>
                <p className="mt-1 text-[12px] text-gray-400">모든 당첨자 발송 후 &quot;이벤트 완료 처리&quot;를 하거나 다음 이벤트를 시작하면 아래 기록 목록에 들어갑니다.</p>
              </div>
            );
          })()}
        </section>
      )}

      {/* 이벤트 기록 목록 */}
        <section className={card}>
          <h2 className="sr-only">이벤트 기록 {pastHistory.length}건</h2>
          <div className="mb-3 flex items-center justify-between gap-3 flex-wrap">
              <input className={`${cInput} !w-56`} value={histQuery} onChange={(e) => setHistQuery(e.target.value)} placeholder="이벤트 이름 검색" />
              <div className="ml-auto flex items-center gap-3">
              <button type="button" aria-pressed={mergeMode} disabled={!mergeMode && pastHistory.filter((h) => !h.groupId).length < 2} className={`min-h-9 rounded-lg border px-3 text-[13px] font-semibold whitespace-nowrap disabled:opacity-40 ${mergeMode ? "border-sky-600 bg-sky-50 text-sky-800" : "border-gray-300 bg-white text-gray-700 hover:bg-gray-50"}`} onClick={() => { setMergeSel([]); setMergeMode((v) => !v); }} title="같은 이벤트를 상품별로 나눠 만든 기록을 한 줄로 묶습니다">이벤트 병합</button>
              <button disabled={!history.length} className="text-[13px] text-gray-400 hover:text-red-600 whitespace-nowrap disabled:opacity-40" onClick={async () => { if (confirm("이벤트 기록을 모두 삭제할까요? 참여자 명단도 함께 삭제되며 되돌릴 수 없습니다.")) { const all = history; saveHistory([]); await Promise.all(all.map((x) => fetch(`/api/admin/giveaway/event/${x.id}`, { method: "DELETE" }).catch(() => null))); setOpenId(null); setExpandId(null); } }}>
                전체 삭제
              </button>
            </div>
          </div>
          {mergeMode && (
            <div className="mb-2 flex flex-wrap items-center gap-3 rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-[13px] text-sky-900">
              <span>{mergeSel.length >= 2 ? `${mergeSel.length}건 선택됨` : "병합할 기록을 2개 이상 선택해 주세요."}</span>
              <button className="min-h-9 px-3 rounded-md bg-sky-600 text-white font-semibold hover:bg-sky-700 disabled:opacity-40" disabled={mergeSel.length < 2} onClick={mergeSelected}>선택한 기록 병합</button>
              <button className="ml-auto min-h-9 text-gray-500 hover:underline" onClick={() => { setMergeSel([]); setMergeMode(false); }}>취소</button>
            </div>
          )}
          {pastHistory.length === 0 && <p className="py-6 text-center text-[14px] text-gray-400">아직 지난 이벤트 기록이 없습니다. 현재 이벤트는 다음 이벤트를 시작하면 여기에 들어갑니다.</p>}
          {pastHistory.length > 0 && (
            <div className="hidden sm:flex items-center gap-2 border-y border-gray-200 bg-gray-50 px-2 text-[12px] font-bold text-gray-500" aria-hidden="true">
              {mergeMode && <span className="w-4 shrink-0" />}
              <div className={`${HIST_ROW} flex-1 py-2`}>
                <span /><span>운영기간</span><span>이벤트명</span><span className="text-right">참여</span><span className="text-right">당첨</span><span className="text-right">팔로우</span><span className="text-center">상태</span>
              </div>
              <span className="w-16 shrink-0" />
            </div>
          )}
          <ul className="divide-y divide-gray-100 border-b border-gray-200">
            {historyView.ordered
              .map((h) => {
                const gid = h.groupId;
                const members = gid ? historyView.groups[gid] : null;
                const firstOfGroup = !!gid && members![0].id === h.id;
                const groupOpen = !gid || openGroups.includes(gid);
                const confirmed = h.winners.filter((w) => w.status === "확정" && (!w.label.startsWith("예비") || (w.note || "").includes("승급")));
                const checked = confirmed.filter((w) => w.followOk).length;
                const open = expandId === h.id;
                const groupHeader =
                  firstOfGroup && members ? (
                    <li key={`g-${gid}`} className="text-[14px]">
                      <div className="flex items-center gap-2 bg-sky-50/60 px-2">
                        {mergeMode && <span className="w-4 shrink-0" />}
                        <button className={`${HIST_ROW} flex-1 py-2.5 text-left`} onClick={() => setOpenGroups((g) => (g.includes(gid!) ? g.filter((x) => x !== gid) : [...g, gid!]))} aria-expanded={groupOpen}>
                          <span className="text-gray-400 text-[12px]">{groupOpen ? "▼" : "▶"}</span>
                          <span className="text-[13px] whitespace-nowrap font-semibold text-gray-800">{periodText(members)}</span>
                          <span className="flex min-w-0 basis-full items-center gap-2 sm:basis-auto">
                            <span className="truncate font-bold text-gray-900">{h.groupName || "병합된 이벤트"}</span>
                            <span className="px-2 py-0.5 rounded-full bg-sky-100 text-sky-800 text-[11px] font-bold whitespace-nowrap">병합 {members.length}건</span>
                          </span>
                          <span className="text-gray-500 text-[13px] whitespace-nowrap sm:text-right"><span className="sm:hidden">참여 </span>{fmt(Math.max(...members.map((m) => m.participants)))}</span>
                          <span className="text-gray-700 text-[13px] whitespace-nowrap sm:text-right">
                            <span className="sm:hidden">당첨 </span>{members.reduce((n, m) => n + m.winners.filter((w) => w.status === "확정" && (!w.label.startsWith("예비") || (w.note || "").includes("승급"))).length, 0)}
                          </span>
                          <span className="hidden sm:block text-right text-[12px] text-gray-400">—</span>
                          <span className="sm:justify-self-center">
                            {members.every((m) => m.completedAt) ? (
                              <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-bold whitespace-nowrap">완료</span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 text-[11px] font-bold whitespace-nowrap">진행 중 {members.filter((m) => m.completedAt).length}/{members.length}</span>
                            )}
                          </span>
                        </button>
                        <button className="w-16 shrink-0 text-right text-[12px] text-gray-400 hover:text-red-600 whitespace-nowrap" onClick={() => ungroup(gid!)}>병합 해제</button>
                      </div>
                    </li>
                  ) : null;
                return (
                  <Fragment key={h.id}>
                  {groupHeader}
                  {groupOpen && (
                  <li className={`text-[14px] ${gid ? "pl-5 border-l-2 border-sky-200 ml-2" : ""}`}>
                    {/* 요약 한 줄 */}
                    <div className="flex items-center gap-2 px-2">
                      {mergeMode && gid && <span className="w-4 shrink-0" />}
                      {mergeMode && !gid && (
                        <input type="checkbox" className="w-4 h-4 shrink-0 accent-sky-600" checked={mergeSel.includes(h.id)} onChange={() => setMergeSel((m) => (m.includes(h.id) ? m.filter((x) => x !== h.id) : [...m, h.id]))} aria-label="병합할 기록 선택" title="같은 이벤트를 나눠 만든 기록을 2개 이상 체크하면 위에서 병합할 수 있어요" />
                      )}
                    <button className={`${HIST_ROW} flex-1 py-2.5 text-left hover:bg-gray-50`} onClick={() => setExpandId(open ? null : h.id)} aria-expanded={open}>
                      <span className="text-gray-400 text-[12px]">{open ? "▼" : "▶"}</span>
                      <span className={`text-[13px] whitespace-nowrap font-semibold ${h.period?.from || h.period?.to ? "text-gray-800" : "text-gray-400"}`}>{periodText([h])}</span>
                      <span className="min-w-0 basis-full truncate font-bold text-gray-900 sm:basis-auto">{h.eventName || "(이름 없는 이벤트)"}</span>
                      <span className="text-gray-500 text-[13px] whitespace-nowrap sm:text-right"><span className="sm:hidden">참여 </span>{fmt(h.participants)}</span>
                      <span className="text-gray-700 text-[13px] whitespace-nowrap sm:text-right"><span className="sm:hidden">당첨 </span>{confirmed.length}</span>
                      <span className={`text-[12px] whitespace-nowrap sm:text-right ${confirmed.length && checked === confirmed.length ? "text-emerald-600" : "text-amber-600"}`}><span className="sm:hidden">팔로우 </span>{checked}/{confirmed.length}</span>
                      <span className="sm:justify-self-center">
                        {h.completedAt ? (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-bold whitespace-nowrap">완료</span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 text-[11px] font-bold whitespace-nowrap">진행 중</span>
                        )}
                      </span>
                    </button>
                    <span className="hidden sm:block w-16 shrink-0" />
                    </div>

                    {open && (
                      <div className="pb-3 pl-6 space-y-2">
                        <p className="text-gray-400 text-[12px] break-all">
                          {shortAt(h.at)} · <a className="hover:underline" href={h.postUrl} target="_blank" rel="noopener noreferrer">{h.postUrl || "(직접 입력)"}</a>
                        </p>
                        <p className="text-gray-500 text-[12px]">{h.conditions}</p>
                        <div className="flex flex-wrap items-center gap-2 text-[13px]">
                          <span className="font-semibold text-gray-700">운영기간</span>
                          <input type="date" className="min-h-[36px] border border-gray-300 rounded-lg px-2" value={h.period?.from ?? ""} max={h.period?.to || undefined} onChange={(e) => setPeriod(h.id, { from: e.target.value, to: h.period?.to ?? "" })} aria-label="운영기간 시작일" />
                          <span className="text-gray-400">~</span>
                          <input type="date" className="min-h-[36px] border border-gray-300 rounded-lg px-2" value={h.period?.to ?? ""} min={h.period?.from || undefined} onChange={(e) => setPeriod(h.id, { from: h.period?.from ?? "", to: e.target.value })} aria-label="운영기간 종료일" />
                          {h.hasDetail && (
                            <button className="min-h-[36px] px-3 rounded-lg border border-gray-300 font-semibold text-gray-700 hover:bg-gray-50" onClick={() => fillPeriod(h)} title="추첨 당시 참여자 댓글의 처음~마지막 날짜를 넣습니다">
                              댓글 날짜로 채우기
                            </button>
                          )}
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <button className="min-h-[36px] px-3 rounded-lg bg-gray-100 text-[13px] font-semibold text-gray-700 hover:bg-gray-200" onClick={() => recCopy(h, "ann")} title="상품별로 당첨 아이디를 묶은 인스타 공지용 문구를 복사합니다">
                            {copied === `ann-${h.id}` ? "복사됨" : "공지용 복사"}
                          </button>
                          <button className="min-h-[36px] px-3 rounded-lg bg-gray-100 text-[13px] font-semibold text-gray-700 hover:bg-gray-200" onClick={() => openProfiles(recWinners(h).map((w) => ({ user: w.user })))}>
                            당첨자 프로필 모두 열기 ↗
                          </button>
                          <button className="min-h-[36px] px-3 rounded-lg bg-gray-100 text-[13px] font-semibold text-gray-700 hover:bg-gray-200" onClick={() => recCsv(h)}>
                            당첨자 CSV
                          </button>
                          <button className="min-h-[36px] px-3 rounded-lg bg-[#303236] text-[13px] font-semibold text-white hover:bg-black" onClick={() => makeVideo(h)} title="확정된 당첨자로 인스타용 세로 영상(9:16)을 만듭니다">
                            🎬 당첨 발표 영상
                          </button>
                        </div>
                        {/* 당첨자 목록은 배송 정보 리스트가 대신한다(링크 생성 전에는 패널이 당첨자만 미리 보여 줌) */}
                        <details className="border border-gray-200 rounded-xl px-4 py-3">
                          <summary className="cursor-pointer text-[14px] font-bold text-gray-800">
                            참여 분석 보기 {h.analysis ? <span className="font-normal text-[12px] text-gray-400">· 저장된 결과</span> : <span className="font-normal text-[12px] text-gray-400">· 저장된 분석 없음</span>}
                          </summary>
                          <div className="mt-3">
                            {rows.length > 0 && h.postUrl && h.postUrl === url.trim() && (
                              <button className="mb-3 min-h-[32px] px-3 rounded-lg border border-gray-300 text-[13px] font-semibold text-gray-700 hover:bg-gray-50" onClick={() => saveAnalysisTo(h)} title="지금 불러온 댓글로 계산한 참여 분석(제품 선택 포함)을 이 기록에 저장합니다.">
                                {h.analysis ? "현재 분석으로 갱신" : "현재 분석 결과 저장"}
                              </button>
                            )}
                            {h.analysis ? (
                              <>
                                <AnalysisCharts ins={h.analysis.ins} />
                                {h.analysis.choices && (
                                  <div className="mt-6 border-t border-gray-100 pt-5">
                                    <h3 className="text-[15px] font-bold text-gray-700">선택 분석</h3>
                                    <ChoiceSummary res={h.analysis.choices} name={h.eventName || "event"} />
                                  </div>
                                )}
                              </>
                            ) : (
                              <p className="text-[12px] text-gray-400">당첨을 확정하면 참여 분석이 자동으로 저장됩니다. 이미 확정한 이벤트는 같은 게시물 주소로 댓글을 불러온 상태에서 &quot;현재 분석 결과 저장&quot;을 누르세요.</p>
                            )}
                          </div>
                        </details>
                        <GiveawayClaimPanel record={h} commentIdByUser={commentIdByUser} onLoadCommentIds={loadCommentIds} onComplete={completeEvent} />
                        <div className="flex items-center gap-4">
                          {h.hasDetail && (
                            <button className="text-[13px] font-semibold text-[#303236] hover:underline" onClick={() => openDetail(h)}>
                              {openId === h.id ? "참여자 닫기" : "참여자 보기"}
                            </button>
                          )}
                          <button className="text-[13px] text-gray-400 hover:text-red-600" onClick={() => deleteEvent(h)}>
                            이 기록 삭제
                          </button>
                        </div>
                        {openId === h.id && (
                          <div className="bg-gray-50 rounded-lg p-3">
                            {detailLoading ? (
                              <p className="text-gray-400">불러오는 중…</p>
                            ) : !detail || detail.participants.length === 0 ? (
                              <p className="text-gray-400">저장된 참여자 명단이 없습니다.</p>
                            ) : (
                              <>
                                <div className="flex items-center gap-3 flex-wrap mb-2">
                                  <span className="text-[13px] text-gray-500">
                                    유효 댓글 {fmt(detail.participants.length)}개 (전체 {fmt(detail.totalComments ?? detail.participants.length)}개)
                                  </span>
                                  <input className={`${cInput} !w-44 !py-1`} value={detailQuery} onChange={(e) => setDetailQuery(e.target.value)} placeholder="아이디·댓글 검색" />
                                  <button
                                    className="text-[13px] text-gray-600 underline"
                                    onClick={() =>
                                      downloadText(
                                        `giveaway-${h.id}-participants.csv`,
                                        toCsv(["아이디", "댓글", "작성시각", "좋아요", "대댓글"], detail.participants.map((c) => [c.user, c.text, c.ts || "", c.likes ?? "", c.isReply ? "Y" : ""])),
                                      )
                                    }
                                  >
                                    CSV
                                  </button>
                                </div>
                                <ul className="max-h-64 overflow-y-auto divide-y divide-gray-100">
                                  {detail.participants
                                    .filter((c) => !detailQuery.trim() || (c.user + " " + c.text).toLowerCase().includes(detailQuery.trim().toLowerCase()))
                                    .slice(0, 200)
                                    .map((c, i) => (
                                      <li key={c.user + i} className="py-1 flex gap-3 text-[13px]">
                                        <a className="font-semibold shrink-0 hover:underline" href={igUrl(c.user)} target="_blank" rel="noopener noreferrer">@{c.user}</a>
                                        {winBadge(c.user)}
                                        <span className="truncate text-gray-500" title={c.text}>{c.text}</span>
                                      </li>
                                    ))}
                                </ul>
                              </>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </li>
                  )}
                  </Fragment>
                );
              })}
          </ul>
        </section>
        </>
      )}

      {/* 당첨자 프로필 열기 창 */}
      {profileUsers && (
        <div className="fixed inset-0 z-[55] flex items-center justify-center bg-black/50 p-4" onClick={() => setProfileUsers(null)} role="dialog" aria-modal="true" aria-label="당첨자 프로필 열기">
          <div className="w-full max-w-md max-h-[85vh] flex flex-col rounded-2xl bg-white shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
              <div>
                <h3 className="text-lg font-bold text-gray-800">당첨자 프로필 열기</h3>
                <p className="text-[12px] text-gray-500">{profileOpened.length} / {profileUsers.length}명 열었습니다</p>
              </div>
              <button className="px-3 py-1.5 rounded-lg border border-gray-300 text-[14px] font-semibold text-gray-700 hover:bg-gray-50" onClick={() => setProfileUsers(null)}>닫기 ✕</button>
            </div>
            <div className="px-5 py-3 space-y-2 border-b border-gray-100">
              <button
                className="w-full min-h-[44px] rounded-lg bg-[#303236] text-white text-[15px] font-bold hover:bg-black disabled:opacity-40"
                onClick={openProfileNext}
                disabled={profileOpened.length >= profileUsers.length}
              >
                {profileOpened.length >= profileUsers.length ? "모두 열었습니다" : `▶ 다음 프로필 열기 (@${profileUsers.find((u) => !profileOpened.includes(u))})`}
              </button>
              <p className="text-[12px] text-gray-400">브라우저는 버튼 한 번에 새 탭 여러 개를 막아서, 한 번 누를 때마다 한 명씩 열립니다. 아래 아이디를 눌러 직접 열어도 됩니다.</p>
            </div>
            <ul className="flex-1 overflow-y-auto divide-y divide-gray-100 px-5">
              {profileUsers.map((u) => (
                <li key={u} className="py-2 flex items-center gap-2 text-[14px]">
                  <span className={profileOpened.includes(u) ? "text-emerald-600" : "text-gray-300"}>{profileOpened.includes(u) ? "✓" : "○"}</span>
                  <a className="font-semibold text-gray-800 hover:underline" href={igUrl(u)} target="_blank" rel="noopener noreferrer" onClick={() => setProfileOpened((o) => (o.includes(u) ? o : [...o, u]))}>
                    @{u} ↗
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* 추첨 녹화 무대 (9:16 영상) */}
      {stage.modal}

    </div>
  );
}
