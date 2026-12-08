import type { ReactNode } from "react";
import {
  Sparkles,
  Inbox,
  FolderKanban,
  LayoutDashboard,
  CalendarDays,
} from "lucide-react";
import { cn } from "@/lib/utils";

type FramePage = "overview" | "weekly-plan" | "today" | "inbox" | "projects";

const NAV: Array<{ id: FramePage; label: string; icon: typeof Sparkles }> = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "weekly-plan", label: "Weekly Plan", icon: CalendarDays },
  { id: "today", label: "Today", icon: Sparkles },
  { id: "inbox", label: "Inbox", icon: Inbox },
  { id: "projects", label: "Projects", icon: FolderKanban },
];

const PAGE_TITLES: Record<FramePage, string> = {
  overview: "Team Overview",
  "weekly-plan": "Weekly Plan",
  today: "Today",
  inbox: "Inbox",
  projects: "Projects",
};

interface ProductFrameProps {
  children: ReactNode;
  /** Which sidebar item is active. */
  page: FramePage;
  /** Org name shown in the sidebar + header. */
  orgName?: string;
  className?: string;
  /** Hide the sidebar entirely (mobile-ish compositions). */
  hideSidebar?: boolean;
  /** Height class for the content area, e.g. "h-[420px]". */
  contentClassName?: string;
}

/**
 * A faithful, simplified rendering of the Kept application window.
 * Pure HTML/CSS — crisp at every resolution, animatable at the element level.
 */
export function ProductFrame({
  children,
  page,
  orgName = "Northbeam Studio",
  className,
  hideSidebar = false,
  contentClassName,
}: ProductFrameProps) {
  return (
    <div
      className={cn(
        "overflow-hidden rounded-xl border border-border bg-surface shadow-xl",
        className,
      )}
    >
      <div className="flex">
        {!hideSidebar && (
          <div className="hidden w-[188px] shrink-0 flex-col border-r border-border-subtle bg-surface sm:flex">
            <div className="flex h-[52px] items-center gap-2.5 border-b border-border-subtle px-4">
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary shadow-sm">
                <span className="text-[11px] font-bold text-primary-foreground">K</span>
              </div>
              <div className="min-w-0">
                <div className="truncate text-[13px] font-semibold tracking-tight text-text">Kept</div>
                <div className="truncate text-[10px] text-text-muted">{orgName}</div>
              </div>
            </div>
            <nav className="flex-1 px-2.5 py-4">
              <p className="mb-2 px-2.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-text-muted">
                Workspace
              </p>
              <ul className="space-y-0.5">
                {NAV.map((item) => {
                  const active = item.id === page;
                  return (
                    <li key={item.id}>
                      <span
                        className={cn(
                          "flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[12.5px] font-medium",
                          active
                            ? "bg-primary-subtle text-primary"
                            : "text-text-secondary",
                        )}
                      >
                        <item.icon className={cn("h-4 w-4", active ? "text-primary" : "text-text-muted")} />
                        {item.label}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </nav>
          </div>
        )}

        <div className="min-w-0 flex-1">
          <div className="flex h-[52px] items-center justify-between border-b border-border-subtle px-5">
            <div className="flex items-center gap-3">
              <div className="flex h-6 w-6 items-center justify-center rounded-md bg-primary sm:hidden">
                <span className="text-[9px] font-bold text-primary-foreground">K</span>
              </div>
              <div>
                <p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-text-muted">
                  {orgName}
                </p>
                <p className="text-[13.5px] font-semibold tracking-tight text-text">
                  {PAGE_TITLES[page]}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-success" aria-hidden="true" />
              <span className="text-[10.5px] font-medium text-text-muted">Live</span>
            </div>
          </div>
          <div className={cn("bg-canvas/60 p-4 sm:p-5", contentClassName)}>{children}</div>
        </div>
      </div>
    </div>
  );
}
