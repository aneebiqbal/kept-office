"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export interface SidebarGroup {
  title: string;
  items: { title: string; href: string }[];
}

/**
 * Documentation sidebar. The active entry is derived from the current path,
 * so it stays correct on every page without extra plumbing.
 */
export function DocsSidebar({
  groups,
  landing,
  onNavigate,
}: {
  groups: SidebarGroup[];
  landing: string;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();

  function hrefFor(slug: string) {
    return slug === landing ? "/docs" : `/docs/${slug}`;
  }

  function isActive(slug: string) {
    const href = hrefFor(slug);
    if (href === "/docs") return pathname === "/docs" || pathname === "/docs/";
    return pathname === href || pathname.startsWith(`${href}/`);
  }

  return (
    <nav aria-label="Documentation">
      {groups.map((group) => (
        <div key={group.title} className="docs-nav-group">
          <p className="docs-nav-title">{group.title}</p>
          <ul>
            {group.items.map((item) => {
              const active = isActive(item.href);
              return (
                <li key={item.href}>
                  <Link
                    href={hrefFor(item.href)}
                    className="docs-nav-link"
                    data-active={active}
                    aria-current={active ? "page" : undefined}
                    onClick={onNavigate}
                  >
                    {item.title}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}
