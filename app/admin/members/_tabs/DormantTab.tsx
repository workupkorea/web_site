"use client";
import { useEffect, useState, useMemo, useCallback } from "react";
import TempPasswordModal from "@/components/admin/TempPasswordModal";
import { isDormantCandidate } from "@/lib/member-dormancy";
import { kstDate } from "@/lib/kst";
import { BTN_DANGER_TEXT, BTN_PRIMARY, CARD, CHECK, EMPTY, FIELD, Grade, InactiveChips, ROW, Segmented, StatusPill, TABLE_CARD, THEAD } from "./ui";

interface Member {
  id: number;
  email: string;
  name: string;
  phone?: string;
  grade: string;
  status: "active" | "dormant" | "withdrawn";
  last_login_at?: string;
  created_at: string;
}

function daysSince(iso?: string) {
  if (!iso) return null;
  return Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
}

function fmtDate(iso?: string) {
  if (!iso) return "-";
  return kstDate(iso);
}

export default function DormantTab() {
  const [members, setMembers]   = useState<Member[]>([]);
  const [loading, setLoading]   = useState(true);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [msg, setMsg]           = useState("");
  const [marking, setMarking]   = useState(false);
  const [resettingId, setResettingId] = useState<number | null>(null);
  const [tempPasswordResult, setTempPasswordResult] = useState<{ member: Member; tempPassword: string } | null>(null);

  const showMsg = (t: string) => { setMsg(t); setTimeout(() => setMsg(""), 3000); };

  const load = useCallback(async () => {
    setLoading(true);
    const r = await fetch("/api/admin/members");
    const d = await r.json();
    setMembers(Array.isArray(d) ? d : []);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  // 기본은 휴면 대상(활성이지만 1년 이상 미접속)만 표시. 이미 휴면인 회원은 별도 보기로 전환해 복원한다.
  const [view, setView] = useState<"target" | "dormant">("target");
  const targetCount = useMemo(() => members.filter(m => isDormantCandidate(m)).length, [members]);
  const dormantCount = useMemo(() => members.filter(m => m.status === "dormant").length, [members]);
  const [search, setSearch] = useState("");
  const dormant = useMemo(() => {
    const q = search.trim().toLowerCase();
    return members
      .filter(m => (view === "target" ? isDormantCandidate(m) : m.status === "dormant"))
      .filter(m => !q || [m.name, m.email, m.phone ?? ""].some(v => v.toLowerCase().includes(q)));
  }, [members, view, search]);
  const switchView = (v: "target" | "dormant") => { setView(v); setSelected(new Set()); };

  const allSel   = dormant.length > 0 && dormant.every(m => selected.has(m.id));
  const toggleAll = () => setSelected(prev => {
    const n = new Set(prev);
    if (allSel) dormant.forEach(m => n.delete(m.id));
    else         dormant.forEach(m => n.add(m.id));
    return n;
  });
  const toggleOne = (id: number) => setSelected(prev => {
    const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n;
  });

  // 선택한 휴면 대상 회원만 휴면 처리 (전환은 관리자가 직접 확인 후 실행)
  const markSelectedDormant = async () => {
    const targets = members.filter(m => selected.has(m.id) && isDormantCandidate(m));
    if (!targets.length) return;
    if (!confirm(`선택된 ${targets.length}명을 휴면 처리하시겠습니까?
(해당 회원이 로그인하면 자동으로 활성 복원됩니다.)`)) return;
    setMarking(true);
    const results = await Promise.allSettled(targets.map(m =>
      fetch(`/api/admin/members/${m.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...m, status: "dormant" }),
      }).then(r => { if (!r.ok) throw new Error(); })
    ));
    const failed = results.filter(r => r.status === "rejected").length;
    setMarking(false);
    showMsg(failed ? `${targets.length - failed}명 휴면 처리 · ${failed}명 실패` : `${targets.length}명 휴면 처리됐습니다.`);
    setSelected(new Set()); load();
  };

  const bulkRestore = async () => {
    if (!selected.size) return;
    if (!confirm(`선택된 ${selected.size}명을 활성 상태로 복원하시겠습니까?`)) return;
    await Promise.all([...selected].map(id => {
      const m = members.find(x => x.id === id);
      if (!m) return;
      return fetch(`/api/admin/members/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...m, status: "active" }),
      });
    }));
    showMsg(`${selected.size}명 복원 완료`);
    setSelected(new Set()); load();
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

  const bulkDelete = async () => {
    if (!selected.size) return;
    if (!confirm(`선택된 ${selected.size}명을 삭제하시겠습니까?`)) return;
    await Promise.all([...selected].map(id =>
      fetch(`/api/admin/members/${id}`, { method: "DELETE" })
    ));
    showMsg(`${selected.size}명 삭제 완료`);
    setSelected(new Set()); load();
  };

  const restoreOne = async (m: Member) => {
    const res = await fetch(`/api/admin/members/${m.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...m, status: "active" }),
    });
    showMsg(res.ok ? `"${m.name}" 복원됐습니다.` : "복원에 실패했습니다."); load();
  };
  const deleteOne = async (m: Member) => {
    if (!confirm(`"${m.name}"을 삭제하시겠습니까?`)) return;
    const res = await fetch(`/api/admin/members/${m.id}`, { method: "DELETE" });
    showMsg(res.ok ? "삭제됐습니다." : "삭제에 실패했습니다."); load();
  };

  return (
    <div className="space-y-3">
      <h2 className="sr-only">휴면회원 관리</h2>
      <InactiveChips current="dormant" members={members} />

      {msg && <div role="status" className="rounded-lg border border-green-200 bg-green-50 px-4 py-2 text-sm text-green-700">{msg}</div>}

      <div className={`${CARD} flex flex-wrap items-center gap-2 p-2`}>
        <Segmented label="휴면 보기" value={view} onChange={switchView}
          options={[["target", "휴면 대상", targetCount], ["dormant", "휴면 처리됨", dormantCount]]} />
        {/* 검색어를 바꾸면 안 보이는 회원이 선택된 채 남지 않도록 선택을 비운다 */}
        <input aria-label="검색어" value={search} onChange={e => { setSearch(e.target.value); setSelected(new Set()); }}
          placeholder="이름·이메일·연락처 검색" className={`${FIELD} min-w-[160px] max-w-72 flex-1`} />
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {selected.size > 0 && <span className="text-xs font-semibold text-slate-700">선택 {selected.size}명</span>}
          {view === "target" ? (
            <button type="button" onClick={markSelectedDormant} disabled={!selected.size || marking} className={BTN_PRIMARY}>
              {marking ? "처리 중..." : "휴면 처리"}
            </button>
          ) : (
            <button type="button" onClick={bulkRestore} disabled={!selected.size} className={BTN_PRIMARY}>활성 복원</button>
          )}
          <button type="button" onClick={bulkDelete} disabled={!selected.size} className={BTN_DANGER_TEXT}>삭제</button>
        </div>
      </div>

      <p className="text-xs text-slate-500">
        휴면 대상은 1년 이상 미접속한 활성 회원(관리자 제외)입니다. 자동 전환하지 않으며, 휴면 회원이 로그인하면 활성으로 복원됩니다.
      </p>

      {loading ? (
        <div className={EMPTY}>불러오는 중...</div>
      ) : (
        <div className={TABLE_CARD}>
          <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="휴면 회원 표">
            <table className="w-full min-w-[860px] table-fixed">
              <thead className={THEAD}>
                <tr>
                  <th scope="col" className="w-10"><input type="checkbox" checked={allSel} onChange={toggleAll} aria-label="전체 선택" className={CHECK} /></th>
                  <th scope="col" className="w-28">이름</th>
                  <th scope="col">이메일</th>
                  <th scope="col" className="w-32">연락처</th>
                  <th scope="col" className="w-22">등급</th>
                  <th scope="col" className="w-24">마지막 접속</th>
                  <th scope="col" className="w-24">미접속 일수</th>
                  <th scope="col" className="w-20">상태</th>
                  <th scope="col" className="w-48">관리</th>
                </tr>
              </thead>
              <tbody>
                {dormant.length === 0 ? (
                  <tr><td colSpan={9} className={EMPTY}>{view === "target" ? "휴면 대상 회원이 없습니다." : "휴면 회원이 없습니다."}</td></tr>
                ) : dormant.map(m => {
                  const days = daysSince(m.last_login_at ?? m.created_at);
                  return (
                    <tr key={m.id} className={`${ROW} ${selected.has(m.id) ? "bg-blue-50" : "hover:bg-slate-50"}`}>
                      <td><input type="checkbox" checked={selected.has(m.id)} onChange={() => toggleOne(m.id)} aria-label={`${m.name} 선택`} className={CHECK} /></td>
                      <td className="truncate font-semibold text-slate-800" title={m.name}>{m.name}</td>
                      <td className="truncate text-slate-700" title={m.email}>{m.email}</td>
                      <td className="truncate tabular-nums text-slate-500">{m.phone || "-"}</td>
                      <td className="truncate"><Grade grade={m.grade} /></td>
                      <td className="whitespace-nowrap tabular-nums text-slate-500">{fmtDate(m.last_login_at)}</td>
                      <td className={`whitespace-nowrap font-semibold tabular-nums ${days && days > 730 ? "text-red-500" : "text-slate-600"}`}>{days != null ? `${days}일` : "-"}</td>
                      <td>{m.status === "dormant" ? <StatusPill status="dormant" /> : <StatusPill status="target" label="미접속" />}</td>
                      <td className="whitespace-nowrap">
                        {m.status === "dormant" && <button type="button" onClick={() => restoreOne(m)} className="px-1 text-xs font-semibold text-blue-600 hover:underline">복원</button>}
                        <button type="button" onClick={() => resetPassword(m)} disabled={resettingId === m.id} className="px-1 text-xs text-slate-600 hover:underline disabled:opacity-40">
                          {resettingId === m.id ? "변경 중..." : "비밀번호 초기화"}
                        </button>
                        <button type="button" onClick={() => deleteOne(m)} className={BTN_DANGER_TEXT}>삭제</button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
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
