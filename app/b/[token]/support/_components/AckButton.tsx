"use client";
import { useState } from "react";

// 지급완료 확인 — 누르면 출고패스 배너가 사라진다. 관리자 미리보기에서는 동작하지 않는다.
export default function AckButton({ token, preview }: { token: string; preview: boolean }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const ack = async () => {
    if (preview) { setError("미리보기에서는 확인 처리되지 않습니다."); return; }
    setBusy(true); setError("");
    const res = await fetch(`/api/pass/${token}/support/ack`, { method: "POST" });
    if (res.ok) { window.location.href = `/b/${token}`; return; }
    const d = await res.json().catch(() => ({}));
    setError(d.error ?? "확인 처리에 실패했습니다.");
    setBusy(false);
  };
  return (
    <div className="mt-4">
      <button type="button" onClick={ack} disabled={busy}
        className="w-full min-h-[48px] rounded-xl bg-[#E5541B] text-[15px] font-bold text-white hover:bg-[#cf4a16] disabled:opacity-50">
        {busy ? "처리 중..." : "지급완료 확인했어요"}
      </button>
      <p className="mt-1.5 text-center text-[11.5px] text-gray-400">확인하면 출고패스 화면의 공지 배너가 사라집니다.</p>
      {error && <p role="alert" className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-[13px] font-semibold text-red-600">{error}</p>}
    </div>
  );
}
