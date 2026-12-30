"use client";

import { createContext, useContext, type ReactNode } from "react";
import { createPortal } from "react-dom";

// 탭 안의 저장 버튼 등을 탭 줄 오른쪽(AdminTabs)으로 올려 보낸다.
// undefined = AdminTabs 밖(제자리에 그림), null = 자리 준비 전
export const TabActionsSlot = createContext<HTMLElement | null | undefined>(undefined);

export default function TabActions({ children }: { children: ReactNode }) {
  const slot = useContext(TabActionsSlot);
  if (slot === undefined) return <div className="mb-4 flex flex-wrap items-center justify-end gap-2">{children}</div>;
  return slot ? createPortal(children, slot) : null;
}
