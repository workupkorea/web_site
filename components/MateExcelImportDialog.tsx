"use client";

import { useId, useRef } from "react";
import MateExcelImport from "./MateExcelImport";

const button = "inline-flex min-h-11 items-center justify-center whitespace-nowrap rounded-md border border-slate-300 bg-slate-50 px-3 text-sm font-bold text-slate-800 hover:bg-slate-100 md:min-h-9";

/** 선정 메이트 엑셀 등록을 팝업으로 연다. */
export default function MateExcelImportDialog({ round }: { round: number }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  return (
    <>
      <button type="button" onClick={() => dialog.current?.showModal()} className={button}>엑셀 등록</button>
      <dialog ref={dialog} aria-labelledby={titleId}
        className="m-auto max-h-[90vh] w-[min(56rem,calc(100vw-2rem))] whitespace-normal rounded-lg border border-slate-200 bg-white p-4 text-left text-slate-900 backdrop:bg-slate-900/40">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h3 id={titleId} className="text-base font-black">{round}기 선정 메이트 엑셀 등록</h3>
          <button type="button" onClick={() => dialog.current?.close()} className={button + " bg-white"}>닫기</button>
        </div>
        <MateExcelImport round={round} />
      </dialog>
    </>
  );
}
