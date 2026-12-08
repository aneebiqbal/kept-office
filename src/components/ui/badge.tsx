import { cn } from "@/lib/utils";

type BadgeTone = "neutral" | "success" | "warning" | "danger" | "info" | "primary";

interface BadgeProps {
  tone?: BadgeTone;
  children: React.ReactNode;
  className?: string;
  icon?: React.ReactNode;
}

const toneClasses: Record<BadgeTone, string> = {
  neutral: "bg-surface-muted text-text-secondary border-border-subtle",
  success: "bg-success-bg text-success border-success-border",
  warning: "bg-warning-bg text-warning border-warning-border",
  danger: "bg-danger-bg text-danger border-danger-border",
  info: "bg-info-bg text-info border-info-border",
  primary: "bg-primary-subtle text-primary border-transparent",
};

export function Badge({ tone = "neutral", children, className, icon }: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-md px-2 py-[3px] text-[11px] font-medium leading-none border",
        toneClasses[tone],
        className,
      )}
    >
      {icon && <span className="flex-shrink-0">{icon}</span>}
      {children}
    </span>
  );
}

export type TaskStatusValue = "planned" | "active" | "blocked" | "completed" | "cancelled" | "needs_update";
export type ProjectStatusValue = "active" | "paused" | "completed" | "archived";
export type CommitmentBadgeValue = "due_today" | "overdue" | "open" | "met";
export type ExecutionStatusValue =
  | "assigned"
  | "seen"
  | "acknowledged"
  | "started"
  | "in_progress"
  | "blocked"
  | "submitted"
  | "in_qa"
  | "changes_requested"
  | "completed"
  | "stale";

export type GenericStatusValue =
  | TaskStatusValue
  | ProjectStatusValue
  | CommitmentBadgeValue
  | ExecutionStatusValue
  | "connected"
  | "draft"
  | "published"
  | "sent"
  | "inbound"
  | "outbound";

const STATUS_MAP: Record<GenericStatusValue, { label: string; tone: BadgeTone }> = {
  planned: { label: "Planned", tone: "neutral" },
  active: { label: "Active", tone: "info" },
  blocked: { label: "Blocked", tone: "danger" },
  completed: { label: "Completed", tone: "success" },
  cancelled: { label: "Cancelled", tone: "neutral" },
  needs_update: { label: "Needs update", tone: "warning" },
  paused: { label: "Paused", tone: "neutral" },
  archived: { label: "Archived", tone: "neutral" },
  due_today: { label: "Due today", tone: "warning" },
  overdue: { label: "Overdue", tone: "danger" },
  open: { label: "Open", tone: "neutral" },
  met: { label: "Met", tone: "success" },
  connected: { label: "Connected", tone: "success" },
  draft: { label: "Draft", tone: "neutral" },
  published: { label: "Published", tone: "success" },
  sent: { label: "Sent", tone: "info" },
  inbound: { label: "Client", tone: "neutral" },
  outbound: { label: "You", tone: "info" },
  assigned: { label: "Not started", tone: "neutral" },
  seen: { label: "Seen", tone: "neutral" },
  acknowledged: { label: "Acknowledged", tone: "neutral" },
  started: { label: "Started", tone: "info" },
  in_progress: { label: "In progress", tone: "info" },
  submitted: { label: "Submitted", tone: "primary" },
  in_qa: { label: "In QA", tone: "primary" },
  changes_requested: { label: "Changes requested", tone: "danger" },
  stale: { label: "Needs update", tone: "warning" },
};

interface StatusBadgeProps {
  status: GenericStatusValue | string;
  className?: string;
}

export function StatusBadge({ status, className }: StatusBadgeProps) {
  const entry = STATUS_MAP[status as GenericStatusValue];
  if (!entry) {
    return (
      <Badge tone="neutral" className={className}>
        {status}
      </Badge>
    );
  }
  return (
    <Badge tone={entry.tone} className={className}>
      {entry.label}
    </Badge>
  );
}
