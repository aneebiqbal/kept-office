import { eq, and, desc, inArray } from "drizzle-orm";
import type { Blocker, NewBlocker } from "@/domain/blockers/blocker";
import type { BlockerRepository } from "@/infrastructure/repositories/contracts/blocker";
import { getDb } from "@/infrastructure/db";
import type { DbRunner } from "@/infrastructure/db/transaction";
import { blockers } from "@/infrastructure/db/schema";

function rowToBlocker(row: typeof blockers.$inferSelect): Blocker {
  return {
    id: row.id,
    orgId: row.orgId,
    projectId: row.projectId,
    taskId: row.taskId,
    openedBy: row.openedBy,
    description: row.description,
    waitingOnPersonId: row.waitingOnPersonId,
    waitingOnType: row.waitingOnType,
    status: row.status as Blocker["status"],
    openedAt: row.openedAt,
    resolvedAt: row.resolvedAt,
  };
}

export class PostgresBlockerRepository implements BlockerRepository {
  private db = getDb();

  async getById(id: string, db?: DbRunner): Promise<Blocker | null> {
    const runner = db ?? this.db;
    const rows = await runner.select().from(blockers).where(eq(blockers.id, id)).limit(1);
    return rows[0] ? rowToBlocker(rows[0]) : null;
  }

  async getByTaskId(taskId: string, db?: DbRunner): Promise<Blocker[]> {
    const runner = db ?? this.db;
    const rows = await runner.select().from(blockers)
      .where(eq(blockers.taskId, taskId))
      .orderBy(desc(blockers.openedAt));
    return rows.map(rowToBlocker);
  }

  async getByTaskIds(taskIds: string[], db?: DbRunner): Promise<Map<string, Blocker[]>> {
    if (taskIds.length === 0) return new Map();
    const runner = db ?? this.db;
    const rows = await runner.select().from(blockers)
      .where(inArray(blockers.taskId, taskIds));
    const map = new Map<string, Blocker[]>();
    for (const row of rows) {
      const blocker = rowToBlocker(row);
      if (!map.has(row.taskId)) map.set(row.taskId, []);
      map.get(row.taskId)!.push(blocker);
    }
    return map;
  }

  async getOpenByProject(projectId: string, db?: DbRunner): Promise<Blocker[]> {
    const runner = db ?? this.db;
    const rows = await runner.select().from(blockers)
      .where(and(eq(blockers.projectId, projectId), eq(blockers.status, "active")));
    return rows.map(rowToBlocker);
  }

  async getOpenByProjectIds(projectIds: string[], db?: DbRunner): Promise<Map<string, Blocker[]>> {
    const map = new Map<string, Blocker[]>();
    if (projectIds.length === 0) return map;
    const runner = db ?? this.db;
    const rows = await runner.select().from(blockers)
      .where(and(inArray(blockers.projectId, projectIds), eq(blockers.status, "active")));
    for (const row of rows) {
      if (!map.has(row.projectId)) map.set(row.projectId, []);
      map.get(row.projectId)!.push(rowToBlocker(row));
    }
    return map;
  }

  async getOpenByOrg(orgId: string, db?: DbRunner): Promise<Blocker[]> {
    const runner = db ?? this.db;
    const rows = await runner.select().from(blockers)
      .where(and(eq(blockers.orgId, orgId), eq(blockers.status, "active")));
    return rows.map(rowToBlocker);
  }

  async create(data: NewBlocker, db?: DbRunner): Promise<Blocker> {
    const runner = db ?? this.db;
    const rows = await runner.insert(blockers).values({
      orgId: data.orgId,
      projectId: data.projectId,
      taskId: data.taskId,
      openedBy: data.openedBy,
      description: data.description,
      waitingOnPersonId: data.waitingOnPersonId ?? null,
      status: "active",
    }).returning();
    return rowToBlocker(rows[0]);
  }

  async resolve(id: string, db?: DbRunner): Promise<Blocker> {
    const runner = db ?? this.db;
    const rows = await runner.update(blockers)
      .set({ status: "resolved", resolvedAt: new Date() })
      .where(eq(blockers.id, id))
      .returning();
    if (!rows[0]) throw new Error(`Blocker ${id} not found`);
    return rowToBlocker(rows[0]);
  }
}
