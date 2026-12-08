export type ActivityEventType =
  // Task lifecycle
  | "TASK_CREATED"
  | "TASK_ASSIGNED"
  | "TASK_REASSIGNED"
  | "TASK_UPDATED"
  | "TASK_BLOCKED"
  | "TASK_COMPLETED"
  | "TASK_CANCELLED"
  | "TASK_VIEWED"
  | "TASK_ACKNOWLEDGED"
  | "TASK_STARTED"
  | "TASK_SUBMITTED"
  | "TASK_ESCALATION_TRIGGERED"
  | "TASK_ESCALATION_CHANGED"
  | "TASK_ESCALATION_RESOLVED"
  | "TASK_REMINDER_SENT"
  | "TASK_UPDATE_CREATED"
  | "TASK_UPDATE_EDITED"
  // Weekly planning
  | "WEEKLY_PLAN_CREATED"
  | "WEEKLY_PLAN_PUBLISHED"
  // Project / ownership
  | "PROJECT_CREATED"
  | "PROJECT_TEAM_ASSIGNED"
  // Client communication
  | "CLIENT_MESSAGE_RECEIVED"
  | "CLIENT_MESSAGE_LINKED_TO_TASK"
  | "REPLY_DRAFTED"
  | "CLIENT_REPLY_SENT"
  | "COMMITMENT_CREATED"
  | "COMMITMENT_MET"
  // Accountability
  | "BLOCKER_REPORTED"
  | "BLOCKER_RESOLVED"
  | "DAY_CLOSED"
  | "WORKDAY_CHECKED_IN"
  | "WORKDAY_CLOSED"
  | "WORKDAY_CHECKED_OUT"
  | "WORKDAY_ADMIN_RESOLVED"
  // External
  | "GITHUB_PR_OPENED"
  | "GITHUB_PR_MERGED"
  | "GITHUB_COMMITS_PUSHED"
  // QA
  | "QA_ASSIGNED"
  | "QA_STARTED"
  | "QA_CHANGES_REQUESTED"
  | "QA_RESUBMITTED"
  | "QA_PASSED"
  // Organization / membership
  | "ORG_CREATED"
  | "USER_INVITED"
  | "INVITE_ACCEPTED"
  | "ROLE_CHANGED"
  | "USER_DEACTIVATED"
  | "TEAM_CREATED"
  | "TEAM_LEAD_ASSIGNED"
  | "TEAM_MEMBER_ADDED"
  | "TEAM_MEMBER_REMOVED"
  // Legacy event types (historical rows written before the task redesign)
  | "RESPONSIBILITY_ASSIGNED"
  | "RESPONSIBILITY_COMPLETED"
  | "PROGRESS_REPORTED"
  | "CHECKPOINT_CREATED";

export interface ActivityEvent {
  id: string;
  orgId: string;
  projectId: string | null;
  taskId: string | null;
  actorId: string | null;
  eventType: ActivityEventType;
  payload: Record<string, unknown>;
  occurredAt: Date;
}

export interface NewActivityEvent {
  orgId: string;
  projectId?: string | null;
  taskId?: string | null;
  actorId?: string | null;
  eventType: ActivityEventType;
  payload?: Record<string, unknown>;
  occurredAt?: Date;
}

export interface ExternalEvent {
  id: string;
  orgId: string;
  source: string;
  externalEventId: string;
  externalType: string;
  projectId: string | null;
  rawPayload: Record<string, unknown>;
  normalizedEventId: string | null;
  processed: boolean;
  receivedAt: Date;
}

export interface NewExternalEvent {
  orgId: string;
  source: string;
  externalEventId: string;
  externalType: string;
  projectId?: string | null;
  rawPayload?: Record<string, unknown>;
  normalizedEventId?: string | null;
}

export interface AiRun {
  id: string;
  orgId: string;
  runType: string;
  projectId: string | null;
  promptVersion: string;
  model: string;
  contextSources: string[];
  output: string;
  latencyMs: number | null;
  tokensIn: number | null;
  tokensOut: number | null;
  costUsd: number | null;
  acceptedUnchanged: boolean | null;
  editedOutput: string | null;
  provider: string | null;
  fallbackFrom: string | null;
  status: string | null;
  errorType: string | null;
  createdAt: Date;
}

export interface NewAiRun {
  orgId: string;
  runType: string;
  projectId?: string | null;
  promptVersion?: string;
  model?: string;
  contextSources?: string[];
  output: string;
  latencyMs?: number | null;
  tokensIn?: number | null;
  tokensOut?: number | null;
  costUsd?: number | null;
  acceptedUnchanged?: boolean | null;
  editedOutput?: string | null;
  provider?: string | null;
  fallbackFrom?: string | null;
  status?: string | null;
  errorType?: string | null;
}
