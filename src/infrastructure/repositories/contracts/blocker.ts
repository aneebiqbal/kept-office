import type { Blocker, NewBlocker } from "@/domain/blockers/blocker";
import type { DbRunner } from "@/infrastructure/db/transaction";

export interface BlockerRepository {
  getById(id: string, db?: DbRunner): Promise<Blocker | null>;
  getByTaskId(taskId: string, db?: DbRunner): Promise<Blocker[]>;
  getByTaskIds(taskIds: string[], db?: DbRunner): Promise<Map<string, Blocker[]>>;
  getOpenByProject(projectId: string, db?: DbRunner): Promise<Blocker[]>;
  getOpenByProjectIds(projectIds: string[], db?: DbRunner): Promise<Map<string, Blocker[]>>;
  getOpenByOrg(orgId: string, db?: DbRunner): Promise<Blocker[]>;
  create(data: NewBlocker, db?: DbRunner): Promise<Blocker>;
  resolve(id: string, db?: DbRunner): Promise<Blocker>;
}
