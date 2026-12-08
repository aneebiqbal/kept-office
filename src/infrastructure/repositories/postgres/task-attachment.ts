import { eq, desc } from "drizzle-orm";
import type { TaskAttachment } from "@/domain/tasks/task";
import type { TaskAttachmentRepository, NewTaskAttachment } from "@/infrastructure/repositories/contracts/task-attachment";
import { getDb } from "@/infrastructure/db";
import { taskAttachments } from "@/infrastructure/db/schema";

function rowToAttachment(row: typeof taskAttachments.$inferSelect): TaskAttachment {
  return {
    id: row.id,
    orgId: row.orgId,
    taskId: row.taskId,
    uploadedBy: row.uploadedBy,
    fileName: row.fileName,
    fileSize: row.fileSize,
    fileType: row.fileType,
    storageKey: row.storageKey,
    description: row.description,
    createdAt: row.createdAt,
  };
}

export class PostgresTaskAttachmentRepository implements TaskAttachmentRepository {
  private db = getDb();

  async getByTaskId(taskId: string): Promise<TaskAttachment[]> {
    const rows = await this.db.select().from(taskAttachments)
      .where(eq(taskAttachments.taskId, taskId))
      .orderBy(desc(taskAttachments.createdAt));
    return rows.map(rowToAttachment);
  }

  async getById(id: string): Promise<TaskAttachment | null> {
    const rows = await this.db.select().from(taskAttachments)
      .where(eq(taskAttachments.id, id))
      .limit(1);
    return rows[0] ? rowToAttachment(rows[0]) : null;
  }

  async create(data: NewTaskAttachment): Promise<TaskAttachment> {
    const rows = await this.db.insert(taskAttachments).values({
      orgId: data.orgId,
      taskId: data.taskId,
      uploadedBy: data.uploadedBy,
      fileName: data.fileName,
      fileSize: data.fileSize,
      fileType: data.fileType,
      storageKey: data.storageKey,
      description: data.description ?? null,
    }).returning();
    return rowToAttachment(rows[0]);
  }

  async delete(id: string): Promise<void> {
    await this.db.delete(taskAttachments).where(eq(taskAttachments.id, id));
  }
}
