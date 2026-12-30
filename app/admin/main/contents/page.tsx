"use client";

import AdminTabs from "@/components/admin/AdminTabs";
import StreetPeopleTab from "../_tabs/StreetPeopleTab";
import MagazineTab from "../_tabs/MagazineTab";
import PrRoomTab from "../_tabs/PrRoomTab";

// 사이트 관리 › 콘텐츠 — 탭으로 묶은 통합 페이지
const TABS = [
  { key: "people", label: "일하는 사람들", Component: StreetPeopleTab },
  { key: "magazine", label: "캠페인 매거진", Component: MagazineTab },
  { key: "pr-room", label: "공지사항", Component: PrRoomTab },
] as const;

export default function AdminContentsPage() {
  return <AdminTabs title="콘텐츠" basePath="/admin/main/contents" tabs={TABS} stickyNav moved={{ story: "/admin/main/layout?tab=story" }} />;
}
