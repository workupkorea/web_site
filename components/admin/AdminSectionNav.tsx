"use client";

import { useContext, type ReactNode } from "react";
import Link from "next/link";
import { AdminUIContext } from "../admin-ui-context";

type SectionLink = { label: string; href: string; active: boolean };

export const ADMIN_SECTION_NAV_IN_CONTENT = "-mx-3 -mt-3 mb-3 sm:-mx-5 lg:-mx-6";

export default function AdminSectionNav({
  label = "페이지 메뉴", links, actions, className = "", replace = false, favorites = false,
}: {
  label?: string;
  links: readonly SectionLink[];
  actions?: ReactNode;
  className?: string;
  replace?: boolean;
  favorites?: boolean;
}) {
  const ui = useContext(AdminUIContext);
  return (
    <div className={`flex flex-wrap items-center justify-between gap-x-3 border-b border-[var(--admin-line)] bg-white px-3 sm:px-5 lg:px-6 ${className}`}>
      <nav aria-label={label} className="flex min-w-0 flex-wrap">
        {links.map(({ label, href, active }) => (
          <span key={href} className="inline-flex items-center">
          <Link
            href={href}
            replace={replace}
            scroll={replace ? false : undefined}
            aria-current={active ? "page" : undefined}
            className="inline-flex min-h-11 items-center whitespace-nowrap border-b-2 border-transparent px-3 text-sm font-semibold text-slate-600 hover:text-[var(--admin-accent)] focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[var(--admin-accent)] aria-[current=page]:border-[var(--admin-accent)] aria-[current=page]:text-[var(--admin-accent)] sm:min-h-9"
          >
            {label}
          </Link>
          {favorites && ui && <button type="button" onClick={() => ui.toggleFavorite(href)}
            aria-label={`${label} 즐겨찾기 ${ui.isFavorite(href) ? "해제" : "추가"}`}
            aria-pressed={ui.isFavorite(href)}
            className={`mr-2 inline-flex size-7 items-center justify-center rounded hover:bg-slate-100 ${ui.isFavorite(href) ? "text-amber-500" : "text-slate-400"}`}>
            <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4" fill={ui.isFavorite(href) ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.7">
              <path strokeLinejoin="round" d="m12 3 2.8 5.7 6.3.9-4.55 4.45 1.07 6.28L12 17.36l-5.62 2.97 1.07-6.28L2.9 9.6l6.3-.9Z" />
            </svg>
          </button>}
          </span>
        ))}
      </nav>
      {actions && <div className="py-1">{actions}</div>}
    </div>
  );
}
