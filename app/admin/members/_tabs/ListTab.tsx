"use client";
import { Fragment, useEffect, useState, useMemo, useCallback } from "react";
import MemberCreateForm from "./MemberCreateForm";
import TempPasswordModal from "@/components/admin/TempPasswordModal";
import InfoTable, { PhoneValue } from "@/components/admin/InfoTable";
import { kstDate, kstDateTime } from "@/lib/kst";
import { useFillHeight, useWide } from "@/components/admin/useMasterDetail";
import { BTN, BTN_DANGER_TEXT, BTN_PRIMARY, CARD, CHECK, EMPTY, FIELD, Grade, ROW, STATUS_LABEL, Segmented, StatusPill, THEAD } from "./ui";

interface Member {
  id: number;
  email: string;
  name: string;
  phone?: string;
  memo?: string;
  grade: string;
  status: "active" | "dormant" | "withdrawn";
  last_login_at?: string;
  withdrawn_at?: string;
  created_at: string;
}

const GRADES   = ["전체", "일반회원", "VIP", "VVIP", "도매회원", "거래처", "점주", "관리자", "S관리자"];
const STATUSES = ["전체", "active", "dormant", "withdrawn"];
type AccessKey = "all" | "today" | "week" | "month" | "never";
const ACCESS_FILTERS: { key: AccessKey; label: string }[] = [
  { key: "all",   label: "전체" },
  { key: "today", label: "오늘 접속" },
  { key: "week",  label: "7일" },
  { key: "month", label: "30일" },
  { key: "never", label: "미접속" },
];

type SortKey = "created_at" | "email" | "name" | "phone" | "grade" | "status" | "last_login_at";
const COLUMNS: { key: SortKey; label: string; width?: string }[] = [
  { key: "created_at",    label: "가입일",    width: "w-24" },
  { key: "name",          label: "이름",      width: "w-28" },
  { key: "email",         label: "이메일" },
  { key: "grade",         label: "등급",      width: "w-24" },
  { key: "last_login_at", label: "최근 접속", width: "w-24" },
  { key: "status",        label: "상태",      width: "w-20" },
];
// 탭 줄 오른쪽 '회원 직접등록' 버튼이 목록에 등록 창을 열라고 알리는 이벤트
const CREATE_EVENT = "admin:member-create";

export function ListActions() {
  return (
    <button type="button" onClick={() => window.dispatchEvent(new Event(CREATE_EVENT))}
      className="min-h-9 rounded-lg bg-blue-600 px-3 text-xs font-semibold text-white hover:bg-blue-700">
      회원 직접등록
    </button>
  );
}

function matchAccess(key: AccessKey, iso?: string) {
  if (key === "all") return true;
  if (key === "never") return !iso;
  if (!iso) return false;
  const days = (Date.now() - new Date(iso).getTime()) / 86400000;
  return key === "today" ? days < 1 : key === "week" ? days < 7 : days < 30;
}

// 접속 경과 표시 (오늘 / N일 전 / N개월 전 …)
function daysSince(iso?: string) {
  if (!iso) return "미접속";
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
  if (days <= 0) return "오늘";
  if (days < 30) return `${days}일 전`;
  if (days < 365) return `${Math.floor(days / 30)}개월 전`;
  return `${Math.floor(days / 365)}년 전`;
}

// ── 회원 상세 (정보 수정 · 비밀번호 · 삭제) ──
function MemberDetail({ member, resetting, onSave, onReset, onDelete }: {
  member: Member;
  resetting: boolean;
  onSave: (m: Member) => Promise<void>;
  onReset: (m: Member) => void;
  onDelete: (m: Member) => void;
}) {
  const [form, setForm] = useState({ ...member });
  const [saving, setSaving] = useState(false);
  const set = (k: keyof Member, v: string) => setForm(p => ({ ...p, [k]: v }));
  const save = async () => { setSaving(true); try { await onSave(form); } finally { setSaving(false); } };
  const input = `${FIELD} mt-1 w-full`;

  return (
    <div className="space-y-3 text-sm">
      <div className="flex items-center justify-between gap-2">
        <StatusPill status={member.status} />
        <span className="text-xs tabular-nums text-slate-400">가입 {kstDateTime(member.created_at)}</span>
      </div>
      <p className="break-words text-base font-bold text-slate-900">{member.name}</p>
      <InfoTable rows={[
        ["이메일", <a key="email" href={`mailto:${member.email}`} className="text-blue-600 hover:underline">{member.email}</a>],
        ["연락처", member.phone ? <PhoneValue key="phone" phone={member.phone} /> : "-"],
        ["최근 접속", <span key="login" className="tabular-nums">{member.last_login_at ? kstDateTime(member.last_login_at) : "미접속"}</span>],
      ]} />

      <div className="grid grid-cols-2 gap-2 border-t border-slate-100 pt-3 text-xs font-semibold text-slate-700">
        <label>이름<input value={form.name} onChange={e => set("name", e.target.value)} className={input} /></label>
        <label>연락처<input type="tel" value={form.phone ?? ""} onChange={e => set("phone", e.target.value)} className={input} /></label>
        <label>등급
          <select value={form.grade} onChange={e => set("grade", e.target.value)} className={input}>
            {GRADES.slice(1).map(g => <option key={g}>{g}</option>)}
          </select>
        </label>
        <label>상태
          <select value={form.status} onChange={e => set("status", e.target.value)} className={input}>
            {STATUSES.slice(1).map(v => <option key={v} value={v}>{STATUS_LABEL[v]}</option>)}
          </select>
        </label>
        <label className="col-span-2">메모
          <textarea value={form.memo ?? ""} onChange={e => set("memo", e.target.value)} rows={4} className={`${input} resize-y text-sm font-normal`} />
        </label>
      </div>

      <div className="flex items-center gap-2">
        <button type="button" onClick={() => onDelete(member)} className={`${BTN_DANGER_TEXT} mr-auto`}>삭제</button>
        <button type="button" onClick={() => onReset(member)} disabled={resetting} className={BTN}>
          {resetting ? "변경 중..." : "비밀번호 초기화"}
        </button>
        <button type="button" onClick={save} disabled={saving} className={BTN_PRIMARY}>{saving ? "저장 중..." : "저장"}</button>
      </div>
    </div>
  );
}

export default function ListTab() {
  const [createOpen, setCreateOpen] = useState(false);
  const [members, setMembers]   = useState<Member[]>([]);
  const [loading, setLoading]   = useState(true);
  const [tableError, setTableError] = useState(false);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [resettingId, setResettingId] = useState<number | null>(null);
  const [tempPasswordResult, setTempPasswordResult] = useState<{ member: Member; tempPassword: string } | null>(null);
  const [msg, setMsg]           = useState("");

  // 검색 필터
  const [searchType, setSearchType] = useState("name");
  const [searchQuery, setSearchQuery] = useState("");
  const [gradeFilter, setGradeFilter]   = useState("전체");
  const [statusFilter, setStatusFilter] = useState("전체");
  const [dateStart, setDateStart] = useState("");
  const [dateEnd, setDateEnd]     = useState("");
  const [accessFilter, setAccessFilter] = useState<AccessKey>("all");
  // 정렬: 기본은 최근 접속이 위로. 헤더를 누르면 같은 열은 방향 전환, 다른 열은 해당 열 기준으로 변경
  const [sortKey, setSortKey] = useState<SortKey>("last_login_at");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [perPage, setPerPage]   = useState(20);
  const [page, setPage]         = useState(1);

  // 일괄 작업
  const [bulkGrade, setBulkGrade]   = useState("일반회원");
  const [bulkStatus, setBulkStatus] = useState("active");

  const showMsg = (t: string) => { setMsg(t); setTimeout(() => setMsg(""), 3000); };

  const load = useCallback(async () => {
    setLoading(true); setTableError(false);
    try {
      const res = await fetch("/api/admin/members");
      if (!res.ok) throw new Error();
      const d = await res.json();
      setMembers(Array.isArray(d) ? d : []);
    } catch { setTableError(true); }
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const open = () => setCreateOpen(true);
    window.addEventListener(CREATE_EVENT, open);
    return () => window.removeEventListener(CREATE_EVENT, open);
  }, []);

  const filtered = useMemo(() => {
    let list = [...members];
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      list = list.filter(m =>
        searchType === "name"  ? m.name.toLowerCase().includes(q) :
        searchType === "email" ? m.email.toLowerCase().includes(q) :
        (m.phone ?? "").toLowerCase().includes(q)
      );
    }
    if (gradeFilter  !== "전체") list = list.filter(m => m.grade === gradeFilter);
    if (statusFilter !== "전체") list = list.filter(m => m.status === statusFilter);
    if (dateStart) list = list.filter(m => kstDate(m.created_at) >= dateStart);
    if (dateEnd)   list = list.filter(m => kstDate(m.created_at) <= dateEnd);
    if (accessFilter !== "all") list = list.filter(m => matchAccess(accessFilter, m.last_login_at));
    list.sort((a, b) => {
      const av = (a[sortKey] ?? "") as string, bv = (b[sortKey] ?? "") as string;
      // 값이 없는 항목(미접속 등)은 방향과 무관하게 항상 아래로
      if (!av && !bv) return 0;
      if (!av) return 1;
      if (!bv) return -1;
      return sortDir === "desc" ? bv.localeCompare(av, "ko") : av.localeCompare(bv, "ko");
    });
    return list;
  }, [members, searchType, searchQuery, gradeFilter, statusFilter, dateStart, dateEnd, accessFilter, sortKey, sortDir]);

  // 접속 현황 집계 (필터와 무관하게 전체 회원 기준)
  const accessCounts = useMemo(() => ({
    today: members.filter(m => matchAccess("today", m.last_login_at)).length,
    week:  members.filter(m => matchAccess("week", m.last_login_at)).length,
    month: members.filter(m => matchAccess("month", m.last_login_at)).length,
    never: members.filter(m => matchAccess("never", m.last_login_at)).length,
  }), [members]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / perPage));
  const paginated  = filtered.slice((page - 1) * perPage, page * perPage);

  const allSel = paginated.length > 0 && paginated.every(m => selected.has(m.id));
  const toggleAll = () => setSelected(prev => {
    const n = new Set(prev);
    if (allSel) paginated.forEach(m => n.delete(m.id));
    else         paginated.forEach(m => n.add(m.id));
    return n;
  });
  const toggleOne = (id: number) => setSelected(prev => {
    const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n;
  });

  const doBulkUpdate = async (updates: Partial<Member>) => {
    if (!selected.size) return;
    const total = selected.size;
    const results = await Promise.allSettled(
      members.filter(m => selected.has(m.id)).map(m =>
        fetch(`/api/admin/members/${m.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...m, ...updates }),
        }).then(r => { if (!r.ok) throw new Error(); })
      )
    );
    const failed = results.filter(r => r.status === "rejected").length;
    showMsg(failed ? `${total - failed}명 완료 · ${failed}명 실패` : `${total}명 일괄 업데이트 완료`);
    setSelected(new Set()); load();
  };

  const doBulkDelete = async () => {
    if (!selected.size) return;
    const total = selected.size;
    if (!confirm(`${total}명을 삭제하시겠습니까?`)) return;
    const results = await Promise.allSettled([...selected].map(id =>
      fetch(`/api/admin/members/${id}`, { method: "DELETE" }).then(r => { if (!r.ok) throw new Error(); })
    ));
    const failed = results.filter(r => r.status === "rejected").length;
    showMsg(failed ? `${total - failed}명 삭제 · ${failed}명 실패` : `${total}명 삭제 완료`);
    setSelected(new Set()); load();
  };

  const saveEdit = async (m: Member) => {
    const res = await fetch(`/api/admin/members/${m.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(m),
    });
    showMsg(res.ok ? "저장됐습니다." : "저장에 실패했습니다.");
    load();
  };

  const deleteOne = async (m: Member) => {
    if (!confirm(`"${m.name}"을 삭제하시겠습니까?`)) return;
    const res = await fetch(`/api/admin/members/${m.id}`, { method: "DELETE" });
    showMsg(res.ok ? "삭제됐습니다." : "삭제에 실패했습니다.");
    setActiveId(null); load();
  };

  const resetPassword = async (m: Member) => {
    if (!confirm(`"${m.name}"(${m.email})의 비밀번호를 변경하시겠습니까?\n변경된 임시 비밀번호는 직접 전달해주셔야 합니다.`)) return;
    setResettingId(m.id);
    try {
      const res = await fetch(`/api/admin/members/${m.id}/reset-password`, { method: "POST" });
      const d = await res.json();
      if (res.ok) setTempPasswordResult({ member: m, tempPassword: d.tempPassword });
      else showMsg(d.error || "비밀번호 변경에 실패했습니다.");
    } catch {
      showMsg("비밀번호 변경에 실패했습니다.");
    }
    setResettingId(null);
  };

  const isFiltered = accessFilter !== "all" || searchQuery || gradeFilter !== "전체" || statusFilter !== "전체" || dateStart || dateEnd;
  const resetFilters = () => {
    setSearchQuery(""); setSearchType("name");
    setGradeFilter("전체"); setStatusFilter("전체");
    setDateStart(""); setDateEnd(""); setAccessFilter("all"); setPage(1);
  };

  // 넓은 화면은 오른쪽이 비지 않게 첫 명을 기본 선택, 좁은 화면은 누른 사람만 펼친다.
  const wide = useWide();
  const [panelsRef, panelHeight] = useFillHeight();
  const [activeId, setActiveId] = useState<number | null>(null);
  const active = paginated.find(m => m.id === activeId) ?? (wide ? paginated[0] : undefined);
  const openMember = (id: number) => setActiveId(!wide && activeId === id ? null : id);
  const detail = active && (
    <MemberDetail key={JSON.stringify(active)} member={active} resetting={resettingId === active.id}
      onSave={saveEdit} onReset={resetPassword} onDelete={deleteOne} />
  );

  const sortBy = (key: SortKey) => {
    if (key === sortKey) setSortDir(d => d === "desc" ? "asc" : "desc");
    else { setSortKey(key); setSortDir(key === "created_at" || key === "last_login_at" ? "desc" : "asc"); }
    setPage(1);
  };
  const pageBtn = `${BTN} px-2.5 py-1`;

  return (
    <div className="space-y-3">
      <h2 className="sr-only">회원 조회</h2>

      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => setCreateOpen(false)}>
          <div className="w-full max-w-xl max-h-[90vh] overflow-y-auto bg-white rounded-2xl p-6 shadow-xl" onClick={e => e.stopPropagation()}>
            <h2 className="text-2xl font-bold text-gray-900">회원 직접등록</h2>
            <p className="text-sm text-gray-400 mt-1 mb-5">관리자가 직접 회원을 등록합니다.</p>
            <MemberCreateForm onCreated={() => { load(); setTimeout(() => setCreateOpen(false), 800); }} onCancel={() => setCreateOpen(false)} />
          </div>
        </div>
      )}

      {msg && <div role="status" className="rounded-lg border border-green-200 bg-green-50 px-4 py-2 text-sm text-green-700">{msg}</div>}
      {!loading && tableError && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm font-semibold text-amber-800">
          members 테이블 미설정. Supabase SQL을 먼저 실행해주세요.
        </div>
      )}

      {/* 필터 한 줄 */}
      <div className={`${CARD} flex flex-wrap items-center gap-2 p-2`}>
        <Segmented label="접속 기간" value={accessFilter}
          options={ACCESS_FILTERS.map(f => [f.key, f.label, f.key === "all" || loading ? undefined : accessCounts[f.key as keyof typeof accessCounts]] as const)}
          onChange={(v) => { setAccessFilter(v); setPage(1); }} />
        <select aria-label="검색 항목" value={searchType} onChange={e => { setSearchType(e.target.value); setPage(1); }} className={FIELD}>
          <option value="name">이름</option>
          <option value="email">이메일</option>
          <option value="phone">연락처</option>
        </select>
        <input aria-label="검색어" value={searchQuery} onChange={e => { setSearchQuery(e.target.value); setPage(1); }}
          placeholder="검색어" className={`${FIELD} min-w-[140px] max-w-60 flex-1`} />
        <select aria-label="등급" value={gradeFilter} onChange={e => { setGradeFilter(e.target.value); setPage(1); }} className={FIELD}>
          {GRADES.map(g => <option key={g} value={g}>{g === "전체" ? "등급 전체" : g}</option>)}
        </select>
        <select aria-label="상태" value={statusFilter} onChange={e => { setStatusFilter(e.target.value); setPage(1); }} className={FIELD}>
          {STATUSES.map(v => <option key={v} value={v}>{v === "전체" ? "상태 전체" : STATUS_LABEL[v]}</option>)}
        </select>
        <span className="flex items-center gap-1 text-xs text-slate-500">
          가입
          <input type="date" aria-label="가입일 시작" value={dateStart} onChange={e => { setDateStart(e.target.value); setPage(1); }} className={FIELD} />
          ~
          <input type="date" aria-label="가입일 끝" value={dateEnd} onChange={e => { setDateEnd(e.target.value); setPage(1); }} className={FIELD} />
        </span>
        {isFiltered && <button type="button" onClick={resetFilters} className="ml-auto text-xs text-slate-500 hover:underline">초기화</button>}
      </div>

      {loading ? (
        <div className={EMPTY}>불러오는 중...</div>
      ) : (
        <div ref={panelsRef} style={wide ? { height: panelHeight } : undefined}
          className={wide ? "grid min-h-[28rem] grid-cols-[minmax(0,1.9fr)_minmax(0,1fr)] grid-rows-[minmax(0,1fr)] gap-3" : ""}>
          <div className={`${CARD} min-w-0 overflow-hidden ${wide ? "flex min-h-0 flex-col" : ""}`}>
            {/* 일괄 작업 바 */}
            <div className="flex flex-wrap items-center gap-2 border-b border-[var(--admin-line)] px-3 py-1.5 text-xs">
              <span className="mr-auto font-semibold text-slate-700">
                {selected.size > 0 ? `선택 ${selected.size}명` : `검색 결과 ${filtered.length.toLocaleString()}명`}
              </span>
              <select aria-label="변경할 등급" value={bulkGrade} onChange={e => setBulkGrade(e.target.value)} className={`${FIELD} py-1`}>
                {GRADES.slice(1).map(g => <option key={g}>{g}</option>)}
              </select>
              <button type="button" onClick={() => doBulkUpdate({ grade: bulkGrade as Member["grade"] })} disabled={!selected.size} className={`${BTN} py-1`}>등급 변경</button>
              <select aria-label="변경할 상태" value={bulkStatus} onChange={e => setBulkStatus(e.target.value)} className={`${FIELD} py-1`}>
                {STATUSES.slice(1).map(v => <option key={v} value={v}>{STATUS_LABEL[v]}</option>)}
              </select>
              <button type="button" onClick={() => doBulkUpdate({ status: bulkStatus as Member["status"] })} disabled={!selected.size} className={`${BTN} py-1`}>상태 변경</button>
              <button type="button" onClick={doBulkDelete} disabled={!selected.size} className={BTN_DANGER_TEXT}>삭제</button>
            </div>

            <div className={wide ? "min-h-0 flex-1 overflow-auto" : "overflow-x-auto"} tabIndex={0} role="region" aria-label="회원 표">
              <table className="w-full min-w-[640px] table-fixed">
                <thead className={`sticky top-0 z-10 ${THEAD}`}>
                  <tr>
                    <th scope="col" className="w-10"><input type="checkbox" checked={allSel} onChange={toggleAll} aria-label="이 페이지 전체 선택" className={CHECK} /></th>
                    {COLUMNS.map(c => {
                      const on = c.key === sortKey;
                      return (
                        <th key={c.key} scope="col" className={c.width} aria-sort={on ? (sortDir === "desc" ? "descending" : "ascending") : undefined}>
                          <button type="button" onClick={() => sortBy(c.key)} className={`hover:text-slate-900 ${on ? "font-bold text-slate-900" : ""}`}>
                            {c.label}{on && <span className="ml-0.5 text-[10px]">{sortDir === "desc" ? "▼" : "▲"}</span>}
                          </button>
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody>
                  {paginated.length === 0 ? (
                    <tr><td colSpan={7} className={EMPTY}>{members.length === 0 ? "등록된 회원이 없습니다." : "검색 조건에 맞는 회원이 없습니다."}</td></tr>
                  ) : paginated.map(m => (
                    <Fragment key={m.id}>
                      <tr onClick={() => openMember(m.id)}
                        className={`${ROW} cursor-pointer hover:bg-slate-50 ${selected.has(m.id) || active?.id === m.id ? "bg-blue-50" : ""}`}>
                        <td onClick={e => e.stopPropagation()}>
                          <input type="checkbox" checked={selected.has(m.id)} onChange={() => toggleOne(m.id)} aria-label={`${m.name} 선택`} className={CHECK} />
                        </td>
                        <td className="whitespace-nowrap tabular-nums text-slate-500">{kstDate(m.created_at).slice(2).replaceAll("-", ".")}</td>
                        <td className="truncate font-semibold text-slate-800" title={m.name}>
                          <button type="button" aria-current={active?.id === m.id ? "true" : undefined} className="max-w-full truncate hover:underline"
                            onClick={e => { e.stopPropagation(); openMember(m.id); }}>{m.name}</button>
                        </td>
                        <td className="truncate text-slate-700" title={m.email}>{m.email}</td>
                        <td className="truncate"><Grade grade={m.grade} /></td>
                        <td className={`whitespace-nowrap ${m.last_login_at ? "text-slate-700" : "text-slate-400"}`}
                          title={m.last_login_at ? kstDateTime(m.last_login_at) : undefined}>{daysSince(m.last_login_at)}</td>
                        <td><StatusPill status={m.status} /></td>
                      </tr>
                      {!wide && active?.id === m.id && (
                        <tr className="border-b border-slate-200"><td colSpan={7} data-align-start className="bg-slate-50/50 px-4 py-3">{detail}</td></tr>
                      )}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>

            {/* 페이지네이션 */}
            <div className="flex flex-wrap items-center justify-center gap-2 border-t border-slate-100 px-3 py-2">
              <button type="button" onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page <= 1} className={pageBtn}>이전</button>
              <span className="text-xs tabular-nums text-slate-600">{page} / {totalPages}</span>
              <button type="button" onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page >= totalPages} className={pageBtn}>다음</button>
              <select aria-label="페이지당 인원" value={perPage} onChange={e => { setPerPage(+e.target.value); setPage(1); }} className={`${FIELD} py-1`}>
                <option value={20}>20명씩</option>
                <option value={50}>50명씩</option>
                <option value={100}>100명씩</option>
              </select>
            </div>
          </div>
          {wide && active && (
            <aside aria-label="회원 상세" className={`${CARD} min-h-0 min-w-0 overflow-y-auto p-4`}>{detail}</aside>
          )}
        </div>
      )}

      {tempPasswordResult && (
        <TempPasswordModal
          member={tempPasswordResult.member}
          tempPassword={tempPasswordResult.tempPassword}
          onClose={() => setTempPasswordResult(null)}
        />
      )}
    </div>
  );
}
