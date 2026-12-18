"use client";

import { createContext, useContext, useMemo, useState, type ReactNode } from "react";

type Target = { activity: number; assigned: string[]; label?: string; styles?: string[] };

type Pick = {
  /** 열려 있는 활동 회차. 없으면 인원 추가를 할 수 없다. */
  target: Target | null;
  setTarget: (target: Target | null) => void;
  /** "인원 추가"를 눌러 아래 운영 중 목록에서 고르는 중인지 */
  picking: boolean;
  setPicking: (picking: boolean) => void;
  /** 운영 중 목록에서 체크한 메이트 */
  selected: string[];
  setSelected: (ids: string[]) => void;
  /** 추가를 마친 뒤 목록의 체크를 지우라는 신호 */
  clearSignal: number;
  clear: () => void;
};

const idle: Pick = {
  target: null, setTarget: () => {}, picking: false, setPicking: () => {},
  selected: [], setSelected: () => {}, clearSignal: 0, clear: () => {},
};

const PickContext = createContext<Pick>(idle);

export const useRoundPick = () => useContext(PickContext);

/** 활동 회차 화면의 "인원 추가"와 아래 운영 중 목록이 선택 상태를 함께 쓴다. */
export function MateRoundPickProvider({ children }: { children: ReactNode }) {
  const [target, setTarget] = useState<Target | null>(null);
  const [picking, setPicking] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [clearSignal, setClearSignal] = useState(0);
  const value = useMemo<Pick>(() => ({
    target, setTarget, picking: target !== null && picking, setPicking, selected, setSelected, clearSignal,
    clear: () => setClearSignal((signal) => signal + 1),
  }), [target, picking, selected, clearSignal]);
  return <PickContext.Provider value={value}>{children}</PickContext.Provider>;
}
