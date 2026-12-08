import type { CommitmentStatus } from "../types";

export interface Commitment {
  id: string;
  orgId: string;
  projectId: string;
  taskId: string | null;
  ownerId: string;
  text: string;
  dueAt: Date | null;
  sourceMessageId: string | null;
  status: CommitmentStatus;
  confirmedByHuman: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface NewCommitment {
  orgId: string;
  projectId: string;
  taskId?: string | null;
  ownerId: string;
  text: string;
  dueAt?: Date | null;
  sourceMessageId?: string | null;
  status?: CommitmentStatus;
  confirmedByHuman?: boolean;
}
