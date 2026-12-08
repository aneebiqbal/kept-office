import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { TONE } from "./status";
import { Card } from "./card";

export const T = {
  pageTitle: "text-[22px] leading-7 font-semibold tracking-[-0.015em] text-fg",
  sectionTitle: "text-[15px] leading-[22px] font-semibold text-fg",
  body: "text-sm leading-5 text-fg",
  small: "text-[13px] leading-[18px] text-fg-muted",
  caption: "text-xs leading-4 text-fg-faint",
  label: "text-[11px] leading-4 font-medium uppercase tracking-[0.07em] text-fg-faint",
  mono: "font-mono text-xs",
};

export function PageHeader({
  title,
  description,
  actions,
  eyebrow,
  className,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  eyebrow?: ReactNode;
  className?: string;
}) {
  return (
    <header className={cn("flex flex-col gap-4 md:flex-row md:items-end md:justify-between", className)}>
      <div className="min-w-0">
        {eyebrow && <p className={cn(T.label, "mb-1.5")}>{eyebrow}</p>}
        <h1 className={T.pageTitle}>{title}</h1>
        {description && <p className="mt-1 max-w-[62ch] text-sm leading-5 text-fg-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

export function MetaRow({
  items,
}: {
  items: ({ icon?: ReactNode; text: ReactNode; className?: string } | null | false | undefined)[];
}) {
  const valid = items.filter(Boolean) as { icon?: ReactNode; text: ReactNode; className?: string }[];
  return (
    <div className="flex flex-wrap items-center text-[12.5px] leading-[18px] text-fg-muted">
      {valid.map((it, i) => (
        <span key={i} className="inline-flex items-center gap-1">
          {i > 0 && (
            <span className="mx-2 text-line-strong" aria-hidden="true">
              ·
            </span>
          )}
          {it.icon}
          {it.text}
        </span>
      ))}
    </div>
  );
}

export function SnapshotStrip({
  items,
  className,
}: {
  items: {
    key: string;
    label: ReactNode;
    value: number | string;
    tone?: keyof typeof TONE;
    hint?: string;
  }[];
  className?: string;
}) {
  return (
    <Card className={cn("overflow-hidden", className)}>
      <dl className="grid grid-cols-2 gap-px bg-line md:grid-cols-4 xl:grid-cols-[repeat(auto-fit,minmax(0,1fr))]">
        {items.map((s) => (
          <div key={s.key} className="bg-surface px-4 py-3.5" title={s.hint || undefined}>
            <dt className="flex items-center gap-1.5 text-xs font-medium text-fg-muted">
              {s.tone && <span className={cn("h-1.5 w-1.5 rounded-full", TONE[s.tone].dot)} />}
              {s.label}
            </dt>
            <dd
              className={cn(
                "tnum mt-1 text-[24px] font-semibold leading-7 tracking-[-0.01em]",
                s.tone && (s.tone === "danger" || s.tone === "warning") && Number(s.value) > 0
                  ? TONE[s.tone].text
                  : "text-fg",
              )}
            >
              {s.value}
            </dd>
            {s.hint && <p className="mt-0.5 text-[11.5px] leading-4 text-fg-faint">{s.hint}</p>}
          </div>
        ))}
      </dl>
    </Card>
  );
}

/**
 * Page layout helpers. The prototype switched on ViewportCtx; here the same
 * layouts come from Tailwind breakpoints: mobile default, tablet md, desktop lg.
 */
export const STACK = "flex min-w-0 flex-col gap-5 [&>*:last-child]:flex-1";

export function colsClass(aside: string) {
  return cn("flex min-w-0 flex-col gap-5", `lg:grid lg:gap-5 lg:grid-cols-[minmax(0,1fr)_${aside}]`);
}

export function asideClass(sticky = true) {
  return cn(
    "flex min-w-0 flex-col gap-5",
    sticky ? "lg:self-start lg:sticky lg:top-6" : "[&>*:last-child]:flex-1",
  );
}
