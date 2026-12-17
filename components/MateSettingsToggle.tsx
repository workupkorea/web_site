"use client";

import { createContext, useContext, useState, type ReactNode } from "react";

const Toggle = createContext<{ open: boolean; setOpen: (open: boolean) => void; slot: HTMLElement | null; setSlot: (slot: HTMLElement | null) => void }>(
  { open: false, setOpen: () => {}, slot: null, setSlot: () => {} });

/** 설정 폼의 공개·저장 버튼이 회차 바 안에 들어가는 자리 */
export function useMateSettingsSlot() {
  return useContext(Toggle).slot;
}

export function MateSettingsSlot() {
  const { setSlot } = useContext(Toggle);
  return <span ref={setSlot} className="contents" />;
}

/** 회차 바의 "설정" 버튼과 그 아래 설정 폼이 열림 상태를 함께 쓴다. */
export function MateSettingsProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  return <Toggle.Provider value={{ open, setOpen, slot, setSlot }}>{children}</Toggle.Provider>;
}

export function MateSettingsButton() {
  const { open, setOpen } = useContext(Toggle);
  return (
    <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}
      className={`${"inline-flex min-h-9 items-center justify-center rounded-md border border-slate-300 bg-white px-3 text-sm font-bold text-slate-800 hover:bg-slate-50 disabled:opacity-50"} ${open ? "!border-blue-800 !bg-blue-50 !text-blue-900" : ""}`}>
      설정
    </button>
  );
}

export function MateSettingsPanel({ children }: { children: ReactNode }) {
  const { open } = useContext(Toggle);
  return open ? <div className="w-full border-t border-slate-200 pb-4 pt-3">{children}</div> : null;
}
