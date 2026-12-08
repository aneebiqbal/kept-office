import type { TaskUpdate, NewTaskUpdate } from "@/domain/tasks/task-update";
import type { DbRunner } from "@/infrastructure/db/transaction";

export interface TaskUpdateRepository {
  getById(id: string, db?: DbRunner): Promise<TaskUpdate | null>;
  getByTaskAndDate(taskId: string, workDate: string, db?: DbRunner): Promise<TaskUpdate | null>;
  getByTaskIdsAndDate(taskIds: string[], workDate: string, db?: DbRunner): Promise<TaskUpdate[]>;
  getByTaskId(taskId: string, db?: DbRunner): Promise<TaskUpdate[]>;
  getByPersonAndDate(personId: string, workDate: string, db?: DbRunner): Promise<TaskUpdate[]>;
  getByOrgAndDate(orgId: string, workDate: string, db?: DbRunner): Promise<TaskUpdate[]>;
  create(data: NewTaskUpdate, db?: DbRunner): Promise<TaskUpdate>;
  edit(id: string, data: { choice: string; note: string | null; waitingOnType?: string | null; waitingOnPersonId?: string | null }, db?: DbRunner): Promise<TaskUpdate>;
}
