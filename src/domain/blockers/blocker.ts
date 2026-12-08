import type { BlockerStatus } from "../types";

export interface Blocker {
  id: string;
  orgId: string;
  projectId: string;
  taskId: string;
  openedBy: string;
  description: string;
  waitingOnPersonId: string | null;
  waitingOnType: string | null;
  status: BlockerStatus;
  openedAt: Date;
  resolvedAt: Date | null;
}

export interface NewBlocker {
  orgId: string;
  projectId: string;
  taskId: string;
  openedBy: string;
  description: string;
  waitingOnPersonId?: string | null;
  waitingOnType?: string | null;
}
