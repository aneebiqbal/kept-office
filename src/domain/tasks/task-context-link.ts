import type { TaskContextLinkKind } from "../types";

export interface TaskContextLink {
  id: string;
  orgId: string;
  taskId: string;
  kind: TaskContextLinkKind;
  targetId: string | null;
  label: string;
  url: string | null;
  createdBy: string | null;
  createdAt: Date;
}

export interface NewTaskContextLink {
  orgId: string;
  taskId: string;
  kind: TaskContextLinkKind;
  targetId?: string | null;
  label: string;
  url?: string | null;
  createdBy?: string | null;
}
