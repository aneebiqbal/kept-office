import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}

export function EmptyState({ icon: Icon, title, description, action, className }: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center rounded-xl border border-dashed border-border bg-surface px-8 py-20 text-center animate-fade-in",
        className,
      )}
    >
      <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-surface-muted shadow-sm">
        <Icon className="h-5 w-5 text-text-faint" aria-hidden="true" />
      </div>
      <h3 className="mt-4 text-[14px] font-semibold text-text">{title}</h3>
      {description && (
        <p className="mt-2 max-w-md text-[15px] leading-relaxed text-text-muted">{description}</p>
      )}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
