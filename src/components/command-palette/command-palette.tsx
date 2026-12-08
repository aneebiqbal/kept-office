"use client";

import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Monitor, Moon, Plus, Search, Sun, type LucideIcon } from "lucide-react";
import { useTheme } from "@/components/theme/theme-provider";
import { cn } from "@/lib/utils";
import { Badge, Kbd } from "@/components/kit/badge";
import { T } from "@/components/kit/layout";
import { MANAGER_ROLES, NAV, type UserRole } from "@/components/app-shell/nav";

interface CommandAction {
  id: string;
  label: string;
  icon: LucideIcon;
  group: string;
  current?: boolean;
  run: () => void;
}

interface CommandPaletteProps {
  role: UserRole;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function CommandPalette({ role, open, onOpenChange }: CommandPaletteProps) {
  const [q, setQ] = useState("");
  const [idx, setIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const { theme, setTheme } = useTheme();

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        onOpenChange(!open);
      }
      if (e.key === "Escape" && open) {
        onOpenChange(false);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onOpenChange]);

  useEffect(() => {
    if (open) {
      setQ("");
      setIdx(0);
      const t = setTimeout(() => inputRef.current?.focus(), 10);
      return () => clearTimeout(t);
    }
  }, [open]);

  const items = useMemo<CommandAction[]>(() => {
    const go = NAV.filter((n) => n.roles.includes(role)).map((n) => ({
      id: `goto-${n.id}`,
      label: n.label,
      icon: n.icon,
      group: "Go to",
      run: () => router.push(n.href),
    }));
    const themes: CommandAction[] = (
      [
        ["system", Monitor],
        ["light", Sun],
        ["dark", Moon],
      ] as const
    ).map(([value, icon]) => ({
      id: `theme-${value}`,
      label: `Use ${value} theme`,
      icon,
      group: "Theme",
      current: theme === value,
      run: () => setTheme(value),
    }));
    const actions: CommandAction[] = MANAGER_ROLES.includes(role)
      ? [
          {
            id: "create-project",
            label: "Create project",
            icon: Plus,
            group: "Actions",
            run: () => router.push("/projects/new"),
          },
        ]
      : [];
    return [...actions, ...go, ...themes];
  }, [role, router, setTheme, theme]);

  const filtered = useMemo(() => {
    if (!q.trim()) return items;
    const lower = q.toLowerCase();
    return items.filter((i) => i.label.toLowerCase().includes(lower));
  }, [items, q]);

  if (!open) return null;

  function run(it: CommandAction) {
    it.run();
    onOpenChange(false);
  }

  function onInputKeyDown(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setIdx((i) => Math.min(filtered.length - 1, i + 1));
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      setIdx((i) => Math.max(0, i - 1));
    }
    if (e.key === "Enter" && filtered[idx]) run(filtered[idx]);
  }

  let lastGroup: string | null = null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-center px-4 pt-[12%]"
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
    >
      <div
        className="anim-fade absolute inset-0 bg-overlay/45"
        onClick={() => onOpenChange(false)}
        aria-hidden="true"
      />
      <div className="anim-pop relative h-fit w-full max-w-[520px] overflow-hidden rounded-xl bg-surface shadow-overlay">
        <div className="flex items-center gap-2.5 border-b border-line px-4">
          <Search size={16} className="text-fg-faint" aria-hidden="true" />
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setIdx(0);
            }}
            onKeyDown={onInputKeyDown}
            placeholder="Jump to a page or run a command…"
            className="h-12 flex-1 bg-transparent text-sm text-fg outline-none placeholder:text-fg-faint"
            aria-label="Search commands"
          />
          <Kbd>Esc</Kbd>
        </div>
        <div className="scroll-thin max-h-[320px] overflow-y-auto p-1.5">
          {filtered.length === 0 && (
            <p className="px-3 py-6 text-center text-[13px] text-fg-muted">
              No matches for &ldquo;{q}&rdquo;.
            </p>
          )}
          {filtered.map((it, i) => {
            const head = it.group !== lastGroup;
            lastGroup = it.group;
            return (
              <Fragment key={it.id}>
                {head && <p className={cn(T.label, "px-2.5 pb-1 pt-2.5")}>{it.group}</p>}
                <button
                  type="button"
                  onMouseEnter={() => setIdx(i)}
                  onClick={() => run(it)}
                  className={cn(
                    "flex h-9 w-full items-center gap-2.5 rounded-md px-2.5 text-left text-[13.5px] outline-none",
                    i === idx ? "bg-surface-2 text-fg" : "text-fg-muted",
                  )}
                >
                  <it.icon size={15} aria-hidden="true" />
                  <span className="flex-1">{it.label}</span>
                  {it.current && <Badge tone="neutral">Current</Badge>}
                  {i === idx && <ArrowRight size={14} className="text-fg-faint" aria-hidden="true" />}
                </button>
              </Fragment>
            );
          })}
        </div>
        <div className="flex items-center gap-3 border-t border-line px-4 py-2 text-[11.5px] text-fg-faint">
          <span className="inline-flex items-center gap-1">
            <Kbd>↑</Kbd>
            <Kbd>↓</Kbd> to move
          </span>
          <span className="inline-flex items-center gap-1">
            <Kbd>↵</Kbd> to open
          </span>
        </div>
      </div>
    </div>
  );
}
