import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { TONE, STATUS, type Tone, type StatusDomain } from "./status";

export function Badge({
  tone = "neutral",
  icon,
  dot,
  children,
  variant = "soft",
  className,
}: {
  tone?: Tone;
  icon?: ReactNode;
  dot?: boolean;
  children: ReactNode;
  variant?: "soft" | "outline";
  className?: string;
}) {
  const t = TONE[tone];
  return (
    <span
      className={cn(
        "inline-flex h-[22px] items-center gap-1 whitespace-nowrap rounded-[6px] px-2 text-xs font-medium leading-none",
        variant === "soft"
          ? t.soft
          : cn("border border-line bg-surface", t.text),
        className,
      )}
    >
      {dot && <span className={cn("h-1.5 w-1.5 rounded-full", t.dot)} />}
      {icon}
      {children}
    </span>
  );
}

export function StatusBadge({
  domain,
  value,
  className,
}: {
  domain: StatusDomain;
  value: string;
  className?: string;
}) {
  const entry = STATUS[domain]?.[value];
  if (!entry) return null;
  const [label, tone, Icon] = entry;
  return (
    <Badge
      tone={tone}
      icon={Icon ? <Icon size={12} strokeWidth={2} aria-hidden="true" /> : undefined}
      dot={!Icon}
      className={className}
    >
      {label}
    </Badge>
  );
}

export function Avatar({
  name,
  size = 28,
  className,
}: {
  name: string;
  size?: number;
  className?: string;
}) {
  const initials = name
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("");
  return (
    <span
      className={cn(
        "inline-grid shrink-0 place-items-center rounded-full bg-surface-3 font-medium text-fg ring-1 ring-line",
        className,
      )}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.38) }}
      aria-hidden="true"
    >
      {initials}
    </span>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="inline-flex h-5 min-w-[20px] items-center justify-center rounded border border-line bg-surface-2 px-1 font-mono text-[11px] text-fg-muted">
      {children}
    </kbd>
  );
}

export function Tooltip({
  children,
  side = "right",
}: {
  children: ReactNode;
  side?: "right" | "bottom";
}) {
  return (
    <span
      role="tooltip"
      className={cn(
        "pointer-events-none absolute z-30 whitespace-nowrap rounded-md bg-primary px-2 py-1 text-xs font-medium text-primary-fg opacity-0 shadow-overlay transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100",
        side === "right"
          ? "left-full top-1/2 ml-2 -translate-y-1/2"
          : "bottom-full left-1/2 mb-2 -translate-x-1/2",
      )}
    >
      {children}
    </span>
  );
}
