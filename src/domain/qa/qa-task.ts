export type QAStatus = "pending" | "in_progress" | "changes_requested" | "passed" | "cancelled";

export interface QATask {
  id: string;
  orgId: string;
  projectId: string;
  sourceTaskId: string;
  createdBy: string;
  assignedTo: string;
  message: string;
  status: QAStatus;
  reasonNotStarted: string | null;
  deadlineAt: Date | null;
  startedAt: Date | null;
  passedAt: Date | null;
  changesRequestedAt: Date | null;
  completedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface NewQATask {
  orgId: string;
  projectId: string;
  sourceTaskId: string;
  createdBy: string;
  assignedTo: string;
  message: string;
  deadlineAt?: Date | null;
}

export interface QATaskAttachment {
  id: string;
  orgId: string;
  qaTaskId: string;
  uploadedBy: string;
  fileName: string;
  fileSize: number;
  fileType: string;
  storageKey: string;
  description: string | null;
  createdAt: Date;
}

export interface NewQATaskAttachment {
  orgId: string;
  qaTaskId: string;
  uploadedBy: string;
  fileName: string;
  fileSize: number;
  fileType: string;
  storageKey: string;
  description?: string | null;
}
