import type {
  ActivityEvent,
  NewActivityEvent,
  ExternalEvent,
  NewExternalEvent,
  AiRun,
  NewAiRun,
} from "@/domain/events/event";
import type { DbRunner } from "@/infrastructure/db/transaction";

export interface PaginatedResult<T> {
  items: T[];
  nextCursor: string | null;
  totalCount: number;
}

export interface AiUsageSummary {
  totalCalls: number;
  totalTokensIn: number;
  totalTokensOut: number;
  totalCostUsd: number;
  byProvider: Array<{
    provider: string | null;
    calls: number;
    tokensIn: number;
    tokensOut: number;
  }>;
}

export interface EventRepository {
  getByProject(projectId: string, limit?: number, db?: DbRunner): Promise<ActivityEvent[]>;
  getByProjectIds(projectIds: string[], limit?: number, db?: DbRunner): Promise<Map<string, ActivityEvent[]>>;
  getByProjectPaginated(
    projectId: string,
    cursor?: string | null,
    limit?: number,
    db?: DbRunner,
  ): Promise<PaginatedResult<ActivityEvent>>;
  getByOrg(orgId: string, limit?: number, db?: DbRunner): Promise<ActivityEvent[]>;
  getByTaskAndType(taskId: string, eventType: string, db?: DbRunner): Promise<ActivityEvent[]>;
  create(data: NewActivityEvent, db?: DbRunner): Promise<ActivityEvent>;
  getExternalEvent(source: string, externalEventId: string, db?: DbRunner): Promise<ExternalEvent | null>;
  createExternalEvent(data: NewExternalEvent, db?: DbRunner): Promise<ExternalEvent>;
  markExternalEventProcessed(id: string, normalizedEventId: string, db?: DbRunner): Promise<void>;
  createAiRun(data: NewAiRun, db?: DbRunner): Promise<AiRun>;
  listAiRunsByOrg(orgId: string, limit?: number, db?: DbRunner): Promise<AiRun[]>;
  getAiUsageByOrg(orgId: string, db?: DbRunner): Promise<AiUsageSummary>;
}
