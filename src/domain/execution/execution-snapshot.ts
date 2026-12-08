import type { ExecutionState } from "./execution-state";

export interface TaskExecutionSnapshot {
  taskId: string;
  title: string;
  projectId: string;
  projectName: string;
  assigneeId: string;
  assigneeName: string;
  assignedById: string | null;
  assignedByName: string | null;
  assignedAt: string | null;

  seenAt: string | null;
  acknowledgedAt: string | null;
  startedAt: string | null;
  lastUpdateAt: string | null;
  lastUpdateType: string | null;
  lastUpdateText: string | null;

  executionState: ExecutionState;

  blockedSince: string | null;
  waitingOn: string | null;

  qaState: string | null;
  qaAssigneeName: string | null;
  qaUpdatedAt: string | null;

  dueAt: string | null;
  isOverdue: boolean;
  isStale: boolean;

  lastEvidence: string | null;
  lastActivityAt: string | null;

  dayUpdateStatus: "updated" | "pending" | "not_required";

  priority: string;
  canonicalStatus: string;
}

export interface ExecutionOverview {
  totalActive: number;
  moving: number;
  notStarted: number;
  blocked: number;
  inQA: number;
  changesRequested: number;
  needUpdate: number;
  overdue: number;
  unseenUrgent: number;
  unacknowledgedHigh: number;
  stale: number;
}

export interface TeamExecutionSummary {
  personId: string;
  personName: string;
  role: string;
  movingCount: number;
  blockedCount: number;
  inQACount: number;
  overdueCount: number;
  currentFocusTitle: string | null;
  lastMeaningfulUpdateAt: string | null;
  tasksUpdatedToday: number;
  tasksRequiringUpdate: number;
}

export interface TimelineEvent {
  id: string;
  eventType: string;
  label: string;
  actorId: string | null;
  actorName: string | null;
  occurredAt: string;
  payload: Record<string, unknown>;
}
