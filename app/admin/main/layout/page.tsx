"use client";

import AdminTabs from "@/components/admin/AdminTabs";
import LogoTab from "../_tabs/LogoTab";
import MenuTab from "../_tabs/MenuTab";
import TopbarTab from "../_tabs/TopbarTab";
import FooterTab from "../_tabs/FooterTab";
import StorePageTab from "../../stores/_tabs/PageSettingsTab";
import PartnershipPageTab from "../_tabs/PartnershipPageTab";
import FranchisePageTab from "../_tabs/FranchisePageTab";
import SupportPageTab from "../_tabs/SupportPageTab";
import StoryTab from "../_tabs/StoryTab";

// 사이트 관리 › 레이아웃 — 탭으로 묶은 통합 페이지
const TABS = [
  { key: "logo", label: "로고관리", Component: LogoTab },
  { key: "menu", label: "헤더메뉴", Component: MenuTab },
  { key: "topbar", label: "탑바", Component: TopbarTab },
  { key: "footer", label: "푸터·약관", Component: FooterTab },
  { key: "store-page", label: "매장 찾기 상단", Component: StorePageTab },
  { key: "partnership", label: "가맹·입점 페이지", Component: PartnershipPageTab },
  { key: "franchise", label: "창업안내 페이지", Component: FranchisePageTab },
  { key: "support", label: "고객센터 페이지", Component: SupportPageTab },
  { key: "story", label: "회사 소개", Component: StoryTab },
] as const;

export default function AdminLayoutPage() {
  return <AdminTabs title="레이아웃" basePath="/admin/main/layout" tabs={TABS} />;
}
