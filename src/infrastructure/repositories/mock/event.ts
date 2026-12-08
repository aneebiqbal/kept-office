import type {
  ActivityEvent,
  NewActivityEvent,
  ExternalEvent,
  NewExternalEvent,
  AiRun,
  NewAiRun,
} from "@/domain/events/event";
import type { EventRepository, PaginatedResult, AiUsageSummary } from "@/infrastructure/repositories/contracts/event";
import { seedActivityEvents } from "@/mocks/fixtures/seed-data";
import { generateId } from "@/lib/utils";

export class MockEventRepository implements EventRepository {
  private events: Map<string, ActivityEvent> = new Map();
  private externalEvents: Map<string, ExternalEvent> = new Map();
  private aiRuns: Map<string, AiRun> = new Map();

  constructor() {
    for (const e of seedActivityEvents) {
      this.events.set(e.id, { ...e });
    }
  }

  async getByProject(projectId: string, limit = 20): Promise<ActivityEvent[]> {
    return Array.from(this.events.values())
      .filter((e) => e.projectId === projectId)
      .sort((a, b) => b.occurredAt.getTime() - a.occurredAt.getTime())
      .slice(0, limit);
  }

  async getByProjectIds(projectIds: string[], limit = 20): Promise<Map<string, ActivityEvent[]>> {
    const idSet = new Set(projectIds);
    const map = new Map<string, ActivityEvent[]>();
    for (const e of this.events.values()) {
      if (!e.projectId || !idSet.has(e.projectId)) continue;
      if (!map.has(e.projectId)) map.set(e.projectId, []);
      map.get(e.projectId)!.push(e);
    }
    for (const [projectId, events] of map) {
      map.set(
        projectId,
        events
          .sort((a, b) => b.occurredAt.getTime() - a.occurredAt.getTime())
          .slice(0, limit),
      );
    }
    return map;
  }

  async getByProjectPaginated(
    projectId: string,
    cursor: string | null = null,
    limit = 20,
  ): Promise<PaginatedResult<ActivityEvent>> {
    let items = Array.from(this.events.values())
      .filter((e) => e.projectId === projectId)
      .sort((a, b) => b.occurredAt.getTime() - a.occurredAt.getTime());
    if (cursor) {
      items = items.filter((e) => e.occurredAt.getTime() < new Date(cursor).getTime());
    }
    const totalCount = items.length;
    const hasMore = items.length > limit;
    const sliced = items.slice(0, limit);
    return {
      items: sliced,
      nextCursor: hasMore ? sliced[sliced.length - 1]?.occurredAt.toISOString() ?? null : null,
      totalCount,
    };
  }

  async getByOrg(orgId: string, limit = 50): Promise<ActivityEvent[]> {
    return Array.from(this.events.values())
      .filter((e) => e.orgId === orgId)
      .sort((a, b) => b.occurredAt.getTime() - a.occurredAt.getTime())
      .slice(0, limit);
  }

  async getByTaskAndType(taskId: string, eventType: string): Promise<ActivityEvent[]> {
    return Array.from(this.events.values())
      .filter((e) => e.taskId === taskId && e.eventType === eventType)
      .sort((a, b) => b.occurredAt.getTime() - a.occurredAt.getTime());
  }

  async create(data: NewActivityEvent): Promise<ActivityEvent> {
    const event: ActivityEvent = {
      id: generateId(),
      orgId: data.orgId,
      projectId: data.projectId ?? null,
      taskId: data.taskId ?? null,
      actorId: data.actorId ?? null,
      eventType: data.eventType,
      payload: data.payload ?? {},
      occurredAt: data.occurredAt ?? new Date(),
    };
    this.events.set(event.id, event);
    return event;
  }

  async getExternalEvent(source: string, externalEventId: string): Promise<ExternalEvent | null> {
    for (const e of this.externalEvents.values()) {
      if (e.source === source && e.externalEventId === externalEventId) return e;
    }
    return null;
  }

  async createExternalEvent(data: NewExternalEvent): Promise<ExternalEvent> {
    const event: ExternalEvent = {
      id: generateId(),
      orgId: data.orgId,
      source: data.source,
      externalEventId: data.externalEventId,
      externalType: data.externalType,
      projectId: data.projectId ?? null,
      rawPayload: data.rawPayload ?? {},
      normalizedEventId: data.normalizedEventId ?? null,
      processed: false,
      receivedAt: new Date(),
    };
    this.externalEvents.set(event.id, event);
    return event;
  }

  async markExternalEventProcessed(id: string, normalizedEventId: string): Promise<void> {
    const event = this.externalEvents.get(id);
    if (!event) throw new Error(`External event ${id} not found`);
    event.processed = true;
    event.normalizedEventId = normalizedEventId;
  }

  async createAiRun(data: NewAiRun): Promise<AiRun> {
    const run: AiRun = {
      id: generateId(),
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
      createdAt: new Date(),
    };
    this.aiRuns.set(run.id, run);
    return run;
  }

  async listAiRunsByOrg(orgId: string, limit = 50): Promise<AiRun[]> {
    return Array.from(this.aiRuns.values())
      .filter((run) => run.orgId === orgId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, limit);
  }

  async getAiUsageByOrg(orgId: string): Promise<AiUsageSummary> {
    const runs = Array.from(this.aiRuns.values()).filter((run) => run.orgId === orgId);
    const byProviderMap = new Map<string, { provider: string | null; calls: number; tokensIn: number; tokensOut: number }>();
    for (const run of runs) {
      const key = run.provider ?? "unknown";
      const entry = byProviderMap.get(key) ?? { provider: run.provider, calls: 0, tokensIn: 0, tokensOut: 0 };
      entry.calls += 1;
      entry.tokensIn += run.tokensIn ?? 0;
      entry.tokensOut += run.tokensOut ?? 0;
      byProviderMap.set(key, entry);
    }
    return {
      totalCalls: runs.length,
      totalTokensIn: runs.reduce((total, run) => total + (run.tokensIn ?? 0), 0),
      totalTokensOut: runs.reduce((total, run) => total + (run.tokensOut ?? 0), 0),
      totalCostUsd: runs.reduce((total, run) => total + (run.costUsd ?? 0), 0),
      byProvider: Array.from(byProviderMap.values()),
    };
  }
}
