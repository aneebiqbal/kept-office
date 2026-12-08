import { eq, and, inArray, sql } from "drizzle-orm";
import type {
  Task,
  NewTask,
  TaskState,
  NewTaskState,
} from "@/domain/tasks/task";
import type { TaskRepository } from "@/infrastructure/repositories/contracts/task";
import { getDb } from "@/infrastructure/db";
import type { DbRunner } from "@/infrastructure/db/transaction";
import { tasks, taskState } from "@/infrastructure/db/schema";

function rowToTask(row: typeof tasks.$inferSelect): Task {
  return {
    id: row.id,
    orgId: row.orgId,
    projectId: row.projectId,
    assignedTo: row.assignedTo,
    createdBy: row.createdBy,
    type: row.type as Task["type"],
    title: row.title,
    context: row.context,
    priority: row.priority as Task["priority"],
    requiresDailyUpdate: row.requiresDailyUpdate,
    source: row.source as Task["source"],
    plannedWeek: row.plannedWeek,
    startDate: row.startDate,
    dueDate: row.dueDate,
    checklist: (row.checklist as Task["checklist"]) ?? [],
    seenAt: row.seenAt,
    acknowledgedAt: row.acknowledgedAt,
    startedAt: row.startedAt,
    submittedAt: row.submittedAt,
    acknowledgementRequired: row.acknowledgementRequired ?? false,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    completedAt: row.completedAt,
  };
}

function rowToState(row: typeof taskState.$inferSelect): TaskState {
  return {
    taskId: row.taskId,
    orgId: row.orgId,
    status: row.status as TaskState["status"],
    lastUpdateAt: row.lastUpdateAt,
    lastUpdateNote: row.lastUpdateNote,
    openBlockerId: row.openBlockerId,
    updatedAt: row.updatedAt,
  };
}

export class PostgresTaskRepository implements TaskRepository {
  private db = getDb();

  async getById(id: string, db?: DbRunner): Promise<Task | null> {
    const runner = db ?? this.db;
    const rows = await runner.select().from(tasks).where(eq(tasks.id, id)).limit(1);
    return rows[0] ? rowToTask(rows[0]) : null;
  }

  async getByIds(ids: string[], db?: DbRunner): Promise<Map<string, Task>> {
    const map = new Map<string, Task>();
    if (ids.length === 0) return map;
    const runner = db ?? this.db;
    const rows = await runner.select().from(tasks).where(inArray(tasks.id, ids));
    for (const row of rows) {
      map.set(row.id, rowToTask(row));
    }
    return map;
  }

  async getByProjectId(projectId: string, db?: DbRunner): Promise<Task[]> {
    const runner = db ?? this.db;
    const rows = await runner.select().from(tasks).where(eq(tasks.projectId, projectId));
    return rows.map(rowToTask);
  }

  async getByProjectIds(projectIds: string[], db?: DbRunner): Promise<Map<string, Task[]>> {
    const map = new Map<string, Task[]>();
    if (projectIds.length === 0) return map;
    const runner = db ?? this.db;
    const rows = await runner.select().from(tasks)
      .where(inArray(tasks.projectId, projectIds));
    for (const row of rows) {
      if (!map.has(row.projectId)) map.set(row.projectId, []);
      map.get(row.projectId)!.push(rowToTask(row));
    }
    return map;
  }

  async getByAssignee(personId: string, db?: DbRunner): Promise<Task[]> {
    const runner = db ?? this.db;
    const rows = await runner.select().from(tasks).where(eq(tasks.assignedTo, personId));
    return rows.map(rowToTask);
  }

  async getByOrgId(orgId: string, db?: DbRunner): Promise<Task[]> {
    const runner = db ?? this.db;
    const rows = await runner.select().from(tasks).where(eq(tasks.orgId, orgId));
    return rows.map(rowToTask);
  }

  async getByOrgAndWeek(orgId: string, weekStart: string, db?: DbRunner): Promise<Task[]> {
    const runner = db ?? this.db;
    const rows = await runner.select().from(tasks)
      .where(and(eq(tasks.orgId, orgId), eq(tasks.plannedWeek, weekStart)));
    return rows.map(rowToTask);
  }

  async create(data: NewTask, db?: DbRunner): Promise<Task> {
    const runner = db ?? this.db;
    const result = await runner.transaction(async (tx) => {
      const taskRows = await tx.insert(tasks).values({
        orgId: data.orgId,
        projectId: data.projectId,
        assignedTo: data.assignedTo,
        createdBy: data.createdBy ?? null,
        type: data.type,
        title: data.title,
        context: data.context ?? null,
        priority: data.priority ?? "normal",
        requiresDailyUpdate: data.requiresDailyUpdate ?? true,
        source: data.source ?? "manual",
        plannedWeek: data.plannedWeek ?? null,
        startDate: data.startDate ?? null,
        dueDate: data.dueDate ?? null,
        checklist: data.checklist ?? [],
      }).returning();

      const task = taskRows[0];

      await tx.insert(taskState).values({
        taskId: task.id,
        orgId: data.orgId,
        status: "active",
        lastUpdateAt: null,
        lastUpdateNote: null,
        openBlockerId: null,
      });

      return task;
    });

    return rowToTask(result);
  }

  async update(id: string, data: Partial<NewTask>, db?: DbRunner): Promise<Task> {
    const runner = db ?? this.db;
    const rows = await runner.update(tasks)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(tasks.id, id))
      .returning();
    if (!rows[0]) throw new Error(`Task ${id} not found`);
    return rowToTask(rows[0]);
  }

  async getState(taskId: string, db?: DbRunner): Promise<TaskState | null> {
    const runner = db ?? this.db;
    const rows = await runner.select().from(taskState)
      .where(eq(taskState.taskId, taskId))
      .limit(1);
    return rows[0] ? rowToState(rows[0]) : null;
  }

  async getStatesByTaskIds(taskIds: string[], db?: DbRunner): Promise<Map<string, TaskState>> {
    if (taskIds.length === 0) return new Map();
    const runner = db ?? this.db;
    const rows = await runner.select().from(taskState)
      .where(inArray(taskState.taskId, taskIds));
    const map = new Map<string, TaskState>();
    for (const row of rows) {
      map.set(row.taskId, rowToState(row));
    }
    return map;
  }

  async upsertState(data: NewTaskState, db?: DbRunner): Promise<TaskState> {
    const runner = db ?? this.db;
    const existing = await this.getState(data.taskId, db);
    if (existing) {
      return this.updateState(data.taskId, data, db);
    }
    const rows = await runner.insert(taskState).values({
      taskId: data.taskId,
      orgId: data.orgId,
      status: data.status ?? "active",
      lastUpdateAt: data.lastUpdateAt ?? null,
      lastUpdateNote: data.lastUpdateNote ?? null,
      openBlockerId: data.openBlockerId ?? null,
    }).returning();
    return rowToState(rows[0]);
  }

  async updateState(taskId: string, data: Partial<NewTaskState>, db?: DbRunner): Promise<TaskState> {
    const runner = db ?? this.db;
    const rows = await runner.update(taskState)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(taskState.taskId, taskId))
      .returning();
    if (!rows[0]) throw new Error(`State for task ${taskId} not found`);
    return rowToState(rows[0]);
  }

  async activateDueForAssignee(personId: string, currentWeekStart: string, db?: DbRunner): Promise<number> {
    const runner = db ?? this.db;
    const due = await runner
      .select({ id: tasks.id })
      .from(tasks)
      .innerJoin(taskState, eq(taskState.taskId, tasks.id))
      .where(and(
        eq(tasks.assignedTo, personId),
        eq(taskState.status, "planned"),
        sql`(${tasks.plannedWeek} <= ${currentWeekStart} OR ${tasks.plannedWeek} IS NULL)`,
      ));
    if (due.length === 0) return 0;
    const promoted = await runner.update(taskState)
      .set({ status: "active", updatedAt: new Date() })
      .where(inArray(taskState.taskId, due.map((d) => d.id)))
      .returning({ taskId: taskState.taskId });
    return promoted.length;
  }

  async activateDueForOrg(orgId: string, currentWeekStart: string, db?: DbRunner): Promise<number> {
    const runner = db ?? this.db;
    const due = await runner
      .select({ id: tasks.id })
      .from(tasks)
      .innerJoin(taskState, eq(taskState.taskId, tasks.id))
      .where(and(
        eq(tasks.orgId, orgId),
        eq(taskState.status, "planned"),
        sql`(${tasks.plannedWeek} <= ${currentWeekStart} OR ${tasks.plannedWeek} IS NULL)`,
      ));
    if (due.length === 0) return 0;
    const promoted = await runner.update(taskState)
      .set({ status: "active", updatedAt: new Date() })
      .where(inArray(taskState.taskId, due.map((d) => d.id)))
      .returning({ taskId: taskState.taskId });
    return promoted.length;
  }

  async markSeen(taskId: string, personId: string, db?: DbRunner): Promise<void> {
    const runner = db ?? this.db;
    await runner.update(tasks)
      .set({ seenAt: new Date() })
      .where(and(eq(tasks.id, taskId), eq(tasks.assignedTo, personId), sql`${tasks.seenAt} IS NULL`));
  }

  async markAcknowledged(taskId: string, db?: DbRunner): Promise<void> {
    const runner = db ?? this.db;
    await runner.update(tasks)
      .set({ acknowledgedAt: new Date() })
      .where(and(eq(tasks.id, taskId), sql`${tasks.acknowledgedAt} IS NULL`));
  }

  async markStarted(taskId: string, db?: DbRunner): Promise<void> {
    const runner = db ?? this.db;
    await runner.update(tasks)
      .set({ startedAt: new Date() })
      .where(and(eq(tasks.id, taskId), sql`${tasks.startedAt} IS NULL`));
  }

  async markSubmitted(taskId: string, db?: DbRunner): Promise<void> {
    const runner = db ?? this.db;
    await runner.update(tasks)
      .set({ submittedAt: new Date() })
      .where(and(eq(tasks.id, taskId), sql`${tasks.submittedAt} IS NULL`));
  }
}
