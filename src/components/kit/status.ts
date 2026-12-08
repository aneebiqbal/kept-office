import {
  AlertOctagon,
  AlertTriangle,
  ArrowUp,
  Check,
  CheckCircle2,
  Circle,
  Flag,
  MinusCircle,
  TrendingUp,
  type LucideIcon,
} from "lucide-react";

export type Tone = "success" | "warning" | "danger" | "info" | "neutral" | "ink";

export const TONE: Record<
  Tone,
  { soft: string; dot: string; text: string; name: string }
> = {
  success: {
    soft: "bg-success-soft text-success",
    dot: "bg-success",
    text: "text-success",
    name: "Green",
  },
  warning: {
    soft: "bg-warning-soft text-warning",
    dot: "bg-warning",
    text: "text-warning",
    name: "Amber",
  },
  danger: {
    soft: "bg-danger-soft text-danger",
    dot: "bg-danger",
    text: "text-danger",
    name: "Red",
  },
  info: {
    soft: "bg-info-soft text-info",
    dot: "bg-info",
    text: "text-info",
    name: "Blue",
  },
  neutral: {
    soft: "bg-neutral-soft text-fg-muted",
    dot: "bg-neutral",
    text: "text-fg-muted",
    name: "Grey",
  },
  ink: {
    soft: "bg-surface-3 text-fg",
    dot: "bg-fg",
    text: "text-fg",
    name: "Ink",
  },
};

export const TONE_MEANING: Record<Tone, string> = {
  success: "Done, on track, passed, met. Nothing to do.",
  warning:
    "Needs attention soon: missing update, stale, changes requested, high priority.",
  danger: "Stopped or broken: blocked, overdue, missed, urgent.",
  info: "Client-facing or under review: commitments, client messages, work in QA.",
  neutral: "Inactive or not started: planned, no activity, paused, cancelled.",
  ink: "Currently moving. Used for active work that needs no colour.",
};

type StatusEntry = readonly [label: string, tone: Tone, icon?: LucideIcon];

const ICONS = {
  octagon: AlertOctagon,
  alert: AlertTriangle,
  "check-circle": CheckCircle2,
  "minus-circle": MinusCircle,
  trending: TrendingUp,
  "arrow-up": ArrowUp,
  flag: Flag,
  circle: Circle,
  check: Check,
} as const;

type IconName = keyof typeof ICONS;

function s(label: string, tone: Tone, icon?: IconName): StatusEntry {
  return icon ? [label, tone, ICONS[icon]] : [label, tone];
}

/** Every backend status enum, mapped once. Pages never pick colours themselves. */
export const STATUS: Record<string, Record<string, StatusEntry>> = {
  task_status: {
    planned: s("Planned", "neutral"),
    active: s("Active", "ink"),
    blocked: s("Blocked", "danger", "octagon"),
    completed: s("Completed", "success", "check-circle"),
    cancelled: s("Cancelled", "neutral"),
  },
  update_choice: {
    progress: s("Progress", "success", "trending"),
    completed: s("Completed", "success", "check-circle"),
    blocked: s("Blocked", "danger", "octagon"),
    no_activity: s("No activity", "neutral", "minus-circle"),
  },
  task_priority: {
    low: s("Low", "neutral"),
    normal: s("Normal", "neutral"),
    high: s("High", "warning", "arrow-up"),
    urgent: s("Urgent", "danger", "alert"),
  },
  commitment_status: {
    open: s("Open", "info", "flag"),
    met: s("Met", "success", "check-circle"),
    missed: s("Missed", "danger"),
    withdrawn: s("Withdrawn", "neutral"),
  },
  qa_status: {
    pending: s("Needs QA", "warning"),
    in_progress: s("In QA", "info"),
    changes_requested: s("Changes requested", "warning"),
    passed: s("Passed", "success", "check-circle"),
    cancelled: s("Cancelled", "neutral"),
  },
  project_status: {
    active: s("Active", "success"),
    paused: s("Paused", "warning"),
    completed: s("Completed", "neutral"),
    archived: s("Archived", "neutral"),
  },
  import_status: {
    pending: s("Queued", "neutral"),
    processing: s("Processing", "info"),
    ready_for_review: s("Ready for review", "warning"),
    approved: s("Approved", "success"),
    rejected: s("Rejected", "neutral"),
    failed: s("Failed", "danger"),
  },
  reply_draft_status: {
    draft: s("Draft", "neutral"),
    approved: s("Approved", "info"),
    discarded: s("Discarded", "neutral"),
    sent: s("Sent", "success"),
  },
  execution: {
    moving: s("Moving", "ink"),
    not_started: s("Not started", "neutral"),
    blocked: s("Blocked", "danger", "octagon"),
    in_qa: s("In QA", "info"),
    need_update: s("Need update", "warning"),
    overdue: s("Overdue", "danger"),
  },
};

export type StatusDomain = keyof typeof STATUS;
export type { StatusEntry };
