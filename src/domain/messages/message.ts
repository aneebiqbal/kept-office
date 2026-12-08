import type { MessageDirection, MessageChannel } from "../types";

export interface ClientMessage {
  id: string;
  orgId: string;
  projectId: string;
  clientId: string;
  direction: MessageDirection;
  channel: MessageChannel;
  text: string;
  sentBy: string | null;
  inboundMessageId?: string | null;
  occurredAt: Date;
  createdAt: Date;
}

export interface NewClientMessage {
  orgId: string;
  projectId: string;
  clientId: string;
  direction: MessageDirection;
  channel: MessageChannel;
  text: string;
  sentBy?: string | null;
  inboundMessageId?: string | null;
  occurredAt?: Date;
}

export interface ReplyDraft {
  id: string;
  orgId: string;
  projectId: string;
  inboundMessageId: string;
  developerId: string;
  aiRunId: string | null;
  draftText: string;
  finalText: string | null;
  instructions: string | null;
  version: number;
  supersededAt: Date | null;
  sentMessageId: string | null;
  claimFlags: ClaimFlagData[];
  status: ReplyDraftStatus;
  createdAt: Date;
  updatedAt: Date;
}

export type ReplyDraftStatus =
  | "draft"
  | "approved"
  | "discarded"
  | "sent";

export interface ClaimFlagData {
  claim: string;
  class: "informational" | "verifiable" | "commitment";
  evidenceFound: boolean;
  evidenceRefs: string[];
}

export interface NewReplyDraft {
  orgId: string;
  projectId: string;
  inboundMessageId: string;
  developerId: string;
  aiRunId?: string | null;
  draftText: string;
  finalText?: string | null;
  instructions?: string | null;
  version?: number;
  supersededAt?: Date | null;
  sentMessageId?: string | null;
  claimFlags?: ClaimFlagData[];
  status?: ReplyDraftStatus;
}
