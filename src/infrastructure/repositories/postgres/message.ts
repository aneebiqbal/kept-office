import { eq, and, desc, asc, inArray, isNull } from "drizzle-orm";
import type {
  ClientMessage,
  NewClientMessage,
  ReplyDraft,
  NewReplyDraft,
} from "@/domain/messages/message";
import type { MessageRepository } from "@/infrastructure/repositories/contracts/message";
import { getDb } from "@/infrastructure/db";
import type { DbRunner } from "@/infrastructure/db/transaction";
import { clientMessages, replyDrafts } from "@/infrastructure/db/schema";

function rowToMessage(row: typeof clientMessages.$inferSelect): ClientMessage {
  return {
    id: row.id,
    orgId: row.orgId,
    projectId: row.projectId,
    clientId: row.clientId,
    direction: row.direction as ClientMessage["direction"],
    channel: row.channel as ClientMessage["channel"],
    text: row.text,
    sentBy: row.sentBy,
    inboundMessageId: row.inboundMessageId,
    occurredAt: row.occurredAt,
    createdAt: row.createdAt,
  };
}

function rowToDraft(row: typeof replyDrafts.$inferSelect): ReplyDraft {
  return {
    id: row.id,
    orgId: row.orgId,
    projectId: row.projectId,
    inboundMessageId: row.inboundMessageId,
    developerId: row.developerId,
    aiRunId: row.aiRunId,
    draftText: row.draftText,
    finalText: row.finalText,
    instructions: row.instructions,
    version: row.version,
    supersededAt: row.supersededAt,
    sentMessageId: row.sentMessageId,
    claimFlags: row.claimFlags as ReplyDraft["claimFlags"],
    status: row.status as ReplyDraft["status"],
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export class PostgresMessageRepository implements MessageRepository {
  private db = getDb();

  async getById(id: string, db?: DbRunner): Promise<ClientMessage | null> {
    const runner = db ?? this.db;
    const rows = await runner.select().from(clientMessages).where(eq(clientMessages.id, id)).limit(1);
    return rows[0] ? rowToMessage(rows[0]) : null;
  }

  async getByProjectId(projectId: string, db?: DbRunner): Promise<ClientMessage[]> {
    const runner = db ?? this.db;
    const rows = await runner.select().from(clientMessages)
      .where(eq(clientMessages.projectId, projectId))
      .orderBy(desc(clientMessages.occurredAt));
    return rows.map(rowToMessage);
  }

  async getByProjectIds(projectIds: string[], db?: DbRunner): Promise<Map<string, ClientMessage[]>> {
    const map = new Map<string, ClientMessage[]>();
    if (projectIds.length === 0) return map;
    const runner = db ?? this.db;
    const rows = await runner.select().from(clientMessages)
      .where(inArray(clientMessages.projectId, projectIds))
      .orderBy(desc(clientMessages.occurredAt));
    for (const row of rows) {
      if (!map.has(row.projectId)) map.set(row.projectId, []);
      map.get(row.projectId)!.push(rowToMessage(row));
    }
    return map;
  }

  async getInboundByProject(projectId: string, db?: DbRunner): Promise<ClientMessage[]> {
    const runner = db ?? this.db;
    const rows = await runner.select().from(clientMessages)
      .where(and(eq(clientMessages.projectId, projectId), eq(clientMessages.direction, "inbound")))
      .orderBy(desc(clientMessages.occurredAt));
    return rows.map(rowToMessage);
  }

  async getRecentByProject(projectId: string, limit = 10, db?: DbRunner): Promise<ClientMessage[]> {
    const runner = db ?? this.db;
    const rows = await runner.select().from(clientMessages)
      .where(eq(clientMessages.projectId, projectId))
      .orderBy(desc(clientMessages.occurredAt))
      .limit(limit);
    return rows.map(rowToMessage);
  }

  async create(data: NewClientMessage, db?: DbRunner): Promise<ClientMessage> {
    const runner = db ?? this.db;
    const rows = await runner.insert(clientMessages).values({
      orgId: data.orgId,
      projectId: data.projectId,
      clientId: data.clientId,
      direction: data.direction,
      channel: data.channel,
      text: data.text,
      sentBy: data.sentBy ?? null,
      inboundMessageId: data.inboundMessageId ?? null,
      occurredAt: data.occurredAt ?? new Date(),
    }).returning();
    return rowToMessage(rows[0]);
  }

  async getReplyDraft(id: string, db?: DbRunner): Promise<ReplyDraft | null> {
    const runner = db ?? this.db;
    const rows = await runner.select().from(replyDrafts).where(eq(replyDrafts.id, id)).limit(1);
    return rows[0] ? rowToDraft(rows[0]) : null;
  }

  /** The current (non-superseded) draft for an inbound message, newest first. */
  async getReplyDraftByMessage(messageId: string, db?: DbRunner): Promise<ReplyDraft | null> {
    const runner = db ?? this.db;
    const rows = await runner.select().from(replyDrafts)
      .where(and(eq(replyDrafts.inboundMessageId, messageId), isNull(replyDrafts.supersededAt)))
      .orderBy(desc(replyDrafts.version), desc(replyDrafts.createdAt))
      .limit(1);
    return rows[0] ? rowToDraft(rows[0]) : null;
  }

  /** Full generation history for an inbound message, oldest first. */
  async listReplyDraftsForMessage(messageId: string, db?: DbRunner): Promise<ReplyDraft[]> {
    const runner = db ?? this.db;
    const rows = await runner.select().from(replyDrafts)
      .where(eq(replyDrafts.inboundMessageId, messageId))
      .orderBy(asc(replyDrafts.version), asc(replyDrafts.createdAt));
    return rows.map(rowToDraft);
  }

  async createReplyDraft(data: NewReplyDraft, db?: DbRunner): Promise<ReplyDraft> {
    const runner = db ?? this.db;
    const rows = await runner.insert(replyDrafts).values({
      orgId: data.orgId,
      projectId: data.projectId,
      inboundMessageId: data.inboundMessageId,
      developerId: data.developerId,
      aiRunId: data.aiRunId ?? null,
      draftText: data.draftText,
      finalText: data.finalText ?? null,
      instructions: data.instructions ?? null,
      version: data.version ?? 1,
      supersededAt: data.supersededAt ?? null,
      sentMessageId: data.sentMessageId ?? null,
      claimFlags: data.claimFlags ?? [],
      status: data.status ?? "draft",
    }).returning();
    return rowToDraft(rows[0]);
  }

  async updateReplyDraft(id: string, data: Partial<NewReplyDraft>, db?: DbRunner): Promise<ReplyDraft> {
    const runner = db ?? this.db;
    const rows = await runner.update(replyDrafts)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(replyDrafts.id, id))
      .returning();
    if (!rows[0]) throw new Error(`Draft ${id} not found`);
    return rowToDraft(rows[0]);
  }
}
