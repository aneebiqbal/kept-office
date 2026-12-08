import type {
  ClientMessage,
  NewClientMessage,
  ReplyDraft,
  NewReplyDraft,
} from "@/domain/messages/message";
import type { DbRunner } from "@/infrastructure/db/transaction";

export interface MessageRepository {
  getById(id: string, db?: DbRunner): Promise<ClientMessage | null>;
  getByProjectId(projectId: string, db?: DbRunner): Promise<ClientMessage[]>;
  getByProjectIds(projectIds: string[], db?: DbRunner): Promise<Map<string, ClientMessage[]>>;
  getInboundByProject(projectId: string, db?: DbRunner): Promise<ClientMessage[]>;
  getRecentByProject(projectId: string, limit?: number, db?: DbRunner): Promise<ClientMessage[]>;
  create(data: NewClientMessage, db?: DbRunner): Promise<ClientMessage>;
  getReplyDraft(id: string, db?: DbRunner): Promise<ReplyDraft | null>;
  getReplyDraftByMessage(messageId: string, db?: DbRunner): Promise<ReplyDraft | null>;
  listReplyDraftsForMessage(messageId: string, db?: DbRunner): Promise<ReplyDraft[]>;
  createReplyDraft(data: NewReplyDraft, db?: DbRunner): Promise<ReplyDraft>;
  updateReplyDraft(id: string, data: Partial<NewReplyDraft>, db?: DbRunner): Promise<ReplyDraft>;
}
