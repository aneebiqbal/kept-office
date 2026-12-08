import type { ElementType, ReactNode } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { TONE, type Tone } from "./status";

export function Card({
  children,
  className,
  as: As = "section",
  ...rest
}: {
  children: ReactNode;
  className?: string;
  as?: ElementType;
} & React.HTMLAttributes<HTMLElement>) {
  return (
    <As className={cn("rounded-xl border border-line bg-surface shadow-card", className)} {...rest}>
      {children}
    </As>
  );
}

export function CardHeader({
  title,
  description,
  action,
  className,
}: {
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex items-start justify-between gap-3 px-4 pb-3 pt-4", className)}>
      <div className="min-w-0">
        <h3 className="text-[15px] font-semibold leading-[22px] text-fg">{title}</h3>
        {description && <p className="mt-0.5 text-[13px] leading-[18px] text-fg-muted">{description}</p>}
      </div>
      {action}
    </div>
  );
}

export function Tabs({
  items,
  value,
  onChange,
  className,
}: {
  items: { value: string; label: ReactNode; count?: number }[];
  value: string;
  onChange: (value: string) => void;
  className?: string;
}) {
  return (
    <div role="tablist" className={cn("scroll-thin flex items-center gap-1 overflow-x-auto", className)}>
      {items.map((it) => {
        const active = it.value === value;
        return (
          <button
            key={it.value}
            role="tab"
            aria-selected={active}
            type="button"
            onClick={() => onChange(it.value)}
            className={cn(
              "relative inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 text-[13px] font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
              active ? "text-fg" : "text-fg-muted hover:bg-surface-2 hover:text-fg",
            )}
          >
            {it.label}
            {it.count != null && (
              <span
                className={cn(
                  "tnum rounded px-1.5 text-[11px] leading-[18px]",
                  active ? "bg-primary text-primary-fg" : "bg-surface-3 text-fg-muted",
                )}
              >
                {it.count}
              </span>
            )}
            {active && <span className="absolute -bottom-[9px] left-2 right-2 h-0.5 rounded-full bg-primary" />}
          </button>
        );
      })}
    </div>
  );
}

export function Banner({
  tone = "info",
  icon,
  title,
  children,
  action,
  onDismiss,
  className,
}: {
  tone?: Exclude<Tone, "ink">;
  icon?: ReactNode;
  title?: ReactNode;
  children?: ReactNode;
  action?: ReactNode;
  onDismiss?: () => void;
  className?: string;
}) {
  const t = TONE[tone];
  return (
    <div
      role={tone === "danger" || tone === "warning" ? "alert" : "status"}
      className={cn("flex flex-wrap items-start gap-3 rounded-lg border px-3.5 py-3", t.soft, className)}
      style={{ borderColor: `hsl(var(--${tone}) / 0.25)` }}
    >
      <span className="mt-0.5 shrink-0" aria-hidden="true">
        {icon ?? <span className={cn("block h-2.5 w-2.5 rounded-full", t.dot)} />}
      </span>
      <div className="min-w-0 flex-1 basis-56">
        {title && <p className="text-[13.5px] font-semibold">{title}</p>}
        {children && <div className="mt-0.5 text-[13px] leading-[18px] text-fg-muted">{children}</div>}
      </div>
      {action && <div className="flex items-center gap-2">{action}</div>}
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss"
          className="grid h-8 w-8 place-items-center rounded-md text-fg-muted outline-none hover:bg-surface-2 hover:text-fg focus-visible:ring-2 focus-visible:ring-ring"
        >
          <X size={14} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: {
  icon?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center px-6 py-10 text-center", className)}>
      <span className="grid h-10 w-10 place-items-center rounded-full bg-surface-2 text-fg-muted ring-1 ring-line">
        {icon}
      </span>
      <p className="mt-3 text-sm font-semibold text-fg">{title}</p>
      {description && <p className="mt-1 max-w-[320px] text-[13px] leading-[18px] text-fg-muted">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Progress({
  value,
  max,
  tone = "ink",
  className,
  label,
}: {
  value: number;
  max: number;
  tone?: Tone;
  className?: string;
  label?: string;
}) {
  const pct = max ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <div
      className={cn("h-1.5 w-full overflow-hidden rounded-full bg-surface-3", className)}
      role="progressbar"
      aria-valuenow={value}
      aria-valuemax={max}
      aria-label={label}
    >
      <div className={cn("h-full rounded-full transition-[width] duration-300", TONE[tone].dot)} style={{ width: pct + "%" }} />
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <span className={cn("block animate-pulse rounded-md bg-surface-3", className)} aria-hidden="true" />;
}
