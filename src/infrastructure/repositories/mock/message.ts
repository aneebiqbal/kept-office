import type {
  ClientMessage,
  NewClientMessage,
  ReplyDraft,
  NewReplyDraft,
} from "@/domain/messages/message";
import type { MessageRepository } from "@/infrastructure/repositories/contracts/message";
import { seedMessages } from "@/mocks/fixtures/seed-data";
import { generateId } from "@/lib/utils";

export class MockMessageRepository implements MessageRepository {
  private messages: Map<string, ClientMessage> = new Map();
  private drafts: Map<string, ReplyDraft> = new Map();

  constructor() {
    for (const m of seedMessages) {
      this.messages.set(m.id, { ...m });
    }
  }

  async getById(id: string): Promise<ClientMessage | null> {
    return this.messages.get(id) ?? null;
  }

  async getByProjectId(projectId: string): Promise<ClientMessage[]> {
    return Array.from(this.messages.values())
      .filter((m) => m.projectId === projectId)
      .sort((a, b) => b.occurredAt.getTime() - a.occurredAt.getTime());
  }

  async getByProjectIds(projectIds: string[]): Promise<Map<string, ClientMessage[]>> {
    const idSet = new Set(projectIds);
    const map = new Map<string, ClientMessage[]>();
    for (const m of Array.from(this.messages.values()).sort(
      (a, b) => b.occurredAt.getTime() - a.occurredAt.getTime(),
    )) {
      if (!idSet.has(m.projectId)) continue;
      if (!map.has(m.projectId)) map.set(m.projectId, []);
      map.get(m.projectId)!.push({ ...m });
    }
    return map;
  }

  async getInboundByProject(projectId: string): Promise<ClientMessage[]> {
    return Array.from(this.messages.values())
      .filter((m) => m.projectId === projectId && m.direction === "inbound")
      .sort((a, b) => b.occurredAt.getTime() - a.occurredAt.getTime());
  }

  async getRecentByProject(projectId: string, limit = 10): Promise<ClientMessage[]> {
    return Array.from(this.messages.values())
      .filter((m) => m.projectId === projectId)
      .sort((a, b) => b.occurredAt.getTime() - a.occurredAt.getTime())
      .slice(0, limit);
  }

  async create(data: NewClientMessage): Promise<ClientMessage> {
    const message: ClientMessage = {
      id: generateId(),
      orgId: data.orgId,
      projectId: data.projectId,
      clientId: data.clientId,
      direction: data.direction,
      channel: data.channel,
      text: data.text,
      sentBy: data.sentBy ?? null,
      inboundMessageId: data.inboundMessageId ?? null,
      occurredAt: data.occurredAt ?? new Date(),
      createdAt: new Date(),
    };
    this.messages.set(message.id, message);
    return message;
  }

  async getReplyDraft(id: string): Promise<ReplyDraft | null> {
    return this.drafts.get(id) ?? null;
  }

  async getReplyDraftByMessage(messageId: string): Promise<ReplyDraft | null> {
    const current = Array.from(this.drafts.values())
      .filter((d) => d.inboundMessageId === messageId && !d.supersededAt)
      .sort((a, b) => b.version - a.version || b.createdAt.getTime() - a.createdAt.getTime());
    return current[0] ?? null;
  }

  async listReplyDraftsForMessage(messageId: string): Promise<ReplyDraft[]> {
    return Array.from(this.drafts.values())
      .filter((d) => d.inboundMessageId === messageId)
      .sort((a, b) => a.version - b.version || a.createdAt.getTime() - b.createdAt.getTime())
      .map((d) => ({ ...d }));
  }

  async createReplyDraft(data: NewReplyDraft): Promise<ReplyDraft> {
    const draft: ReplyDraft = {
      id: generateId(),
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
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    this.drafts.set(draft.id, draft);
    return draft;
  }

  async updateReplyDraft(id: string, data: Partial<NewReplyDraft>): Promise<ReplyDraft> {
    const draft = this.drafts.get(id);
    if (!draft) throw new Error(`Draft ${id} not found`);
    Object.assign(draft, data, { updatedAt: new Date() });
    return draft;
  }
}
