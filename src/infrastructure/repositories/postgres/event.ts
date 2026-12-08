import { eq, and, desc, lt, sql, count, sum } from "drizzle-orm";
import type {
  ActivityEvent,
  NewActivityEvent,
  ExternalEvent,
  NewExternalEvent,
  AiRun,
  NewAiRun,
} from "@/domain/events/event";
import type { EventRepository, PaginatedResult, AiUsageSummary } from "@/infrastructure/repositories/contracts/event";
import { getDb } from "@/infrastructure/db";
import type { DbRunner } from "@/infrastructure/db/transaction";
import { activityEvents, externalEvents, aiRuns } from "@/infrastructure/db/schema";

type ActivityEventRow = {
  id: string;
  org_id: string;
  project_id: string | null;
  task_id: string | null;
  actor_id: string | null;
  event_type: string;
  payload: Record<string, unknown>;
  occurred_at: Date;
};

function rowToEventFromRaw(row: ActivityEventRow): ActivityEvent {
  return {
    id: row.id,
    orgId: row.org_id,
    projectId: row.project_id,
    taskId: row.task_id,
    actorId: row.actor_id,
    eventType: row.event_type as ActivityEvent["eventType"],
    payload: row.payload,
    occurredAt: new Date(row.occurred_at),
  };
}

function rowToEvent(row: typeof activityEvents.$inferSelect): ActivityEvent {
  return {
    id: row.id,
    orgId: row.orgId,
    projectId: row.projectId,
    taskId: row.taskId,
    actorId: row.actorId,
    eventType: row.eventType as ActivityEvent["eventType"],
    payload: row.payload as Record<string, unknown>,
    occurredAt: row.occurredAt,
  };
}

function rowToExternalEvent(row: typeof externalEvents.$inferSelect): ExternalEvent {
  return {
    id: row.id,
    orgId: row.orgId,
    source: row.source,
    externalEventId: row.externalEventId,
    externalType: row.externalType,
    projectId: row.projectId,
    rawPayload: row.rawPayload as Record<string, unknown>,
    normalizedEventId: row.normalizedEventId,
    processed: row.processed,
    receivedAt: row.receivedAt,
  };
}

function rowToAiRun(row: typeof aiRuns.$inferSelect): AiRun {
  return {
    id: row.id,
    orgId: row.orgId,
    runType: row.runType,
    projectId: row.projectId,
    promptVersion: row.promptVersion,
    model: row.model,
    contextSources: row.contextSources as string[],
    output: row.output,
    latencyMs: row.latencyMs,
    tokensIn: row.tokensIn,
    tokensOut: row.tokensOut,
    costUsd: row.costUsd,
    acceptedUnchanged: row.acceptedUnchanged,
    editedOutput: row.editedOutput,
    provider: row.provider,
    fallbackFrom: row.fallbackFrom,
    status: row.status,
    errorType: row.errorType,
    createdAt: row.createdAt,
  };
}

export class PostgresEventRepository implements EventRepository {
  private db = getDb();

  async getByProject(projectId: string, limit = 20, db?: DbRunner): Promise<ActivityEvent[]> {
    const runner = db ?? this.db;
    const rows = await runner.select().from(activityEvents)
      .where(eq(activityEvents.projectId, projectId))
      .orderBy(desc(activityEvents.occurredAt))
      .limit(limit);
    return rows.map(rowToEvent);
  }

  async getByProjectIds(
    projectIds: string[],
    limit = 20,
    db?: DbRunner,
  ): Promise<Map<string, ActivityEvent[]>> {
    const map = new Map<string, ActivityEvent[]>();
    if (projectIds.length === 0) return map;
    const runner = db ?? this.db;
    const placeholders = sql.join(projectIds.map((id) => sql`${id}`), sql`, `);
    const rows = (await runner.execute(sql`
      SELECT id, org_id, project_id, task_id, actor_id, event_type, payload, occurred_at
      FROM (
        SELECT *, row_number() OVER (PARTITION BY project_id ORDER BY occurred_at DESC) AS rn
        FROM activity_events
        WHERE project_id IN (${placeholders})
      ) ranked
      WHERE rn <= ${limit}
      ORDER BY occurred_at DESC
    `)) as unknown as ActivityEventRow[];
    for (const row of rows) {
      if (!row.project_id) continue;
      if (!map.has(row.project_id)) map.set(row.project_id, []);
      map.get(row.project_id)!.push(rowToEventFromRaw(row));
    }
    return map;
  }

  async getByProjectPaginated(
    projectId: string,
    cursor: string | null = null,
    limit = 20,
    db?: DbRunner,
  ): Promise<PaginatedResult<ActivityEvent>> {
    const runner = db ?? this.db;
    const conditions = [eq(activityEvents.projectId, projectId)];
    if (cursor) {
      conditions.push(lt(activityEvents.occurredAt, new Date(cursor)));
    }
    const rows = await runner.select().from(activityEvents)
      .where(and(...conditions))
      .orderBy(desc(activityEvents.occurredAt))
      .limit(limit + 1);
    const hasMore = rows.length > limit;
    const items = rows.slice(0, limit).map(rowToEvent);
    const countRows = await runner.select({ count: sql<number>`count(*)` })
      .from(activityEvents)
      .where(eq(activityEvents.projectId, projectId));
    return {
      items,
      nextCursor: hasMore ? items[items.length - 1]?.occurredAt.toISOString() ?? null : null,
      totalCount: countRows[0]?.count ?? 0,
    };
  }

  async getByOrg(orgId: string, limit = 50, db?: DbRunner): Promise<ActivityEvent[]> {
    const runner = db ?? this.db;
    const rows = await runner.select().from(activityEvents)
      .where(eq(activityEvents.orgId, orgId))
      .orderBy(desc(activityEvents.occurredAt))
      .limit(limit);
    return rows.map(rowToEvent);
  }

  async getByTaskAndType(taskId: string, eventType: string, db?: DbRunner): Promise<ActivityEvent[]> {
    const runner = db ?? this.db;
    const rows = await runner.select().from(activityEvents)
      .where(and(eq(activityEvents.taskId, taskId), eq(activityEvents.eventType, eventType)))
      .orderBy(desc(activityEvents.occurredAt))
      .limit(10);
    return rows.map(rowToEvent);
  }

  async create(data: NewActivityEvent, db?: DbRunner): Promise<ActivityEvent> {
    const runner = db ?? this.db;
    const rows = await runner.insert(activityEvents).values({
      orgId: data.orgId,
      projectId: data.projectId ?? null,
      taskId: data.taskId ?? null,
      actorId: data.actorId ?? null,
      eventType: data.eventType,
      payload: data.payload ?? {},
      occurredAt: data.occurredAt ?? new Date(),
    }).returning();
    return rowToEvent(rows[0]);
  }

  async getExternalEvent(source: string, externalEventId: string, db?: DbRunner): Promise<ExternalEvent | null> {
    const runner = db ?? this.db;
    const rows = await runner.select().from(externalEvents)
      .where(and(eq(externalEvents.source, source), eq(externalEvents.externalEventId, externalEventId)))
      .limit(1);
    return rows[0] ? rowToExternalEvent(rows[0]) : null;
  }

  async createExternalEvent(data: NewExternalEvent, db?: DbRunner): Promise<ExternalEvent> {
    const runner = db ?? this.db;
    const rows = await runner.insert(externalEvents).values({
      orgId: data.orgId,
      source: data.source,
      externalEventId: data.externalEventId,
      externalType: data.externalType,
      projectId: data.projectId ?? null,
      rawPayload: data.rawPayload ?? {},
      normalizedEventId: data.normalizedEventId ?? null,
    }).returning();
    return rowToExternalEvent(rows[0]);
  }

  async markExternalEventProcessed(id: string, normalizedEventId: string, db?: DbRunner): Promise<void> {
    const runner = db ?? this.db;
    await runner.update(externalEvents)
      .set({ processed: true, normalizedEventId })
      .where(eq(externalEvents.id, id));
  }

  async createAiRun(data: NewAiRun, db?: DbRunner): Promise<AiRun> {
    const runner = db ?? this.db;
    const rows = await runner.insert(aiRuns).values({
      orgId: data.orgId,
      runType: data.runType,
      projectId: data.projectId ?? null,
      promptVersion: data.promptVersion ?? "v1",
      model: data.model ?? "mock",
      contextSources: data.contextSources ?? [],
      output: data.output,
      latencyMs: data.latencyMs ?? null,
      tokensIn: data.tokensIn ?? null,
      tokensOut: data.tokensOut ?? null,
      costUsd: data.costUsd ?? null,
      acceptedUnchanged: data.acceptedUnchanged ?? null,
      editedOutput: data.editedOutput ?? null,
      provider: data.provider ?? null,
      fallbackFrom: data.fallbackFrom ?? null,
      status: data.status ?? null,
      errorType: data.errorType ?? null,
    }).returning();
    return rowToAiRun(rows[0]);
  }

  async listAiRunsByOrg(orgId: string, limit = 50, db?: DbRunner): Promise<AiRun[]> {
    const runner = db ?? this.db;
    const rows = await runner.select().from(aiRuns)
      .where(eq(aiRuns.orgId, orgId))
      .orderBy(desc(aiRuns.createdAt))
      .limit(limit);
    return rows.map(rowToAiRun);
  }

  async getAiUsageByOrg(orgId: string, db?: DbRunner): Promise<AiUsageSummary> {
    const runner = db ?? this.db;
    const totals = await runner.select({
      calls: count(),
      tokensIn: sum(aiRuns.tokensIn),
      tokensOut: sum(aiRuns.tokensOut),
      costUsd: sum(aiRuns.costUsd),
    }).from(aiRuns).where(eq(aiRuns.orgId, orgId));

    const byProvider = await runner.select({
      provider: aiRuns.provider,
      calls: count(),
      tokensIn: sum(aiRuns.tokensIn),
      tokensOut: sum(aiRuns.tokensOut),
    }).from(aiRuns).where(eq(aiRuns.orgId, orgId)).groupBy(aiRuns.provider);

    return {
      totalCalls: Number(totals[0]?.calls ?? 0),
      totalTokensIn: Number(totals[0]?.tokensIn ?? 0),
      totalTokensOut: Number(totals[0]?.tokensOut ?? 0),
      totalCostUsd: Number(totals[0]?.costUsd ?? 0),
      byProvider: byProvider.map((row) => ({
        provider: row.provider,
        calls: Number(row.calls ?? 0),
        tokensIn: Number(row.tokensIn ?? 0),
        tokensOut: Number(row.tokensOut ?? 0),
      })),
    };
  }
}
