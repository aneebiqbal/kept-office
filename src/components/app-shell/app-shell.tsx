"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ChevronRight, Coffee, LogOut, Menu, type LucideIcon } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { Avatar, Tooltip } from "@/components/kit/badge";
import { Button, IconButton } from "@/components/kit/button";
import { T } from "@/components/kit/layout";
import { useDismissableOverlay } from "@/components/ui/use-focus-trap";
import { useMounted } from "@/components/ui/use-mounted";
import { CommandPalette } from "@/components/command-palette/command-palette";
import { NAV, NAV_GROUPS, ROLE_LABEL, type UserRole } from "@/components/app-shell/nav";

export type { UserRole };

export function KeptMark({ size = 24 }: { size?: number }) {
  return (
    <span
      className="grid shrink-0 place-items-center rounded-md bg-primary font-semibold text-primary-fg"
      style={{ width: size, height: size, fontSize: Math.round(size * 0.5) }}
      aria-hidden="true"
    >
      K
    </span>
  );
}

export function NavItem({
  href,
  label,
  icon: Icon,
  active,
  badge = 0,
  collapsed,
  onClick,
}: {
  href: string;
  label: string;
  icon: LucideIcon;
  active?: boolean;
  badge?: number;
  collapsed?: boolean;
  onClick?: () => void;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      onClick={onClick}
      className={cn(
        "group relative flex w-full items-center rounded-md text-[13.5px] font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
        collapsed ? "h-10 justify-center" : "h-8 gap-2.5 px-2.5",
        active ? "bg-surface-3 text-fg" : "text-fg-muted hover:bg-surface-2 hover:text-fg",
      )}
    >
      <Icon size={16} className={active ? "text-fg" : "text-fg-faint group-hover:text-fg-muted"} />
      {!collapsed && <span className="flex-1 truncate text-left">{label}</span>}
      {badge > 0 &&
        (collapsed ? (
          <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-warning" aria-label={`${badge} items`} />
        ) : (
          <span className="tnum rounded bg-surface-3 px-1.5 text-[11px] leading-[18px] text-fg-muted group-aria-[current=page]:bg-surface">
            {badge}
          </span>
        ))}
      {collapsed && (
        <Tooltip>
          {label}
          {badge > 0 ? ` · ${badge}` : ""}
        </Tooltip>
      )}
    </Link>
  );
}

export interface SidebarProps {
  orgName: string;
  userName: string;
  role: UserRole;
  activeId: string | null;
  badges: Record<string, number>;
  collapsed?: boolean;
  checkedIn?: boolean;
  onBreak?: boolean;
  breakMins?: number;
  onNavigate?: () => void;
  onToggleBreak?: () => void;
  onCheckout?: () => void;
}

export function Sidebar({
  orgName,
  userName,
  role,
  activeId,
  badges,
  collapsed,
  checkedIn,
  onBreak,
  breakMins = 0,
  onNavigate,
  onToggleBreak,
  onCheckout,
}: SidebarProps) {
  const formRef = useRef<HTMLFormElement>(null);
  const visible = NAV.filter((n) => n.roles.includes(role));
  const working = !!checkedIn;

  return (
    <nav
      aria-label="Main"
      className={cn(
        "flex h-full flex-col border-r border-line bg-surface",
        collapsed ? "w-[64px] items-center px-2" : "w-[236px] px-3",
      )}
    >
      <form ref={formRef} action="/api/auth/signout" method="POST" hidden />
      <div className={cn("flex items-center gap-2.5 py-4", collapsed ? "justify-center" : "px-1")}>
        <KeptMark size={26} />
        {!collapsed && (
          <div className="min-w-0">
            <p className="text-[14px] font-semibold leading-4 text-fg">Kept</p>
            <p className="truncate text-xs leading-4 text-fg-faint">{orgName}</p>
          </div>
        )}
      </div>
      <div className={cn("flex w-full min-h-0 flex-1 flex-col gap-4 pb-3", !collapsed && "overflow-y-auto scroll-thin")}>
        {NAV_GROUPS.map((g) => {
          const items = g.ids.map((id) => visible.find((n) => n.id === id)).filter(Boolean);
          if (!items.length) return null;
          return (
            <div key={g.label} className="flex flex-col gap-0.5">
              {!collapsed ? (
                <p className={cn(T.label, "px-2.5 pb-1")}>{g.label}</p>
              ) : (
                <span className="mx-auto mb-1 h-px w-5 bg-line" />
              )}
              {items.map(
                (n) =>
                  n && (
                    <NavItem
                      key={n.id}
                      href={n.href}
                      label={n.label}
                      icon={n.icon}
                      active={activeId === n.id}
                      badge={badges[n.id]}
                      collapsed={collapsed}
                      onClick={onNavigate}
                    />
                  ),
              )}
            </div>
          );
        })}
      </div>
      <div className="flex w-full flex-col gap-2 border-t border-line py-3">
        {working &&
          (onBreak ? (
            collapsed ? (
              <IconButton
                icon={<Coffee size={16} aria-hidden="true" />}
                label={`On break · ${breakMins}m. End break`}
                onClick={onToggleBreak}
                className="!text-warning"
              />
            ) : (
              <div className="flex items-center gap-2 rounded-md bg-warning-soft px-2.5 py-1.5 text-warning">
                <Coffee size={15} aria-hidden="true" />
                <span className="flex-1 text-[13px] font-medium">On break · {breakMins}m</span>
                <button
                  type="button"
                  onClick={onToggleBreak}
                  className="rounded px-1.5 py-0.5 text-xs font-semibold outline-none hover:bg-warning/10 focus-visible:ring-2 focus-visible:ring-ring"
                >
                  End break
                </button>
              </div>
            )
          ) : collapsed ? (
            <div className="flex flex-col items-center gap-1">
              <IconButton
                icon={<Coffee size={16} aria-hidden="true" />}
                label="Take a break"
                onClick={onToggleBreak}
              />
              <IconButton
                icon={<LogOut size={16} aria-hidden="true" />}
                label="Check out"
                onClick={onCheckout}
              />
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-1.5">
              <Button
                size="sm"
                variant="secondary"
                icon={<Coffee size={14} aria-hidden="true" />}
                onClick={onToggleBreak}
                title="Start a break. End it when you're back."
              >
                Break
              </Button>
              <Button
                size="sm"
                variant="secondary"
                icon={<LogOut size={14} aria-hidden="true" />}
                onClick={onCheckout}
                title="Check out for today. Close your day first."
              >
                Check out
              </Button>
            </div>
          ))}
        <div className={cn("flex items-center gap-2.5", collapsed ? "justify-center" : "px-1")}>
          <Avatar name={userName} size={30} />
          {!collapsed && (
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-medium leading-4 text-fg">{userName}</p>
              <p className="truncate text-xs leading-4 text-fg-faint">{ROLE_LABEL[role]}</p>
            </div>
          )}
          {!collapsed && (
            <IconButton
              icon={<LogOut size={14} aria-hidden="true" />}
              label="Sign out"
              size="sm"
              onClick={() => formRef.current?.submit()}
            />
          )}
        </div>
      </div>
    </nav>
  );
}

export function Topbar({
  orgName,
  pageTitle,
  onMenu,
}: {
  orgName: string;
  pageTitle: string;
  onMenu: () => void;
}) {
  return (
    <div className="flex h-12 shrink-0 items-center gap-2 border-b border-line bg-surface/80 px-3 backdrop-blur sm:px-4">
      <span className="md:hidden flex items-center gap-2">
        <IconButton
          icon={<Menu size={18} aria-hidden="true" />}
          label="Open menu"
          size="sm"
          variant="ghost"
          onClick={onMenu}
        />
        <KeptMark size={22} />
      </span>
      <div className="flex min-w-0 flex-1 items-center gap-2 text-[13px]">
        <span className={cn(T.label, "hidden truncate md:inline")}>{orgName}</span>
        <span className="hidden md:inline" aria-hidden="true">
          <ChevronRight size={13} className="text-line-strong" />
        </span>
        <span className="truncate font-medium text-fg">{pageTitle}</span>
      </div>
    </div>
  );
}

function activeNavId(pathname: string): string | null {
  const matches = NAV.filter((n) => pathname === n.href || pathname.startsWith(n.href + "/"));
  return matches.length ? matches[matches.length - 1].id : null;
}

function pageTitle(pathname: string): string {
  if (pathname.startsWith("/projects/new")) return "New project";
  if (pathname.startsWith("/tasks/")) return "Task";
  if (pathname.startsWith("/imports")) return "Imports";
  if (pathname.startsWith("/people/")) return "Person";
  if (pathname.startsWith("/projects/")) return "Project";
  const exact = NAV.find((n) => n.href === pathname);
  return exact?.label ?? "Kept";
}

interface AppShellProps {
  children: React.ReactNode;
  userName: string;
  orgName: string;
  currentUserId: string;
  role: UserRole;
  todayBadge?: number;
  inboxBadge?: number;
  checkedIn?: boolean;
  dayClosed?: boolean;
}

export function AppShell({
  children,
  userName,
  orgName,
  currentUserId: _currentUserId,
  role,
  todayBadge,
  inboxBadge,
  checkedIn,
  dayClosed,
}: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const mounted = useMounted();
  const [drawer, setDrawer] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [breakStart, setBreakStart] = useState<Date | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const drawerRef = useRef<HTMLDivElement>(null);
  useDismissableOverlay(drawerRef, drawer, () => setDrawer(false));

  const fetchBreak = useCallback(async () => {
    if (!checkedIn) {
      setBreakStart(null);
      return;
    }
    try {
      const res = await fetch("/api/break");
      if (res.ok) {
        const data = await res.json();
        setBreakStart(data.activeBreak?.startedAt ? new Date(data.activeBreak.startedAt) : null);
      }
    } catch {
      // ignore
    }
  }, [checkedIn]);

  useEffect(() => {
    fetchBreak();
  }, [fetchBreak]);

  useEffect(() => {
    if (!breakStart) return;
    const id = setInterval(() => setNow(Date.now()), 60000);
    return () => clearInterval(id);
  }, [breakStart]);

  async function toggleBreak() {
    try {
      const res = await fetch("/api/break", { method: breakStart ? "PUT" : "POST" });
      if (res.ok) {
        const data = await res.json();
        setBreakStart(
          breakStart
            ? null
            : data.breakSession?.startedAt
              ? new Date(data.breakSession.startedAt)
              : new Date(),
        );
      } else {
        fetchBreak();
      }
    } catch {
      fetchBreak();
    }
  }

  function checkout() {
    if (!dayClosed) {
      router.push("/today");
      return;
    }
    fetch("/api/check-out", { method: "POST" })
      .then((res) => {
        if (res.ok) {
          setBreakStart(null);
          router.refresh();
        }
      })
      .catch(() => {
        // ignore
      });
  }

  const activeId = activeNavId(pathname);
  const badges: Record<string, number> = { today: todayBadge ?? 0, inbox: inboxBadge ?? 0 };
  const breakMins = breakStart ? Math.max(0, Math.floor((now - breakStart.getTime()) / 60000)) : 0;
  const sidebarProps = {
    orgName,
    userName,
    role,
    activeId,
    badges,
    checkedIn,
    onBreak: !!breakStart,
    breakMins,
    onToggleBreak: toggleBreak,
    onCheckout: checkout,
  };

  return (
    <div className="flex h-screen w-full overflow-hidden bg-canvas text-fg">
      <CommandPalette role={role} open={paletteOpen} onOpenChange={setPaletteOpen} />
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>
      <div className="hidden md:flex lg:hidden">
        <Sidebar {...sidebarProps} collapsed />
      </div>
      <div className="hidden lg:flex">
        <Sidebar {...sidebarProps} collapsed={false} />
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar
          orgName={orgName}
          pageTitle={pageTitle(pathname)}
          onMenu={() => setDrawer(true)}
        />
        <main id="main-content" className="scroll-thin min-h-0 flex-1 overflow-y-auto">
          {children}
        </main>
      </div>
      {mounted && drawer && (
        <div className="fixed inset-0 z-40 flex md:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <div
            className="anim-fade absolute inset-0 bg-overlay/45"
            onClick={() => setDrawer(false)}
            aria-hidden="true"
          />
          <div ref={drawerRef} className="anim-left relative h-full shadow-overlay">
            <Sidebar {...sidebarProps} collapsed={false} onNavigate={() => setDrawer(false)} />
          </div>
        </div>
      )}
    </div>
  );
}
