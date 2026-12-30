"use client";

import AdminTabs from "@/components/admin/AdminTabs";
import DeployDbTab from "./_tabs/DeployDbTab";
import FixLogTab from "./_tabs/FixLogTab";

// 시스템 관리 — 배포·DB / 오류 수정 내역을 탭으로 묶은 통합 페이지
const TABS = [
  { key: "deploy", label: "배포 · DB", Component: DeployDbTab },
  { key: "fix-log", label: "오류 수정 내역", Component: FixLogTab },
] as const;

export default function AdminSystemPage() {
  return <AdminTabs title="시스템 관리" basePath="/admin/system" tabs={TABS} />;
}
