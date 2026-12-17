"use client";

import { useState, useTransition } from "react";
import { issueMateParticipantLink, copyMateParticipantShortLink } from "@/app/admin/mate/actions";

const button = "inline-flex min-h-9 items-center rounded-md border border-slate-300 px-3 text-sm font-bold disabled:opacity-50";

export default function MateParticipantLinkControls({ round, id, version, issuedAt, expired, path, detail = false }: {
  round: number; id: string; version: number; firstIssuedAt: string | null; issuedAt: string | null; expired: boolean; path: string | null;
  /** 지원서 상세에서만 재발급 버튼을 보여 준다. 목록은 "발급완료"와 이동만 둔다. */
  detail?: boolean;
}) {
  const [status, setStatus] = useState("");
  const [pending, startTransition] = useTransition();

  async function copy() {
    if (!path) return;
    try {
      const result = await copyMateParticipantShortLink(round, id, version);
      if (result.error || !result.path) { setStatus(result.error ?? "링크 생성에 실패했습니다."); return; }
      await navigator.clipboard.writeText(new URL(result.path, window.location.origin).href);
      setStatus("링크를 복사했습니다.");
    } catch {
      setStatus("링크 복사에 실패했습니다. 다시 시도해 주세요.");
    }
  }

  function issue() {
    if (issuedAt && !window.confirm("재발급하면 기존 링크가 만료됩니다. 새 링크를 발급하시겠습니까?")) return;
    startTransition(async () => {
      try {
        const result = await issueMateParticipantLink(round, id, version, Boolean(issuedAt));
        setStatus(result.error ?? "");
      } catch {
        setStatus("링크 발급 상태를 확인하지 못했습니다. 다시 시도해 주세요.");
      }
    });
  }

  return (
    <div className="flex flex-col items-center gap-0.5">
      <div className="flex items-center gap-1">
        {expired ? <span className="text-xs text-slate-600">활동 종료</span>
          : issuedAt && !detail ? <span className={button + " whitespace-nowrap bg-slate-100 text-slate-500 md:min-h-7 md:px-2 md:text-xs"}>발급완료</span>
          : (!issuedAt || detail) && <button type="button" className={button} disabled={pending} onClick={issue}>
            {pending ? "처리 중…" : issuedAt ? "링크 재발급" : "링크 발급"}
          </button>}
        {!expired && path && !detail && <a href={path} target="_blank" rel="noreferrer" className={button}>이동</a>}
        {!expired && path && <button type="button" onClick={copy} className={button}>복사</button>}
      </div>
      {status && <span role="status" className="break-all text-xs">{status}</span>}
    </div>
  );
}
