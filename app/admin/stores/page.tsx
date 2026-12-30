"use client";

import AdminTabs from "@/components/admin/AdminTabs";
import ListTab from "./_tabs/ListTab";
import AnalyticsTab from "./_tabs/AnalyticsTab";

// 스토어 관리 — 매장 목록 / 방문 분석을 탭으로 묶은 통합 페이지
const TABS = [
  { key: "list", label: "매장 목록", Component: ListTab },
  { key: "analytics", label: "방문 분석", Component: AnalyticsTab },
] as const;

export default function AdminStoresPage() {
  return <AdminTabs title="매장 관리" basePath="/admin/stores" tabs={TABS} />;
}
