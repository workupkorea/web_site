"use client";

import { Suspense, useEffect, useState, type ComponentType, type ReactNode } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import AdminSectionNav, { ADMIN_SECTION_NAV_IN_CONTENT } from "./AdminSectionNav";
import { useAdminUI } from "@/components/admin-ui-context";
import { TabActionsSlot } from "./TabActions";

export interface AdminTab {
  key: string;
  label: string;
  Component: ComponentType;
  /** true면 S관리자에게만 탭을 보여준다 */
  superOnly?: boolean;
  /** 탭 줄 오른쪽 끝에 보여줄 버튼 등 (이 탭이 선택됐을 때만) */
  Actions?: ComponentType;
}

/** stickyNav: 긴 화면에서도 저장 버튼이 보이도록 탭 줄을 위에 붙여 둔다 */
type Props = { title: string; basePath: string; tabs: readonly AdminTab[]; children?: ReactNode; stickyNav?: boolean; moved?: Record<string, string> };

// 한 페이지 안에서 ?tab=키 로 전환하는 관리자 공용 탭
function Inner({ title, basePath, tabs: allTabs, children, stickyNav, moved }: Props) {
  const [slot, setSlot] = useState<HTMLDivElement | null>(null);
  const { superAdmin } = useAdminUI();
  const tabs = allTabs.filter((t) => !t.superOnly || superAdmin);
  const params = useSearchParams();
  const active = tabs.find((t) => t.key === params.get("tab")) ?? tabs[0];
  const Active = active.Component;
  const Actions = active.Actions;
  // 다른 메뉴로 옮긴 탭의 예전 주소(즐겨찾기 등)는 새 주소로 보낸다
  const router = useRouter();
  const movedTo = moved?.[params.get("tab") ?? ""];
  useEffect(() => {
    if (movedTo) router.replace(movedTo);
  }, [movedTo, router]);
  if (movedTo) return null;

  return (
    <TabActionsSlot.Provider value={slot}>
      <AdminSectionNav
        className={`${ADMIN_SECTION_NAV_IN_CONTENT} ${stickyNav ? "bg-[var(--admin-canvas)] lg:sticky lg:top-0 lg:z-30" : ""}`}
        title={title}
        links={tabs.map(({ key, label, superOnly }) => ({ label, superOnly, href: `${basePath}?tab=${key}`, active: key === active.key }))}
        actions={<div ref={setSlot} className="flex flex-wrap items-center justify-end gap-2 empty:hidden">{Actions && <Actions />}</div>}
        replace
      />
      {children}
      <Active />
    </TabActionsSlot.Provider>
  );
}

export default function AdminTabs(props: Props) {
  return (
    <Suspense fallback={null}>
      <Inner {...props} />
    </Suspense>
  );
}
