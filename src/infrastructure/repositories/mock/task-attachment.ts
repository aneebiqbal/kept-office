import type { TaskAttachment } from "@/domain/tasks/task";
import type { TaskAttachmentRepository, NewTaskAttachment } from "@/infrastructure/repositories/contracts/task-attachment";
import { generateId } from "@/lib/utils";

export class MockTaskAttachmentRepository implements TaskAttachmentRepository {
  private attachments: Map<string, TaskAttachment> = new Map();

  async getByTaskId(taskId: string): Promise<TaskAttachment[]> {
    return Array.from(this.attachments.values())
      .filter((a) => a.taskId === taskId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  }

  async getById(id: string): Promise<TaskAttachment | null> {
    return this.attachments.get(id) ?? null;
  }

  async create(data: NewTaskAttachment): Promise<TaskAttachment> {
    const attachment: TaskAttachment = {
      id: generateId(),
      orgId: data.orgId,
      taskId: data.taskId,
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
