"use client";
import CountBadge from "./CountBadge";
import InfoTable, { PhoneValue } from "./InfoTable";
import { useFillHeight, useWide } from "./useMasterDetail";
import { useState, useEffect, useId, useMemo, useRef } from "react";
import InquiryTabs from "@/components/admin/InquiryTabs";
import { RETENTION_MONTHS, fmtSize, parseFiles } from "@/lib/partnership-files";
import { type Inquiry, type InquiryStatus } from "@/data/partnership";
import { DEFAULT_NOTIFICATIONS, normalizeNotifications, NOTIFY_TYPES, type NotificationConfig, type NotifyType } from "@/lib/site-content";

const FIELD_LABELS: Record<string, string> = {
  name: "이름", phone: "연락처", region: "창업 희망 지역", message: "문의 내용",
  brand: "브랜드명", manager: "담당자명", category: "취급 품목", link: "브랜드 링크",
  subject: "문의 구분", organization_name: "회사·단체명", email: "이메일", quantity_text: "예상 수량", product_text: "희망 상품", required_date_text: "필요한 날짜", inquiry_type: "문의 유형", privacyAgree: "개인정보 동의", title: "제목",
  productName: "문의 상품", productId: "상품 ID", sku: "제품번호",
  content: "내용", secret: "공개 여부", notifyConsent: "알림 동의",
};

const TYPE_LABEL: Record<string, string> = { franchise: "가맹·창업", wholesale: "입점·제휴", support: "1:1 문의", product: "상품 문의", group_order: "단체복 문의" };

const STATUS_STYLE: Record<InquiryStatus, string> = {
  new: "bg-red-50 text-red-600",
  processing: "bg-amber-50 text-amber-700",
  done: "bg-emerald-50 text-emerald-700",
};
// 목록의 유형 글자색 (상태 배지의 빨강·주황·초록과 겹치지 않게)
const TYPE_TEXT_COLOR: Record<string, string> = { franchise: "text-violet-700", wholesale: "text-blue-600", product: "text-cyan-700", support: "text-fuchsia-700", group_order: "text-[#8a5a2b]" };
const STATUS_TEXT: Record<InquiryStatus, string> = { new: "미답변", processing: "확인중", done: "답변완료" };
const STATUS_PILL = "inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold";

// 필터 순서: 전체 / 가맹·창업 / 입점·제휴 / 상품 문의 / 1:1 문의
const FILTERS = [["all", "전체"], ["franchise", "가맹·창업"], ["wholesale", "입점·제휴"], ["product", "상품 문의"], ["support", "1:1 문의"], ["group_order", "단체복 문의"]] as const;

// 유형 변경/이동 대상
const MOVE_TYPES = ["franchise", "wholesale", "support", "product", "group_order"] as const;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function fmtDate(iso: string) {
  try {
    const d = new Date(iso);
    return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, "0")}.${String(d.getDate()).padStart(2, "0")} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  } catch { return iso; }
}

function getBody(q: Inquiry): string {
  return String(q.payload.message ?? q.payload.content ?? "");
}
function getTitle(q: Inquiry): string {
  const t = String(q.payload.title ?? "").trim();
  if (t) return t;
  const first = getBody(q).split("\n").map((s) => s.trim()).filter(Boolean)[0] ?? "";
  if (!first) return "(제목 없음)";
  return first.length > 50 ? first.slice(0, 50) + "…" : first;
}

// 펼침 상세에 표시할 필드(제목·본문·이름은 별도 표시하므로 제외)
const HIDE_FIELDS = new Set(["title", "message", "content", "name", "manager", "inquiry_category"]);

// "미답변" = 완료(done) 상태가 아니면서 답변 내용도 없는 건. 상태만 보고 완료를 걸러야
// (상태를 답변 없이 수동으로 '완료'로 바꾼 경우도 있음) 완료 건이 미답변 목록에 섞여 나오지 않는다.
function isUnanswered(q: Inquiry): boolean {
  return q.status !== "done" && !q.payload._reply;
}

const GROUP_ORDER_TYPE_LABEL: Record<string, string> = { logo_print: "로고·인쇄 단체복", bulk_purchase: "기성복 대량구매", unspecified: "유형 미선택" };

// 접수 본문(message)의 "추가 요청사항: …" 이후를 꺼낸다(여러 줄 요청도 그대로).
function groupOrderRequest(message: string): string {
  const marker = "추가 요청사항: ";
  const i = message.indexOf(marker);
  const text = i >= 0 ? message.slice(i + marker.length).trim() : "";
  return text === "미입력" ? "" : text;
}

type DetailHandlers = {
  onStatus: (id: string, s: InquiryStatus) => void;
  onChangeType: (id: string, t: string) => void;
  onDelete: (id: string) => void;
  onSaveReply: (id: string, reply: string) => Promise<void>;
};

const inquiryName = (q: Inquiry) => q.payload.name || q.payload.manager || "-";

// ── 문의 상세 (연락처·내용·첨부·상태·답변) ──
const SELECT_CLS = "rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:outline-none focus:border-blue-400";

function InquiryDetail({ q, onStatus, onChangeType, onDelete, onSaveReply }: { q: Inquiry } & DetailHandlers) {
  const existing = q.payload._reply ?? "";
  const repliedAt = q.payload._repliedAt ?? "";
  const [draft, setDraft] = useState(existing);
  const [saving, setSaving] = useState(false);
  useEffect(() => { setDraft(existing); }, [existing]);

  const p = q.payload;
  const email = Object.entries(p).find(([k, v]) => !k.startsWith("_") && EMAIL_RE.test(String(v)))?.[1];
  // 새 양식(회사명 등 구조화 항목이 있는 단체복 문의)은 수량·납기를 위에 모으고 본문에는 추가 요청만 보여준다.
  const isGroupOrder = (q.type as string) === "group_order" && !!p.organization_name;
  const facts: [string, unknown][] = isGroupOrder
    ? [["유형", GROUP_ORDER_TYPE_LABEL[String(p.inquiry_type)] ?? p.inquiry_type], ["수량", p.quantity_text], ["희망 납기", p.required_date_text], ["희망 상품", p.product_text]]
    : Object.entries(p)
        .filter(([k]) => !k.startsWith("_") && !HIDE_FIELDS.has(k) && !["phone", "email", "organization_name"].includes(k))
        .map(([k, v]) => [FIELD_LABELS[k] ?? k, v]);
  const body = isGroupOrder ? groupOrderRequest(getBody(q)) : getBody(q);
  const attachedFiles = parseFiles(p._files);
  const save = async () => { setSaving(true); try { await onSaveReply(q.id, draft); } finally { setSaving(false); } };

  return (
    <div className="space-y-3 text-sm">
      <div className="flex items-center justify-between gap-2">
        <span className={`${STATUS_PILL} ${STATUS_STYLE[q.status]}`}>{STATUS_TEXT[q.status]}</span>
        <span className="text-xs tabular-nums text-slate-400">{fmtDate(q.created_at)}</span>
      </div>

      <p className="break-words text-base font-bold text-slate-900">
        {p.organization_name ? <>{p.organization_name} <span className="text-sm font-medium text-slate-600">{inquiryName(q)}</span></> : inquiryName(q)}
      </p>
      <InfoTable rows={[
        ...(p.phone ? [["연락처", <PhoneValue key="phone" phone={String(p.phone)} />] as const] : []),
        ...(email ? [["이메일", <a key="email" href={`mailto:${email}`} className="text-blue-600 hover:underline">{String(email)}</a>] as const] : []),
        ...facts.filter(([, v]) => String(v ?? "").trim()).map(([label, v]) => [label, String(v).trim()] as const),
      ]} />

      <div className="border-t border-slate-100 pt-3">
        <p className="mb-2 break-words font-bold text-slate-900">{getTitle(q)}</p>
        {(body || !isGroupOrder) && <div className="whitespace-pre-line rounded-lg bg-slate-50 p-3 leading-relaxed text-slate-700 [overflow-wrap:anywhere]">{body || "(내용 없음)"}</div>}
      </div>

      {attachedFiles.length > 0 && (
        <ul className="space-y-1.5">
          {attachedFiles.map((f) => (
            <li key={f.path} className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
              <span className={`min-w-0 flex-1 truncate ${f.deleted ? "text-slate-400 line-through" : "text-slate-700"}`}>{f.name}</span>
              <span className="shrink-0 text-slate-400">{f.deleted ? "보관기간 경과로 삭제됨" : fmtSize(f.size)}</span>
              {!f.deleted && (
                <a href={`/api/admin/inquiries/files?path=${encodeURIComponent(f.path)}&name=${encodeURIComponent(f.name)}`}
                  className="shrink-0 font-semibold text-blue-600 hover:underline">다운로드</a>
              )}
            </li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
        <span className="mr-auto text-xs font-semibold text-slate-700">처리 상태</span>
        <select aria-label="문의 유형" value={q.type} onChange={(e) => onChangeType(q.id, e.target.value)} className={SELECT_CLS}>
          {MOVE_TYPES.map((t) => <option key={t} value={t}>{TYPE_LABEL[t]}</option>)}
        </select>
        <select aria-label="처리 상태" value={q.status} onChange={(e) => onStatus(q.id, e.target.value as InquiryStatus)} className={SELECT_CLS}>
          {(["new", "processing", "done"] as InquiryStatus[]).map((v) => <option key={v} value={v}>{STATUS_TEXT[v]}</option>)}
        </select>
      </div>

      <div>
        <div className="mb-1.5 flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-700">관리자 답변</span>
          {repliedAt && <span className="text-[11px] text-emerald-600">{fmtDate(repliedAt)} 저장</span>}
        </div>
        <textarea aria-label="관리자 답변" value={draft} onChange={(e) => setDraft(e.target.value)} rows={4}
          placeholder="고객에게 전달할 답변 내용을 입력하세요."
          className="w-full resize-y rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:outline-none focus:border-blue-400" />
      </div>

      <div className="flex items-center gap-2">
        <button onClick={() => onDelete(q.id)} className="mr-auto min-h-9 text-xs text-slate-500 hover:text-red-600">삭제</button>
        {email && (
          <a href={`mailto:${email}?subject=${encodeURIComponent("[워크업] 문의에 답변드립니다")}&body=${encodeURIComponent(draft)}`}
            className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:border-slate-400">메일로 보내기</a>
        )}
        <button onClick={save} disabled={saving || draft === existing} title="저장하면 상태가 답변완료로 바뀝니다"
          className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-40">
          {saving ? "저장 중..." : "답변 저장"}
        </button>
      </div>
    </div>
  );
}

// ── 접수 목록 한 행 (클릭하면 상세를 연다) ──
function InquiryRow({ q, b2b, wide, active, selected, onOpen, onToggleSelect, ...handlers }: {
  q: Inquiry;
  b2b: boolean;
  wide: boolean;
  active: boolean;
  selected: boolean;
  onOpen: (id: string) => void;
  onToggleSelect: (id: string) => void;
} & DetailHandlers) {
  const detailId = useId();
  const name = inquiryName(q);
  const subject = q.payload.subject ? String(q.payload.subject) : null;
  const attachedFiles = parseFiles(q.payload._files);
  const inline = active && !wide;

  return (
    <>
      <tr className={`cursor-pointer border-b border-slate-200 hover:bg-slate-50 [&>td]:px-2.5 [&>td]:py-1 ${selected || active ? "bg-blue-50" : ""}`} onClick={() => onOpen(q.id)}>
        <td onClick={(e) => e.stopPropagation()}>
          <input type="checkbox" aria-label={`${name} 문의 선택`} checked={selected} onChange={() => onToggleSelect(q.id)} />
        </td>
        {!b2b && <td className={`whitespace-nowrap text-[13px] font-semibold ${TYPE_TEXT_COLOR[q.type] ?? "text-slate-600"}`}>{TYPE_LABEL[q.type] ?? q.type}</td>}
        <td className="whitespace-nowrap text-[13px] tabular-nums text-slate-500" >{fmtDate(q.created_at).slice(2, 10)}</td>
        {b2b && <td className="truncate text-[13px] text-slate-700" title={String(q.payload.organization_name ?? "")}>{String(q.payload.organization_name ?? "-")}</td>}
        <td className="truncate text-[13px] font-semibold text-slate-800" title={String(name)}>{name}</td>
        <td data-align-start>
        <button type="button" aria-expanded={wide ? undefined : inline} aria-current={wide && active ? "true" : undefined} aria-controls={inline ? detailId : undefined}
          className="flex w-full min-w-0 items-center gap-1.5 text-start text-[13px] text-slate-800 hover:underline"
          onClick={(e) => { e.stopPropagation(); onOpen(q.id); }}>
          {subject && <span className="text-[13px] px-1.5 rounded bg-slate-100 text-slate-500 flex-shrink-0">{subject}</span>}
          <span className="truncate">{getTitle(q)}</span>
          {attachedFiles.length > 0 && (
            <span className="inline-flex items-center gap-0.5 flex-shrink-0 text-[13px] text-slate-500" title={`첨부파일 ${attachedFiles.length}개`}>
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M21 11.5l-8.5 8.5a5 5 0 01-7-7L14 4.5a3.5 3.5 0 015 5L10.5 18a2 2 0 01-3-3L15 7.5" /></svg>
              {attachedFiles.length}
            </span>
          )}
        </button>
        </td>
        <td><span className={`inline-block whitespace-nowrap rounded-full px-2 text-[13px] font-semibold ${STATUS_STYLE[q.status]}`}>{STATUS_TEXT[q.status]}</span></td>
      </tr>

      {inline && (
        <tr className="border-b border-slate-200"><td id={detailId} colSpan={6} className="bg-slate-50/50 px-4 py-3">
          <InquiryDetail q={q} {...handlers} />
        </td></tr>
      )}
    </>
  );
}

// mode="b2b": 상단 B2B 탭용 — 단체복 문의만 보여주는 전용 보기(필터·알림설정 탭 숨김).
export default function InquiriesBoard({ mode = "all" }: { mode?: "all" | "b2b" }) {
  const fixedType = mode === "b2b" ? "group_order" : null;
  const [notifyOpen, setNotifyOpen] = useState(false);
  const notifyRef = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (notifyOpen) notifyRef.current?.showModal(); }, [notifyOpen]);
  const [toast, setToast] = useState("");
  const flash = (t: string) => { setToast(t); setTimeout(() => setToast(""), 2500); };

  // ── 알림 설정 ──
  const [notif, setNotif] = useState<NotificationConfig>(DEFAULT_NOTIFICATIONS);
  const [loadingNotif, setLoadingNotif] = useState(true);
  const [savingNotif, setSavingNotif] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState("");

  useEffect(() => {
    fetch("/api/admin/site-settings/notifications")
      .then(r => r.ok ? r.json() : null)
      .then(d => setNotif(normalizeNotifications(d)))
      .catch(() => setNotif(DEFAULT_NOTIFICATIONS))
      .finally(() => setLoadingNotif(false));
  }, []);

  const addTypeEmail = (k: NotifyType) => setNotif(n => ({ ...n, emails_by_type: { ...n.emails_by_type, [k]: [...n.emails_by_type[k], ""] } }));
  const setTypeEmail = (k: NotifyType, i: number, v: string) => setNotif(n => ({ ...n, emails_by_type: { ...n.emails_by_type, [k]: n.emails_by_type[k].map((e, idx) => idx === i ? v : e) } }));
  const removeTypeEmail = (k: NotifyType, i: number) => setNotif(n => ({ ...n, emails_by_type: { ...n.emails_by_type, [k]: n.emails_by_type[k].filter((_, idx) => idx !== i) } }));

  const saveNotif = async () => {
    setSavingNotif(true);
    try {
      const cleaned = normalizeNotifications(notif); // 빈 이메일 제거
      const r = await fetch("/api/admin/site-settings/notifications", {
        method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(cleaned),
      });
      if (r.ok) setNotif(cleaned);
      flash(r.ok ? "알림 설정을 저장했습니다." : "저장에 실패했습니다.");
    } finally { setSavingNotif(false); }
  };

  const testWebhook = async () => {
    setTesting(true); setTestResult("");
    try {
      const r = await fetch("/api/admin/inquiries/test-webhook", { method: "POST" });
      const d = await r.json();
      if (!d.configured) setTestResult("❌ 미설정: " + (d.error ?? ""));
      else if (d.ok) setTestResult(`✅ 전송 성공 (HTTP ${d.status})` + (d.notifyEmail ? ` · 이메일: ${d.notifyEmail}` : " · 이메일 발송 꺼짐") + " — 시트의 [테스트] 행" + (d.notifyEmail ? "과 담당자 메일" : "") + " 도착 여부를 확인하세요.");
      else setTestResult(`❌ 전송 실패 (HTTP ${d.status ?? "-"}) ${d.error ?? d.body ?? ""}`);
    } catch (e) {
      setTestResult("❌ 요청 실패: " + (e instanceof Error ? e.message : String(e)));
    } finally { setTesting(false); }
  };

  // ── 실제 접수 문의 ──
  const [inquiries, setInquiries] = useState<Inquiry[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [filter, setFilter] = useState<string>(fixedType ?? "all");
  const [search, setSearch] = useState("");
  const [visible, setVisible] = useState(30);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [moveTarget, setMoveTarget] = useState<string>("wholesale");
  const [moving, setMoving] = useState(false);
  const [deletingBulk, setDeletingBulk] = useState(false);

  // ── 문의 통계(유형별 집계 + 미답변 건수) — 기본 최근 1개월, 직접 선택도 가능 ──
  const [statsPeriod, setStatsPeriod] = useState<"1m" | "3m" | "all" | "custom">("1m");
  const [statsFrom, setStatsFrom] = useState("");
  const [statsTo, setStatsTo] = useState("");
  const [unansweredOnly, setUnansweredOnly] = useState(false);

  const loadInquiries = () => {
    setLoadingList(true);
    fetch("/api/admin/inquiries")
      .then(r => r.ok ? r.json() : [])
      .then((d: Inquiry[]) => setInquiries(Array.isArray(d) ? (fixedType ? d.filter(q => (q.type as string) === fixedType) : d) : []))
      .catch(() => setInquiries([]))
      .finally(() => setLoadingList(false));
  };
  useEffect(() => { loadInquiries(); }, []);
  useEffect(() => { setVisible(30); setSelected(new Set()); }, [filter, search, unansweredOnly]);

  // 통계 집계 기간 — "직접선택"은 두 날짜가 다 있어야 적용, 그 전까지는 "전체"와 동일하게 둔다.
  const statsRangeStart = useMemo(() => {
    if (statsPeriod === "1m" || statsPeriod === "3m") {
      const d = new Date();
      d.setMonth(d.getMonth() - (statsPeriod === "1m" ? 1 : 3));
      return d.toISOString();
    }
    if (statsPeriod === "custom" && statsFrom) return new Date(statsFrom + "T00:00:00").toISOString();
    return null;
  }, [statsPeriod, statsFrom]);
  const statsRangeEnd = useMemo(() => {
    if (statsPeriod === "custom" && statsTo) return new Date(statsTo + "T23:59:59").toISOString();
    return null;
  }, [statsPeriod, statsTo]);

  const statsScoped = useMemo(
    () =>
      inquiries.filter((q) => {
        if (statsRangeStart && q.created_at < statsRangeStart) return false;
        if (statsRangeEnd && q.created_at > statsRangeEnd) return false;
        return true;
      }),
    [inquiries, statsRangeStart, statsRangeEnd]
  );
  const statsUnansweredCount = useMemo(() => statsScoped.filter(isUnanswered).length, [statsScoped]);

  // 필터 버튼에 붙는 유형별 건수 — 통계 카드에서 고른 기간을 그대로 따라간다(기간을 바꾸면 이 숫자들도 바뀜).
  const statsTypeCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const t of MOVE_TYPES) counts[t] = 0;
    for (const q of statsScoped) counts[q.type as string] = (counts[q.type as string] ?? 0) + 1;
    return counts;
  }, [statsScoped]);

  const changeStatus = async (id: string, status: InquiryStatus) => {
    const snapshot = inquiries;
    setInquiries(prev => prev.map(q => q.id === id ? { ...q, status } : q));
    try {
      const res = await fetch(`/api/admin/inquiries/${id}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status }),
      });
      if (!res.ok) throw new Error();
    } catch { setInquiries(snapshot); flash("상태 변경에 실패했습니다."); }
  };

  const saveReply = async (id: string, reply: string) => {
    const snapshot = inquiries;
    const trimmed = reply.trim();
    const repliedAt = new Date().toISOString();
    setInquiries(prev => prev.map(q => {
      if (q.id !== id) return q;
      const payload = { ...q.payload };
      if (trimmed) { payload._reply = reply; payload._repliedAt = repliedAt; }
      else { delete payload._reply; delete payload._repliedAt; }
      return { ...q, status: trimmed ? "done" : q.status, payload };
    }));
    try {
      const res = await fetch(`/api/admin/inquiries/${id}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(trimmed ? { reply, status: "done" } : { reply }),
      });
      if (!res.ok) throw new Error();
      flash(trimmed ? "답변을 저장했습니다." : "답변을 비웠습니다.");
    } catch { setInquiries(snapshot); flash("답변 저장에 실패했습니다."); }
  };

  const deleteInquiry = async (id: string) => {
    if (!confirm("이 문의를 삭제할까요?")) return;
    const snapshot = inquiries;
    setInquiries(prev => prev.filter(q => q.id !== id));
    try {
      const res = await fetch(`/api/admin/inquiries/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error();
      flash("삭제됐습니다.");
    } catch { setInquiries(snapshot); flash("삭제에 실패했습니다."); }
  };

  // 개별 게시판 유형 변경
  const changeType = async (id: string, type: string) => {
    const snapshot = inquiries;
    setInquiries(prev => prev.map(q => q.id === id ? { ...q, type: type as Inquiry["type"] } : q));
    try {
      const res = await fetch(`/api/admin/inquiries/${id}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type }),
      });
      if (!res.ok) throw new Error();
      flash(`유형을 ${TYPE_LABEL[type] ?? type}(으)로 변경했습니다.`);
    } catch { setInquiries(snapshot); flash("유형 변경에 실패했습니다."); }
  };

  // 보관 기간(6개월) 지난 첨부파일 일괄 삭제 — 먼저 대상 건수·용량을 보여주고 확인 후 삭제
  const [purgingFiles, setPurgingFiles] = useState(false);
  const [fileTotal, setFileTotal] = useState<{ count: number; bytes: number } | null>(null);
  const loadFileTotal = () => {
    fetch("/api/admin/inquiries/files?preview=1")
      .then(r => r.ok ? r.json() : null)
      .then(d => d && setFileTotal({ count: d.totalCount ?? 0, bytes: d.totalBytes ?? 0 }))
      .catch(() => {});
  };
  const purgeOldFiles = async () => {
    setPurgingFiles(true);
    try {
      const pr = await fetch("/api/admin/inquiries/files?preview=1");
      if (!pr.ok) throw new Error();
      const { count, bytes, totalCount, totalBytes } = await pr.json();
      setFileTotal({ count: totalCount ?? 0, bytes: totalBytes ?? 0 });
      if (!count) { flash(`${RETENTION_MONTHS}개월 지난 첨부파일이 없습니다.`); return; }
      if (!confirm(`${RETENTION_MONTHS}개월이 지난 첨부파일 ${count}개(${fmtSize(bytes)})를 삭제할까요?\n문의 내용은 남고 첨부파일만 삭제되며, 되돌릴 수 없습니다.`)) return;
      const res = await fetch("/api/admin/inquiries/files", { method: "POST" });
      if (!res.ok) throw new Error();
      const d = await res.json().catch(() => ({}));
      flash(`첨부파일 ${d.deleted ?? count}개를 삭제했습니다.`);
      loadInquiries();
      loadFileTotal();
    } catch { flash("첨부파일 삭제에 실패했습니다."); }
    finally { setPurgingFiles(false); }
  };

  const toggleSelect = (id: string) => setSelected(prev => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });

  // 선택 문의 일괄 유형 이동
  const bulkMove = async () => {
    const ids = [...selected];
    if (!ids.length) return;
    if (!confirm(`${ids.length}개 문의를 '${TYPE_LABEL[moveTarget] ?? moveTarget}'(으)로 이동할까요?`)) return;
    setMoving(true);
    const snapshot = inquiries;
    setInquiries(prev => prev.map(q => selected.has(q.id) ? { ...q, type: moveTarget as Inquiry["type"] } : q));
    setSelected(new Set());
    try {
      const res = await fetch("/api/admin/inquiries", {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ids, type: moveTarget }),
      });
      if (!res.ok) throw new Error();
      const d = await res.json().catch(() => ({}));
      flash(`${d.updated ?? ids.length}개를 ${TYPE_LABEL[moveTarget] ?? moveTarget}(으)로 이동했습니다.`);
    } catch { setInquiries(snapshot); flash("이동에 실패했습니다."); }
    finally { setMoving(false); }
  };

  // 선택 문의 일괄 삭제
  const bulkDelete = async () => {
    const ids = [...selected];
    if (!ids.length) return;
    if (!confirm(`${ids.length}개 문의를 삭제할까요? 되돌릴 수 없습니다.`)) return;
    setDeletingBulk(true);
    const snapshot = inquiries;
    setInquiries(prev => prev.filter(q => !selected.has(q.id)));
    setSelected(new Set());
    try {
      const res = await fetch("/api/admin/inquiries", {
        method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ids }),
      });
      if (!res.ok) throw new Error();
      const d = await res.json().catch(() => ({}));
      flash(`${d.deleted ?? ids.length}개를 삭제했습니다.`);
    } catch { setInquiries(snapshot); flash("삭제에 실패했습니다."); }
    finally { setDeletingBulk(false); }
  };

  const wide = useWide();
  const [activeId, setActiveId] = useState<string | null>(null);
  const handlers = { onStatus: changeStatus, onChangeType: changeType, onDelete: deleteInquiry, onSaveReply: saveReply };

  const [panelsRef, panelHeight] = useFillHeight();

  const byType = filter === "all" ? inquiries : inquiries.filter(q => (q.type as string) === filter);
  const byUnanswered = unansweredOnly ? byType.filter(isUnanswered) : byType;
  const kw = search.trim().toLowerCase();
  const filtered = kw
    ? byUnanswered.filter(q => {
        const hay = [q.payload.name, q.payload.manager, q.payload.organization_name, getTitle(q), getBody(q), q.payload.phone].filter(Boolean).join(" ").toLowerCase();
        return hay.includes(kw);
      })
    : byUnanswered;
  const shown = filtered.slice(0, visible);
  // 넓은 화면은 오른쪽이 비지 않게 첫 건을 기본 선택, 좁은 화면은 누른 건만 펼친다.
  const active = filtered.find(q => q.id === activeId) ?? (wide ? filtered[0] : undefined);
  const openInquiry = (id: string) => setActiveId(!wide && activeId === id ? null : id);
  const allFilteredSelected = filtered.length > 0 && filtered.every(q => selected.has(q.id));
  const toggleSelectAll = () => setSelected(allFilteredSelected ? new Set() : new Set(filtered.map(q => q.id)));

  return (
    <div>
      <InquiryTabs actions={!fixedType && (
        <button type="button" onClick={() => setNotifyOpen(true)} aria-haspopup="dialog"
          className="min-h-11 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-600 transition-colors hover:border-slate-400 sm:min-h-8">
          알림 설정
        </button>
      )} />
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <h2 className="sr-only">{fixedType ? "B2B 문의" : "문의 관리"}</h2>
        </div>
        <div className="flex items-center gap-3">
          {toast && <span className="text-sm font-medium text-green-600">{toast}</span>}
        </div>
      </div>

      {/* ── 접수 목록 ── */}
        <div>
          {/* 문의 통계 — 기간 프리셋(왼쪽) + 검색창(오른쪽) + 미답변 건수. 유형별 집계는 아래 필터 버튼에 표기(중복 제거). 영역은 작게 유지. */}
          <div className="mb-3 rounded-xl border border-[var(--admin-line)] bg-white p-2">
            <div className="flex items-center gap-2 flex-wrap">
              <div className="flex items-center gap-0.5 flex-wrap rounded-lg bg-slate-100 p-0.5">
                {([["1m", "1개월"], ["3m", "3개월"], ["all", "전체"], ["custom", "직접선택"]] as const).map(([p, label]) => (
                  <button key={p} onClick={() => setStatsPeriod(p)}
                    aria-pressed={statsPeriod === p} className={`rounded-md px-2.5 py-1 text-[11px] font-semibold ${statsPeriod === p ? "bg-white text-blue-600 shadow-sm" : "text-slate-600 hover:text-slate-900"}`}>
                    {label}
                  </button>
                ))}
                {statsPeriod === "custom" && (
                  <span className="flex items-center gap-1 ml-1">
                    <input type="date" value={statsFrom} onChange={(e) => setStatsFrom(e.target.value)} className="text-[11px] border border-slate-200 rounded px-1.5 py-1" />
                    <span className="text-slate-300 text-[11px]">~</span>
                    <input type="date" value={statsTo} onChange={(e) => setStatsTo(e.target.value)} className="text-[11px] border border-slate-200 rounded px-1.5 py-1" />
                  </span>
                )}
              </div>

              {/* 검색창 — 이 영역(통계 카드)의 오른쪽에 배치 */}
              <div className="relative w-full min-w-[160px] max-w-72 flex-1">
                <svg className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>
                <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={fixedType ? "업체명·담당자·내용·연락처 검색" : "이름·제목·내용·연락처 검색"}
                  className="w-full border border-gray-200 rounded-lg pl-8 pr-7 py-1.5 text-[12px] focus:outline-none focus:border-blue-400" />
                {search && <button onClick={() => setSearch("")} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs">✕</button>}
              </div>

              <button onClick={() => setUnansweredOnly((v) => !v)}
                className={`flex-shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold ${unansweredOnly ? "bg-red-500 text-white" : "bg-red-50 text-red-600 hover:bg-red-100"}`}>
                미답변 {statsUnansweredCount.toLocaleString()}건{unansweredOnly ? " · 해제" : ""}
              </button>
              <div className="ml-auto flex items-center gap-2">
                {fileTotal && <span className="text-xs tabular-nums text-slate-400">첨부 {fileTotal.count.toLocaleString()}개 · {fmtSize(fileTotal.bytes)}</span>}
                <button onClick={purgeOldFiles} disabled={purgingFiles} title={`${RETENTION_MONTHS}개월 지난 첨부파일 삭제`}
                  className="text-xs text-red-500 hover:underline disabled:opacity-50">
                  {purgingFiles ? "확인 중..." : `${RETENTION_MONTHS}개월↑ 첨부 삭제`}
                </button>
                <button onClick={() => { loadInquiries(); loadFileTotal(); }} disabled={loadingList}
                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:border-slate-400 disabled:opacity-50">
                  새로고침
                </button>
              </div>
            </div>
          </div>

          {/* 유형 칩 — '전체'는 접수된 전체 건수, 나머지는 위에서 고른 기간 기준 건수. */}
          {!fixedType && <div className="mb-3 flex flex-wrap items-center gap-2">
            {FILTERS.map(([f, label]) => (
              <button key={f} onClick={() => setFilter(f)} aria-pressed={filter === f}
                className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors ${filter === f ? "border-blue-300 bg-blue-50 font-semibold text-blue-600" : "border-slate-200 bg-white text-slate-600 hover:border-slate-400"}`}>
                {label}<CountBadge value={f === "all" ? inquiries.length : statsTypeCounts[f] ?? 0} active={filter === f} />
              </button>
            ))}
          </div>}

          {/* 선택 이동 바 */}
          {selected.size > 0 && (
            <div className="flex items-center gap-3 my-3 px-4 py-2.5 bg-blue-50 border border-blue-200 rounded-lg flex-wrap">
              <span className="text-sm font-semibold text-blue-800">{selected.size.toLocaleString()}개 선택</span>
              <span className="text-xs text-slate-500">유형 이동</span>
              <select value={moveTarget} onChange={(e) => setMoveTarget(e.target.value)}
                className="text-sm border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white focus:outline-none">
                {MOVE_TYPES.map((t) => <option key={t} value={t}>{TYPE_LABEL[t]}</option>)}
              </select>
              <button onClick={bulkMove} disabled={moving}
                className="px-4 py-1.5 text-sm font-semibold bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50">
                {moving ? "이동 중..." : "이동"}
              </button>
              <button onClick={bulkDelete} disabled={deletingBulk}
                className="px-4 py-1.5 text-sm font-semibold bg-red-500 text-white rounded-lg hover:bg-red-600 disabled:opacity-50">
                {deletingBulk ? "삭제 중..." : "선택 삭제"}
              </button>
              <button onClick={() => setSelected(new Set())} className="ml-auto text-xs text-slate-500 hover:text-slate-700">선택 해제</button>
            </div>
          )}

          {loadingList ? (
            <div className="py-12 text-center text-slate-400 text-sm">불러오는 중...</div>
          ) : filtered.length === 0 ? (
            <div className="py-16 text-center text-slate-400 text-sm bg-white rounded-xl border border-dashed border-slate-200">
              {kw || filter !== "all" ? "조건에 맞는 문의가 없습니다." : "접수된 문의가 없습니다."}
            </div>
          ) : (
            <div ref={panelsRef} style={wide ? { height: panelHeight } : undefined} className={wide ? "grid min-h-[28rem] grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] grid-rows-[minmax(0,1fr)] gap-3" : ""}>
            <div className={`min-w-0 overflow-hidden rounded-xl border border-[var(--admin-line)] bg-white ${wide ? "flex min-h-0 flex-col" : ""}`}>
              <div className={wide ? "min-h-0 flex-1 overflow-auto" : "overflow-x-auto"} tabIndex={0} role="region" aria-label="접수 문의 표">
                <table className="w-full min-w-[560px] table-fixed">
                  <thead className="sticky top-0 z-10 border-b border-[var(--admin-line)] bg-slate-50 text-xs text-slate-600">
                    <tr className="[&>th]:px-2.5 [&>th]:py-2">
                      <th scope="col" className="w-10"><input type="checkbox" checked={allFilteredSelected} onChange={toggleSelectAll} aria-label="검색 결과 전체 선택" /></th>
                      {!fixedType && <th scope="col" className="w-24">유형</th>}
                      <th scope="col" className="w-21">접수일</th>
                      {fixedType && <th scope="col" className="w-36">업체명</th>}
                      <th scope="col" className="w-28">{fixedType ? "담당자" : "이름"}</th>
                      <th scope="col">제목</th>
                      <th scope="col" className="w-22">상태</th>
                    </tr>
                  </thead>
                  <tbody>
                    {shown.map((q) => (
                      <InquiryRow key={q.id} q={q} b2b={!!fixedType} wide={wide} active={active?.id === q.id}
                        selected={selected.has(q.id)} onOpen={openInquiry} onToggleSelect={toggleSelect} {...handlers} />
                    ))}
                  </tbody>
                </table>
              </div>
              {filtered.length > visible && (
                <button onClick={() => setVisible(v => v + 50)}
                  className="w-full py-3 text-sm font-medium text-slate-600 border-t border-slate-100 hover:bg-slate-50">
                  더 보기 ({visible.toLocaleString()} / {filtered.length.toLocaleString()})
                </button>
              )}
            </div>
            {wide && active && (
              <aside aria-label="문의 상세" className="min-h-0 min-w-0 overflow-y-auto rounded-xl border border-[var(--admin-line)] bg-white p-4">
                <InquiryDetail key={active.id} q={active} {...handlers} />
              </aside>
            )}
            </div>
          )}
        </div>

      {/* ── 알림 설정 (팝업) ── */}
      {notifyOpen && (
        <dialog ref={notifyRef} aria-labelledby="notify-title"
          onClose={() => setNotifyOpen(false)}
          onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }}
          className="m-auto max-h-[85vh] w-[calc(100%-2rem)] max-w-2xl overflow-y-auto rounded-xl bg-[var(--admin-canvas,#f4f6fa)] p-0 shadow-xl backdrop:bg-slate-900/40">
          <div className="sticky top-0 z-10 flex items-center gap-3 border-b border-slate-200 bg-white px-5 py-2">
            <h2 id="notify-title" className="mr-auto text-base font-bold text-slate-900">알림 설정</h2>
            <span role="status" className="text-sm font-medium text-green-600">{toast}</span>
            <button type="button" onClick={() => notifyRef.current?.close()}
              className="min-h-11 rounded-lg border border-slate-200 px-3 text-xs font-medium text-slate-600 hover:border-slate-400 sm:min-h-8">닫기</button>
          </div>
          {loadingNotif ? (
            <div className="py-12 text-center text-slate-400 text-sm">불러오는 중...</div>
          ) : (
          <div className="space-y-4 p-4">
            <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-5">
              <h2 className="font-semibold text-gray-800">담당자 이메일 알림</h2>
              <label className="flex items-center gap-2.5 cursor-pointer select-none">
                <input type="checkbox" checked={notif.email_enabled}
                  onChange={e => setNotif(n => ({ ...n, email_enabled: e.target.checked }))}
                  className="w-4 h-4 accent-blue-600" />
                <span className="text-sm font-medium text-gray-700">문의 접수 시 담당자 이메일로 발송</span>
              </label>

              <div>
                <label className="block text-xs font-semibold text-gray-500 mb-1.5">공통 담당자 이메일</label>
                <input type="email" value={notif.manager_email}
                  onChange={e => setNotif(n => ({ ...n, manager_email: e.target.value }))}
                  placeholder="manager@example.com"
                  className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-blue-400" />
                <p className="text-[11px] text-gray-400 mt-1">아래 형태별 담당자를 지정하지 않은 유형은 이 주소로 발송됩니다.</p>
              </div>

              {/* 형태별 담당자 */}
              <div className="space-y-4 border-t border-slate-100 pt-4">
                <p className="text-xs font-semibold text-gray-500">게시판 형태별 담당자 <span className="text-gray-400 font-normal">(유형별로 여러 명 지정 가능)</span></p>
                <div className="grid gap-4 sm:grid-cols-2">
                {NOTIFY_TYPES.map((t) => (
                  <div key={t.key} className="min-w-0">
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-sm font-medium text-gray-700">{t.label}</label>
                      <button onClick={() => addTypeEmail(t.key)} className="text-xs font-semibold text-blue-600 hover:text-blue-800">+ 이메일 추가</button>
                    </div>
                    {notif.emails_by_type[t.key].length === 0 ? (
                      <p className="text-[11px] text-gray-400">미지정 — 공통 담당자에게 발송됩니다.</p>
                    ) : (
                      <div className="space-y-2">
                        {notif.emails_by_type[t.key].map((em, i) => (
                          <div key={i} className="flex gap-2">
                            <input type="email" value={em} onChange={(e) => setTypeEmail(t.key, i, e.target.value)}
                              placeholder="manager@example.com"
                              className="min-w-0 flex-1 border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-blue-400" />
                            <button onClick={() => removeTypeEmail(t.key, i)} title="삭제"
                              className="w-9 flex items-center justify-center rounded-lg border border-red-200 text-red-400 hover:bg-red-50">✕</button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
                </div>
              </div>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
              <h2 className="font-semibold text-gray-800">구글시트 · 이메일 연동 테스트</h2>
              <p className="text-xs text-gray-500 leading-relaxed">
                버튼을 누르면 실제 연동 경로(Apps Script 웹훅)로 <b>테스트 1건</b>을 즉시 전송합니다.
                구글시트에 <b>[테스트]</b> 행이 추가되고(설정 시) 담당자 메일이 도착하면 정상입니다.
              </p>
              <button onClick={testWebhook} disabled={testing}
                className="px-5 py-2.5 border border-slate-300 text-slate-700 text-sm font-semibold rounded-lg hover:bg-slate-50 disabled:opacity-50">
                {testing ? "전송 중..." : "테스트 전송"}
              </button>
              {testResult && (
                <p className={`text-sm mt-1 break-words ${testResult.startsWith("✅") ? "text-green-600" : "text-red-600"}`}>{testResult}</p>
              )}
              <div className="text-[11px] text-gray-400 leading-relaxed border-t border-gray-100 pt-3 mt-1 space-y-0.5">
                <p>· 시트 기록과 이메일 발송은 구글 Apps Script 웹앱 <b>하나</b>로 함께 처리됩니다(별도 메일 서비스 불필요).</p>
                <p>· 설정 방법: 저장소 <span className="font-mono">docs/google-sheet-setup.md</span> 참고 · Vercel 환경변수 <span className="font-mono">GOOGLE_SHEET_WEBHOOK_URL</span> 필요.</p>
              </div>
            </div>
          </div>
          )}
          <div className="sticky bottom-0 flex justify-end gap-2 border-t border-slate-200 bg-white px-5 py-3">
            <button type="button" onClick={() => notifyRef.current?.close()}
              className="min-h-11 rounded-lg border border-slate-200 px-4 text-sm font-medium text-slate-600 hover:border-slate-400 sm:min-h-9">닫기</button>
            <button type="button" onClick={saveNotif} disabled={savingNotif || loadingNotif}
              className="min-h-11 rounded-lg bg-blue-600 px-4 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50 sm:min-h-9">
              {savingNotif ? "저장 중..." : "알림 설정 저장"}
            </button>
          </div>
        </dialog>
      )}
    </div>
  );
}
