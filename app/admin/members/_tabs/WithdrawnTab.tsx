"use client";
import { useEffect, useState, useMemo, useCallback } from "react";
import { kstDate } from "@/lib/kst";
import { BTN_DANGER_TEXT, CARD, CHECK, EMPTY, FIELD, Grade, InactiveChips, ROW, TABLE_CARD, THEAD } from "./ui";

interface Member {
  id: number;
  email: string;
  name: string;
  phone?: string;
  grade: string;
  status: "active" | "dormant" | "withdrawn";
  last_login_at?: string;
  withdrawn_at?: string;
  withdrawn_reason?: string;
  created_at: string;
}

function fmtDate(iso?: string) {
  if (!iso) return "-";
  return kstDate(iso);
}

export default function WithdrawnTab() {
  const [members, setMembers]   = useState<Member[]>([]);
  const [loading, setLoading]   = useState(true);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [search, setSearch]     = useState("");
  const [msg, setMsg]           = useState("");
  const [dormantCount, setDormantCount] = useState(0);

  const showMsg = (t: string) => { setMsg(t); setTimeout(() => setMsg(""), 3000); };

  const load = useCallback(async () => {
    setLoading(true);
    const r = await fetch("/api/admin/members");
    const d = await r.json();
    const withdrawn: Member[] = Array.isArray(d) ? d.filter((m: Member) => m.status === "withdrawn") : [];
    withdrawn.sort((a, b) => (b.withdrawn_at ?? "").localeCompare(a.withdrawn_at ?? ""));
    setMembers(withdrawn);
    setDormantCount(Array.isArray(d) ? d.filter((m: Member) => m.status === "dormant").length : 0);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const filtered = useMemo(() => {
    if (!search) return members;
    const q = search.toLowerCase();
    return members.filter(m =>
      m.name.toLowerCase().includes(q) || m.email.toLowerCase().includes(q)
    );
  }, [members, search]);

  const allSel    = filtered.length > 0 && filtered.every(m => selected.has(m.id));
  const toggleAll = () => setSelected(prev => {
    const n = new Set(prev);
    if (allSel) filtered.forEach(m => n.delete(m.id));
    else         filtered.forEach(m => n.add(m.id));
    return n;
  });
  const toggleOne = (id: number) => setSelected(prev => {
    const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n;
  });

  const bulkDelete = async () => {
    if (!selected.size) return;
    if (!confirm(`선택된 ${selected.size}명의 데이터를 완전 삭제하시겠습니까? 복구 불가능합니다.`)) return;
    await Promise.all([...selected].map(id =>
      fetch(`/api/admin/members/${id}`, { method: "DELETE" })
    ));
    showMsg(`${selected.size}명 완전 삭제 완료`);
    setSelected(new Set()); load();
  };

  const restore = async (m: Member) => {
    if (!confirm(`"${m.name}" 회원을 활성 상태로 복원하시겠습니까?`)) return;
    await fetch(`/api/admin/members/${m.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...m, status: "active", withdrawn_at: null }),
    });
    showMsg(`"${m.name}" 복원됐습니다.`); load();
  };

  // 월별 탈퇴 통계
  const monthlyStats = useMemo(() => {
    const map: Record<string, number> = {};
    members.forEach(m => {
      const month = kstDate(m.withdrawn_at ?? m.created_at).slice(0, 7);
      map[month] = (map[month] ?? 0) + 1;
    });
    return Object.entries(map).sort((a, b) => b[0].localeCompare(a[0])).slice(0, 6);
  }, [members]);

  const deleteOne = async (m: Member) => {
    if (!confirm(`"${m.name}" 데이터를 완전 삭제하시겠습니까?`)) return;
    const res = await fetch(`/api/admin/members/${m.id}`, { method: "DELETE" });
    showMsg(res.ok ? "삭제됐습니다." : "삭제에 실패했습니다."); load();
  };
  const chipMembers = [...members, ...Array.from({ length: dormantCount }, () => ({ status: "dormant" }))];

  return (
    <div className="space-y-3">
      <h2 className="sr-only">회원 탈퇴 관리</h2>
      <InactiveChips current="withdrawn" members={chipMembers} />

      {msg && <div role="status" className="rounded-lg border border-green-200 bg-green-50 px-4 py-2 text-sm text-green-700">{msg}</div>}

      <div className={`${CARD} flex flex-wrap items-center gap-2 p-2`}>
        {/* 검색어를 바꾸면 안 보이는 회원이 선택된 채 남지 않도록 선택을 비운다 */}
        <input aria-label="검색어" value={search} onChange={e => { setSearch(e.target.value); setSelected(new Set()); }}
          placeholder="이름·이메일 검색" className={`${FIELD} min-w-[160px] max-w-72 flex-1`} />
        {monthlyStats.length > 0 && (
          <span className="text-xs text-slate-500">
            월별 탈퇴 {monthlyStats.map(([month, count]) => `${month.slice(2).replace("-", ".")} ${count}명`).join(" · ")}
          </span>
        )}
        <div className="ml-auto flex items-center gap-2">
          {selected.size > 0 && <span className="text-xs font-semibold text-slate-700">선택 {selected.size}명</span>}
          <button type="button" onClick={bulkDelete} disabled={!selected.size} className={BTN_DANGER_TEXT}>완전 삭제</button>
        </div>
      </div>

      <p className="text-xs text-slate-500">탈퇴 회원 데이터는 90일 보관 후 삭제를 권장합니다. 완전 삭제하면 복구할 수 없습니다.</p>

      {loading ? (
        <div className={EMPTY}>불러오는 중...</div>
      ) : (
        <div className={TABLE_CARD}>
          <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="탈퇴 회원 표">
            <table className="w-full min-w-[900px] table-fixed">
              <thead className={THEAD}>
                <tr>
                  <th scope="col" className="w-10"><input type="checkbox" checked={allSel} onChange={toggleAll} aria-label="전체 선택" className={CHECK} /></th>
                  <th scope="col" className="w-24">탈퇴일</th>
                  <th scope="col" className="w-28">이름</th>
                  <th scope="col">이메일</th>
                  <th scope="col" className="w-32">연락처</th>
                  <th scope="col" className="w-22">등급</th>
                  <th scope="col" className="w-36">탈퇴 사유</th>
                  <th scope="col" className="w-24">가입일</th>
                  <th scope="col" className="w-28">관리</th>
                </tr>
              </thead>
              <tbody>
                {filtered.length === 0 ? (
                  <tr><td colSpan={9} className={EMPTY}>탈퇴 회원이 없습니다.</td></tr>
                ) : filtered.map(m => (
                  <tr key={m.id} className={`${ROW} ${selected.has(m.id) ? "bg-blue-50" : "hover:bg-slate-50"}`}>
                    <td><input type="checkbox" checked={selected.has(m.id)} onChange={() => toggleOne(m.id)} aria-label={`${m.name} 선택`} className={CHECK} /></td>
                    <td className="whitespace-nowrap tabular-nums text-slate-500">{fmtDate(m.withdrawn_at)}</td>
                    <td className="truncate font-semibold text-slate-800" title={m.name}>{m.name}</td>
                    <td className="truncate text-slate-700" title={m.email}>{m.email}</td>
                    <td className="truncate tabular-nums text-slate-500">{m.phone || "-"}</td>
                    <td className="truncate"><Grade grade={m.grade} /></td>
                    <td className="truncate text-slate-500" title={m.withdrawn_reason ?? ""}>{m.withdrawn_reason || "-"}</td>
                    <td className="whitespace-nowrap tabular-nums text-slate-500">{fmtDate(m.created_at)}</td>
                    <td className="whitespace-nowrap">
                      <button type="button" onClick={() => restore(m)} className="px-1 text-xs font-semibold text-blue-600 hover:underline">복원</button>
                      <button type="button" onClick={() => deleteOne(m)} className={BTN_DANGER_TEXT}>완전삭제</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
