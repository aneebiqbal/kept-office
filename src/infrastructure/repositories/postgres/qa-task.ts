import { eq, and, ne } from "drizzle-orm";
import type { QATask, NewQATask, QAStatus } from "@/domain/qa/qa-task";
import type { QATaskRepository } from "@/infrastructure/repositories/contracts/qa-task";
import { getDb } from "@/infrastructure/db";
import { qaTasks } from "@/infrastructure/db/schema";

function rowToQATask(row: typeof qaTasks.$inferSelect): QATask {
  return {
    id: row.id,
    orgId: row.orgId,
    projectId: row.projectId,
    sourceTaskId: row.sourceTaskId,
    createdBy: row.createdBy,
    assignedTo: row.assignedTo,
    message: row.message,
    status: row.status as QAStatus,
    reasonNotStarted: row.reasonNotStarted,
    deadlineAt: row.deadlineAt,
    startedAt: row.startedAt,
    passedAt: row.passedAt,
    changesRequestedAt: row.changesRequestedAt,
    completedAt: row.completedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export class PostgresQATaskRepository implements QATaskRepository {
  private db = getDb();

  async getById(id: string): Promise<QATask | null> {
    const rows = await this.db.select().from(qaTasks).where(eq(qaTasks.id, id)).limit(1);
    return rows[0] ? rowToQATask(rows[0]) : null;
  }

  async getBySourceTask(sourceTaskId: string): Promise<QATask[]> {
    const rows = await this.db.select().from(qaTasks).where(eq(qaTasks.sourceTaskId, sourceTaskId));
    return rows.map(rowToQATask);
  }

  async getByAssignee(personId: string): Promise<QATask[]> {
    const rows = await this.db.select().from(qaTasks).where(eq(qaTasks.assignedTo, personId));
    return rows.map(rowToQATask);
  }

  async getByOrg(orgId: string): Promise<QATask[]> {
    const rows = await this.db.select().from(qaTasks).where(eq(qaTasks.orgId, orgId));
    return rows.map(rowToQATask);
  }

  async getActiveByProject(projectId: string): Promise<QATask[]> {
    const rows = await this.db.select().from(qaTasks)
      .where(and(
        eq(qaTasks.projectId, projectId),
        ne(qaTasks.status, "passed"),
        ne(qaTasks.status, "cancelled"),
      ));
    return rows.map(rowToQATask);
  }

  async create(data: NewQATask): Promise<QATask> {
    const rows = await this.db.insert(qaTasks).values({
      orgId: data.orgId,
      projectId: data.projectId,
      sourceTaskId: data.sourceTaskId,
      createdBy: data.createdBy,
      assignedTo: data.assignedTo,
      message: data.message,
      deadlineAt: data.deadlineAt ?? null,
    }).returning();
    return rowToQATask(rows[0]);
  }

  async updateStatus(id: string, status: QAStatus, extra?: Record<string, unknown>): Promise<QATask> {
    const now = new Date();
    const updates: Record<string, unknown> = { status, updatedAt: now };

    const existing = await this.getById(id);
    if (!existing) throw new Error(`QA task ${id} not found`);

    if (status === "in_progress" && !existing.startedAt) {
      updates.startedAt = now;
    }
    if (status === "passed") {
      updates.passedAt = now;
      updates.completedAt = now;
    }
    if (status === "changes_requested") {
      updates.changesRequestedAt = now;
    }
    if (status === "cancelled") {
      updates.completedAt = now;
    }

    if (extra) {
      Object.assign(updates, extra);
    }

    const rows = await this.db.update(qaTasks)
      .set(updates)
      .where(eq(qaTasks.id, id))
      .returning();
    return rowToQATask(rows[0]);
  }

  async updateReason(id: string, reason: string): Promise<QATask> {
    const rows = await this.db.update(qaTasks)
      .set({ reasonNotStarted: reason, updatedAt: new Date() })
      .where(eq(qaTasks.id, id))
      .returning();
    return rowToQATask(rows[0]);
  }

  async delete(id: string): Promise<void> {
    await this.db.delete(qaTasks).where(eq(qaTasks.id, id));
  }
}
