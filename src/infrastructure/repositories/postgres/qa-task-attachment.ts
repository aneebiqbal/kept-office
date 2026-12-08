import { eq, desc } from "drizzle-orm";
import type { QATaskAttachment } from "@/domain/qa/qa-task";
import type { QATaskAttachmentRepository, NewQATaskAttachment } from "@/infrastructure/repositories/contracts/qa-task-attachment";
import { getDb } from "@/infrastructure/db";
import { qaTaskAttachments } from "@/infrastructure/db/schema";

function rowToAttachment(row: typeof qaTaskAttachments.$inferSelect): QATaskAttachment {
  return {
    id: row.id,
    orgId: row.orgId,
    qaTaskId: row.qaTaskId,
    uploadedBy: row.uploadedBy,
    fileName: row.fileName,
    fileSize: row.fileSize,
    fileType: row.fileType,
    storageKey: row.storageKey,
    description: row.description,
    createdAt: row.createdAt,
  };
}

export class PostgresQATaskAttachmentRepository implements QATaskAttachmentRepository {
  private db = getDb();

  async getByQATaskId(qaTaskId: string): Promise<QATaskAttachment[]> {
    const rows = await this.db.select().from(qaTaskAttachments)
      .where(eq(qaTaskAttachments.qaTaskId, qaTaskId))
      .orderBy(desc(qaTaskAttachments.createdAt));
    return rows.map(rowToAttachment);
  }

  async getById(id: string): Promise<QATaskAttachment | null> {
    const rows = await this.db.select().from(qaTaskAttachments)
      .where(eq(qaTaskAttachments.id, id))
      .limit(1);
    return rows[0] ? rowToAttachment(rows[0]) : null;
  }

  async create(data: NewQATaskAttachment): Promise<QATaskAttachment> {
    const rows = await this.db.insert(qaTaskAttachments).values({
      orgId: data.orgId,
      qaTaskId: data.qaTaskId,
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
    await this.db.delete(qaTaskAttachments).where(eq(qaTaskAttachments.id, id));
  }
}
