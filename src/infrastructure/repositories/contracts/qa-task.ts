import type { QATask, NewQATask, QAStatus } from "@/domain/qa/qa-task";

export interface QATaskRepository {
  getById(id: string): Promise<QATask | null>;
  getBySourceTask(sourceTaskId: string): Promise<QATask[]>;
  getByAssignee(personId: string): Promise<QATask[]>;
  getByOrg(orgId: string): Promise<QATask[]>;
  getActiveByProject(projectId: string): Promise<QATask[]>;
  create(data: NewQATask): Promise<QATask>;
  updateStatus(id: string, status: QAStatus, extra?: Record<string, unknown>): Promise<QATask>;
  updateReason(id: string, reason: string): Promise<QATask>;
  delete(id: string): Promise<void>;
}
