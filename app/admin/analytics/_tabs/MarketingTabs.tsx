import AdminSectionNav, { ADMIN_SECTION_NAV_IN_CONTENT } from "@/components/admin/AdminSectionNav";

const tabs = [
  { key: "nav", label: "메뉴분석", href: "/admin/analytics?tab=nav" },
  { key: "pixels", label: "픽셀/광고", href: "/admin/analytics?tab=pixels" },
] as const;

export default function MarketingTabs({ active }: { active: (typeof tabs)[number]["key"] }) {
  return (
    <AdminSectionNav
      label="마케팅/분석"
      title="마케팅/분석"
      className={ADMIN_SECTION_NAV_IN_CONTENT}
      links={tabs.map(({ key, label, href }) => ({ label, href, active: key === active, superOnly: true }))}
    />
  );
}
