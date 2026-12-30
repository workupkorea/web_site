"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { setMateInvoicePrinted } from "@/app/admin/mate/activities/actions";

/** 송장 파일을 내려받고, 출력 기록을 남기는 회차면 '출력'으로 표시한다. */
export default function MateInvoiceButton({ round, activity, ids, mark, label, className, onDone }: {
  round: number; activity: number; ids: string[]; mark: boolean; label: string; className: string; onDone?: () => void;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(""), 3000);
    return () => clearTimeout(timer);
  }, [notice]);

  async function download() {
    setBusy(true);
    try {
      const response = await fetch(`/api/admin/mate/invoice?round=${round}&activity=${activity}&ids=${ids.join(",")}`);
      if (!response.ok) {
        const body = await response.json().catch(() => null) as { error?: string } | null;
        window.alert(body?.error ?? "송장 파일을 만들지 못했습니다.");
        return;
      }
      const encoded = response.headers.get("Content-Disposition")?.match(/filename\*=UTF-8''([^;]+)/)?.[1];
      const link = document.createElement("a");
      link.href = URL.createObjectURL(await response.blob());
      link.download = encoded ? decodeURIComponent(encoded) : `mate-${round}-activity-${activity}.xlsx`;
      link.click();
      URL.revokeObjectURL(link.href);
      if (mark) {
        const result = await setMateInvoicePrinted(round, activity, ids, true);
        if (result.error) window.alert(result.error);
        else {
          setNotice(result.success ?? "송장 다운 완료");
          router.refresh();
        }
      } else setNotice("송장 다운 완료");
      onDone?.();
    } catch {
      window.alert("송장 파일을 만들지 못했습니다. 잠시 후 다시 시도해 주세요.");
    } finally {
      setBusy(false);
    }
  }

  return <>
    <button type="button" disabled={busy || !ids.length} onClick={() => void download()} className={className}>
      {busy ? "만드는 중…" : label}
    </button>
    {notice && <p role="status" className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 whitespace-nowrap rounded-md bg-slate-900 px-4 py-2.5 text-sm font-bold text-white shadow-lg">{notice}</p>}
  </>;
}
