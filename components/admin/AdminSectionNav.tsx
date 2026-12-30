"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import SuperBadge from "./SuperBadge";

type SectionLink = { label: string; href: string; active: boolean; superOnly?: boolean };

export const ADMIN_SECTION_NAV_IN_CONTENT = "-mx-3 mb-3 sm:-mx-5 lg:-mx-6";

export default function AdminSectionNav({
  label = "페이지 메뉴", title, links, actions, className = "", replace = false,
}: {
  label?: string;
  title?: string;
  links: readonly SectionLink[];
  actions?: ReactNode;
  className?: string;
  replace?: boolean;
}) {
  return (
    <div className={`flex flex-wrap items-center justify-between gap-x-3 border-b border-[var(--admin-line)] px-3 sm:px-5 lg:px-6 ${className}`}>
      {title && <h1 className="mr-1 whitespace-nowrap text-xl font-bold text-slate-900">{title}</h1>}
      <nav aria-label={label} className={`mr-auto flex min-w-0 flex-wrap ${title ? "self-end" : ""}`}>
        {links.map(({ label, href, active, superOnly }) => (
          <Link
            key={href}
            href={href}
            replace={replace}
            scroll={replace ? false : undefined}
            aria-current={active ? "page" : undefined}
            className="inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap border-b-2 border-transparent px-3 text-sm font-semibold text-slate-600 hover:text-[var(--admin-accent)] focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[var(--admin-accent)] aria-[current=page]:border-[var(--admin-accent)] aria-[current=page]:text-[var(--admin-accent)] sm:min-h-9"
          >
            {label}
            {superOnly && <SuperBadge />}
          </Link>
        ))}
      </nav>
      {actions && <div className="py-1 has-[>:empty]:py-0">{actions}</div>}
    </div>
  );
}
