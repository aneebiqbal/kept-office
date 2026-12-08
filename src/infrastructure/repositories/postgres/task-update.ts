import { eq, and, desc, inArray } from "drizzle-orm";
import type { TaskUpdate, NewTaskUpdate } from "@/domain/tasks/task-update";
import type { TaskUpdateRepository } from "@/infrastructure/repositories/contracts/task-update";
import { getDb } from "@/infrastructure/db";
import type { DbRunner } from "@/infrastructure/db/transaction";
import { taskUpdates } from "@/infrastructure/db/schema";

function rowToUpdate(row: typeof taskUpdates.$inferSelect): TaskUpdate {
  return {
    id: row.id,
    orgId: row.orgId,
    taskId: row.taskId,
    personId: row.personId,
    workDate: row.workDate,
    choice: row.choice as TaskUpdate["choice"],
    note: row.note,
    waitingOnType: row.waitingOnType ?? null,
    waitingOnPersonId: row.waitingOnPersonId ?? null,
    aiSuggested: row.aiSuggested,
    createdAt: row.createdAt,
    editedAt: row.editedAt ?? null,
  };
}

export class PostgresTaskUpdateRepository implements TaskUpdateRepository {
  private db = getDb();

  async getById(id: string, db?: DbRunner): Promise<TaskUpdate | null> {
    const runner = db ?? this.db;
    const rows = await runner.select().from(taskUpdates).where(eq(taskUpdates.id, id)).limit(1);
    return rows[0] ? rowToUpdate(rows[0]) : null;
  }

  async getByTaskAndDate(taskId: string, workDate: string, db?: DbRunner): Promise<TaskUpdate | null> {
    const runner = db ?? this.db;
    const rows = await runner.select().from(taskUpdates)
      .where(and(eq(taskUpdates.taskId, taskId), eq(taskUpdates.workDate, workDate)))
      .limit(1);
    return rows[0] ? rowToUpdate(rows[0]) : null;
  }

  async getByTaskIdsAndDate(taskIds: string[], workDate: string, db?: DbRunner): Promise<TaskUpdate[]> {
    if (taskIds.length === 0) return [];
    const runner = db ?? this.db;
    const rows = await runner.select().from(taskUpdates)
      .where(and(inArray(taskUpdates.taskId, taskIds), eq(taskUpdates.workDate, workDate)));
    return rows.map(rowToUpdate);
  }

  async getByTaskId(taskId: string, db?: DbRunner): Promise<TaskUpdate[]> {
    const runner = db ?? this.db;
    const rows = await runner.select().from(taskUpdates)
      .where(eq(taskUpdates.taskId, taskId))
      .orderBy(desc(taskUpdates.workDate));
    return rows.map(rowToUpdate);
  }

  async getByPersonAndDate(personId: string, workDate: string, db?: DbRunner): Promise<TaskUpdate[]> {
    const runner = db ?? this.db;
    const rows = await runner.select().from(taskUpdates)
      .where(and(eq(taskUpdates.personId, personId), eq(taskUpdates.workDate, workDate)));
    return rows.map(rowToUpdate);
  }

  async getByOrgAndDate(orgId: string, workDate: string, db?: DbRunner): Promise<TaskUpdate[]> {
    const runner = db ?? this.db;
    const rows = await runner.select().from(taskUpdates)
      .where(and(eq(taskUpdates.orgId, orgId), eq(taskUpdates.workDate, workDate)));
    return rows.map(rowToUpdate);
  }

  async create(data: NewTaskUpdate, db?: DbRunner): Promise<TaskUpdate> {
    const runner = db ?? this.db;
    const rows = await runner.insert(taskUpdates).values({
      orgId: data.orgId,
      taskId: data.taskId,
      personId: data.personId,
      workDate: data.workDate,
      choice: data.choice,
      note: data.note ?? null,
      waitingOnType: data.waitingOnType ?? null,
      waitingOnPersonId: data.waitingOnPersonId ?? null,
      aiSuggested: data.aiSuggested ?? false,
    }).returning();
    return rowToUpdate(rows[0]);
  }

  async edit(id: string, data: { choice: string; note: string | null; waitingOnType?: string | null; waitingOnPersonId?: string | null }, db?: DbRunner): Promise<TaskUpdate> {
    const runner = db ?? this.db;
    const rows = await runner.update(taskUpdates)
      .set({
        choice: data.choice as "progress" | "blocked" | "no_activity" | "completed",
        note: data.note,
        waitingOnType: data.waitingOnType ?? null,
        waitingOnPersonId: data.waitingOnPersonId ?? null,
        editedAt: new Date(),
      })
      .where(eq(taskUpdates.id, id))
      .returning();
    return rowToUpdate(rows[0]);
  }
}
