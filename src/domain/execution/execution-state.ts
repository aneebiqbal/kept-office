export type ExecutionState =
  | "ASSIGNED"
  | "SEEN"
  | "ACKNOWLEDGED"
  | "STARTED"
  | "IN_PROGRESS"
  | "BLOCKED"
  | "SUBMITTED"
  | "IN_QA"
  | "CHANGES_REQUESTED"
  | "COMPLETED"
  | "STALE";

export const EXECUTION_STATES: ExecutionState[] = [
  "ASSIGNED",
  "SEEN",
  "ACKNOWLEDGED",
  "STARTED",
  "IN_PROGRESS",
  "BLOCKED",
  "SUBMITTED",
  "IN_QA",
  "CHANGES_REQUESTED",
  "COMPLETED",
  "STALE",
];

export type AttentionReason =
  | "OVERDUE"
  | "BLOCKED"
  | "UNSEEN_URGENT"
  | "UNACKNOWLEDGED_HIGH"
  | "STALE"
  | "QA_CHANGES_REQUESTED"
  | "MISSING_DAILY_UPDATE"
  | "DUE_TODAY_NOT_STARTED";

export interface AttentionItem {
  reason: AttentionReason;
  label: string;
  detail: string;
  taskId: string;
  personId: string;
  personName: string;
  projectName: string;
  taskTitle: string;
}
