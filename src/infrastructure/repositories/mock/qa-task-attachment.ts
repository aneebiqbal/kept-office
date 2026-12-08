import type { QATaskAttachment } from "@/domain/qa/qa-task";
import type { QATaskAttachmentRepository, NewQATaskAttachment } from "@/infrastructure/repositories/contracts/qa-task-attachment";
import { generateId } from "@/lib/utils";

export class MockQATaskAttachmentRepository implements QATaskAttachmentRepository {
  private attachments: Map<string, QATaskAttachment> = new Map();

  async getByQATaskId(qaTaskId: string): Promise<QATaskAttachment[]> {
    return Array.from(this.attachments.values())
      .filter((a) => a.qaTaskId === qaTaskId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  }

  async getById(id: string): Promise<QATaskAttachment | null> {
    return this.attachments.get(id) ?? null;
  }

  async create(data: NewQATaskAttachment): Promise<QATaskAttachment> {
    const attachment: QATaskAttachment = {
      id: generateId(),
      orgId: data.orgId,
      qaTaskId: data.qaTaskId,
      uploadedBy: data.uploadedBy,
      fileName: data.fileName,
      fileSize: data.fileSize,
      fileType: data.fileType,
      storageKey: data.storageKey,
      description: data.description ?? null,
      createdAt: new Date(),
    };
    this.attachments.set(attachment.id, attachment);
    return { ...attachment };
  }

  async delete(id: string): Promise<void> {
    this.attachments.delete(id);
  }
}
