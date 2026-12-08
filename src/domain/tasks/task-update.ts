import type { UpdateChoice } from "../types";

export type { UpdateChoice };

export interface TaskUpdate {
  id: string;
  orgId: string;
  taskId: string;
  personId: string;
  workDate: string;
  choice: UpdateChoice;
  note: string | null;
  waitingOnType?: string | null;
  waitingOnPersonId?: string | null;
  aiSuggested: boolean;
  createdAt: Date;
  editedAt?: Date | null;
}

export interface NewTaskUpdate {
  orgId: string;
  taskId: string;
  personId: string;
  workDate: string;
  choice: UpdateChoice;
  note?: string | null;
  waitingOnType?: string | null;
  waitingOnPersonId?: string | null;
  aiSuggested?: boolean;
}
