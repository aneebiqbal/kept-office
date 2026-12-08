import type { TaskPriority, TaskSource, TaskStatus, TaskType } from "../types";

export interface TaskChecklistItem {
  id: string;
  text: string;
  done: boolean;
}

export interface Task {
  id: string;
  orgId: string;
  projectId: string;
  assignedTo: string;
  createdBy: string | null;
  type: TaskType;
  title: string;
  context: string | null;
  priority: TaskPriority;
  requiresDailyUpdate: boolean;
  source: TaskSource;
  /** ISO date (YYYY-MM-DD) of the week start (Sunday) this task is planned for. Null = unbinned live work. */
  plannedWeek: string | null;
  startDate: string | null;
  dueDate: string | null;
  checklist: TaskChecklistItem[];
  timeEstimate?: number | null;
  timeSpent?: number;
  seenAt?: Date | null;
  acknowledgedAt?: Date | null;
  startedAt?: Date | null;
  submittedAt?: Date | null;
  acknowledgementRequired?: boolean;
  createdAt: Date;
  updatedAt: Date;
  completedAt: Date | null;
}

export interface NewTask {
  orgId: string;
  projectId: string;
  assignedTo: string;
  createdBy?: string | null;
  type: TaskType;
  title: string;
  context?: string | null;
  priority?: TaskPriority;
  requiresDailyUpdate?: boolean;
  source?: TaskSource;
  plannedWeek?: string | null;
  startDate?: string | null;
  dueDate?: string | null;
  checklist?: TaskChecklistItem[];
  timeEstimate?: number | null;
  timeSpent?: number;
  acknowledgementRequired?: boolean;
  seenAt?: Date | null;
  acknowledgedAt?: Date | null;
  startedAt?: Date | null;
  submittedAt?: Date | null;
  completedAt?: Date | null;
}

export interface TaskAttachment {
  id: string;
  orgId: string;
  taskId: string;
  uploadedBy: string;
  fileName: string;
  fileSize: number;
  fileType: string;
  storageKey: string;
  description: string | null;
  createdAt: Date;
}

export interface TaskState {
  taskId: string;
  orgId: string;
  status: TaskStatus;
  lastUpdateAt: string | null;
  lastUpdateNote: string | null;
  openBlockerId: string | null;
  updatedAt: Date;
}

export interface NewTaskState {
  taskId: string;
  orgId: string;
  status?: TaskStatus;
  lastUpdateAt?: string | null;
  lastUpdateNote?: string | null;
  openBlockerId?: string | null;
}

export const TASK_STATUSES: TaskStatus[] = [
  "planned", "active", "blocked", "completed", "cancelled",
];

export const TASK_TYPES: TaskType[] = [
  "project", "feature", "support", "bug", "investigation", "maintenance", "recurring",
];

export const TASK_SOURCES: TaskSource[] = [
  "manual", "client_message", "weekly_plan", "ai_suggestion", "import",
];
