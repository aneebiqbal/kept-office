import type {
  Task,
  NewTask,
  TaskState,
  NewTaskState,
} from "@/domain/tasks/task";
import type { DbRunner } from "@/infrastructure/db/transaction";

export interface TaskRepository {
  getById(id: string, db?: DbRunner): Promise<Task | null>;
  getByIds(ids: string[], db?: DbRunner): Promise<Map<string, Task>>;
  getByProjectId(projectId: string, db?: DbRunner): Promise<Task[]>;
  getByProjectIds(projectIds: string[], db?: DbRunner): Promise<Map<string, Task[]>>;
  getByAssignee(personId: string, db?: DbRunner): Promise<Task[]>;
  getByOrgId(orgId: string, db?: DbRunner): Promise<Task[]>;
  getByOrgAndWeek(orgId: string, weekStart: string, db?: DbRunner): Promise<Task[]>;
  create(data: NewTask, db?: DbRunner): Promise<Task>;
  update(id: string, data: Partial<NewTask>, db?: DbRunner): Promise<Task>;
  getState(taskId: string, db?: DbRunner): Promise<TaskState | null>;
  getStatesByTaskIds(taskIds: string[], db?: DbRunner): Promise<Map<string, TaskState>>;
  upsertState(data: NewTaskState, db?: DbRunner): Promise<TaskState>;
  updateState(taskId: string, data: Partial<NewTaskState>, db?: DbRunner): Promise<TaskState>;
  /**
   * Lazy activation: promote tasks whose planned week has arrived from "planned" to "active".
   * Returns the number of promoted tasks. Deterministic week rollover without a cron.
   */
  activateDueForAssignee(personId: string, currentWeekStart: string, db?: DbRunner): Promise<number>;
  activateDueForOrg(orgId: string, currentWeekStart: string, db?: DbRunner): Promise<number>;
  markSeen(taskId: string, personId: string, db?: DbRunner): Promise<void>;
  markAcknowledged(taskId: string, db?: DbRunner): Promise<void>;
  markStarted(taskId: string, db?: DbRunner): Promise<void>;
  markSubmitted(taskId: string, db?: DbRunner): Promise<void>;
}
