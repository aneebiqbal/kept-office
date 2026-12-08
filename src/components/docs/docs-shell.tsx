"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";
import { useEffect, useState } from "react";

import { ThemeSwitcher } from "@/components/theme/theme-switcher";
import { DocsSearch, type SearchEntry } from "./search";
import { DocsSidebar, type SidebarGroup } from "./sidebar";

/**
 * The chrome around every documentation page: a sticky header with the search
 * field, the navigation sidebar (permanent on desktop, a drawer on mobile)
 * and the page body.
 */
export function DocsShell({
  groups,
  landing,
  searchEntries,
  children,
}: {
  groups: SidebarGroup[];
  landing: string;
  searchEntries: SearchEntry[];
  children: React.ReactNode;
}) {
  const [navOpen, setNavOpen] = useState(false);
  const pathname = usePathname();

  // Close the drawer whenever the route changes.
  useEffect(() => {
    setNavOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!navOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setNavOpen(false);
    }
    window.addEventListener("keydown", onKeyDown);

    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [navOpen]);

  return (
    <div className="docs-root min-h-screen bg-canvas text-fg">
      <a href="#docs-content" className="skip-link">
        Skip to content
      </a>

      <header className="sticky top-0 z-40 border-b border-line bg-canvas/90 backdrop-blur-md">
        <div className="mx-auto max-w-[1440px] px-4 sm:px-6">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2.5">
            <Link
              href="/"
              className="flex items-center gap-2.5 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span className="grid h-7 w-7 place-items-center rounded-lg bg-primary text-[12px] font-bold text-primary-fg">
                K
              </span>
              <span className="text-[15px] font-semibold tracking-tight">KEPT</span>
            </Link>
            <span aria-hidden="true" className="hidden h-4 w-px bg-line sm:block" />
            <span className="hidden text-[13.5px] font-medium text-fg-muted sm:block">Docs</span>

            <div className="order-3 w-full md:order-2 md:ml-auto md:w-64">
              <DocsSearch entries={searchEntries} />
            </div>

            <div className="order-2 ml-auto flex items-center gap-1.5 md:order-3 md:ml-0">
              <ThemeSwitcher />
              <button
                type="button"
                onClick={() => setNavOpen(true)}
                aria-label="Open documentation navigation"
                aria-expanded={navOpen}
                className="flex h-9 w-9 items-center justify-center rounded-md text-fg-muted transition-colors duration-150 hover:bg-surface-2 hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:hidden"
              >
                <Menu size={18} aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </header>

      <div className="mx-auto flex max-w-[1440px]">
        <aside className="hidden w-[258px] shrink-0 lg:block">
          <div className="scroll-thin sticky top-[57px] max-h-[calc(100vh-57px)] overflow-y-auto py-8 pr-6">
            <DocsSidebar groups={groups} landing={landing} />
          </div>
        </aside>

        <main id="docs-content" className="min-w-0 flex-1">
          {children}
        </main>
      </div>

      {navOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Documentation navigation"
        >
          <div
            className="anim-fade absolute inset-0 bg-overlay/45"
            onClick={() => setNavOpen(false)}
            aria-hidden="true"
          />
          <div className="anim-left absolute inset-y-0 left-0 w-[min(19rem,86vw)] overflow-y-auto border-r border-line bg-surface p-5 shadow-overlay">
            <div className="mb-5 flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-fg-faint">
                Documentation
              </span>
              <button
                type="button"
                onClick={() => setNavOpen(false)}
                aria-label="Close navigation"
                className="flex h-8 w-8 items-center justify-center rounded-md text-fg-muted transition-colors hover:bg-surface-2 hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <X size={17} aria-hidden="true" />
              </button>
            </div>
            <DocsSidebar
              groups={groups}
              landing={landing}
              onNavigate={() => setNavOpen(false)}
            />
          </div>
        </div>
      )}
    </div>
  );
}
