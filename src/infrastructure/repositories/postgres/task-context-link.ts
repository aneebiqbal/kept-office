import { eq, and, desc } from "drizzle-orm";
import type { TaskContextLink } from "@/domain/tasks/task-context-link";
import type { TaskContextLinkRepository } from "@/infrastructure/repositories/contracts/task-context-link";
import { getDb } from "@/infrastructure/db";
import type { DbRunner } from "@/infrastructure/db/transaction";
import { taskContextLinks } from "@/infrastructure/db/schema";

function rowToLink(row: typeof taskContextLinks.$inferSelect): TaskContextLink {
  return {
    id: row.id,
    orgId: row.orgId,
    taskId: row.taskId,
    kind: row.kind as TaskContextLink["kind"],
    targetId: row.targetId,
    label: row.label,
    url: row.url,
    createdBy: row.createdBy,
    createdAt: row.createdAt,
  };
}

export class PostgresTaskContextLinkRepository implements TaskContextLinkRepository {
  private db = getDb();

  async getByTask(taskId: string, db?: DbRunner): Promise<TaskContextLink[]> {
    const runner = db ?? this.db;
    const rows = await runner.select().from(taskContextLinks)
      .where(eq(taskContextLinks.taskId, taskId))
      .orderBy(desc(taskContextLinks.createdAt));
    return rows.map(rowToLink);
  }

  async getByTarget(kind: TaskContextLink["kind"], targetId: string, db?: DbRunner): Promise<TaskContextLink[]> {
    const runner = db ?? this.db;
    const rows = await runner.select().from(taskContextLinks)
      .where(and(
        eq(taskContextLinks.kind, kind),
        eq(taskContextLinks.targetId, targetId),
      ));
    return rows.map(rowToLink);
  }

  async create(data: Parameters<TaskContextLinkRepository["create"]>[0], db?: DbRunner): Promise<TaskContextLink> {
    const runner = db ?? this.db;
    const rows = await runner.insert(taskContextLinks).values({
      orgId: data.orgId,
      taskId: data.taskId,
      kind: data.kind,
      targetId: data.targetId ?? null,
      label: data.label,
      url: data.url ?? null,
      createdBy: data.createdBy ?? null,
    }).returning();
    return rowToLink(rows[0]);
  }
}
