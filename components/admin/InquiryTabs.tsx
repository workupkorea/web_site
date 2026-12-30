"use client";
import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import AdminSectionNav, { ADMIN_SECTION_NAV_IN_CONTENT } from "./AdminSectionNav";

// "고객 문의" 아래 페이지(문의 관리·B2B)를 하나의 탭 UI로 묶는다.
// 사이드바에는 "문의 관리" 하나만 남기고, 나머지는 이 탭바로 이동한다(실제 페이지/라우트는 그대로 유지).
// 가맹·창업안내·고객센터 페이지 편집은 사이트 관리 › 레이아웃 탭에 있다.

const TOP_TABS = [
  { label: "문의 관리", href: "/admin/inquiries" },
  { label: "B2B", href: "/admin/b2b" },
];

export default function InquiryTabs({ actions }: { actions?: ReactNode }) {
  const pathname = usePathname();

  return (
    <div className="mb-6">
      <AdminSectionNav
        label="고객 문의"
        title="고객 문의"
        actions={actions}
        className={ADMIN_SECTION_NAV_IN_CONTENT}
        links={TOP_TABS.map(({ label, href }) => ({ label, href, active: pathname === href }))}
      />
    </div>
  );
}
