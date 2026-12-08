import type { TaskContextLink, NewTaskContextLink } from "@/domain/tasks/task-context-link";
import type { DbRunner } from "@/infrastructure/db/transaction";

export interface TaskContextLinkRepository {
  getByTask(taskId: string, db?: DbRunner): Promise<TaskContextLink[]>;
  getByTarget(kind: TaskContextLink["kind"], targetId: string, db?: DbRunner): Promise<TaskContextLink[]>;
  create(data: NewTaskContextLink, db?: DbRunner): Promise<TaskContextLink>;
}
