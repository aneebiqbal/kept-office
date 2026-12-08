import type { QATask, NewQATask, QAStatus } from "@/domain/qa/qa-task";
import type { QATaskRepository } from "@/infrastructure/repositories/contracts/qa-task";
import { seedQaTasks } from "@/mocks/fixtures/seed-data";
import { generateId } from "@/lib/utils";

export class MockQATaskRepository implements QATaskRepository {
  private tasks: Map<string, QATask> = new Map();

  constructor() {
    for (const t of seedQaTasks) {
      this.tasks.set(t.id, { ...t });
    }
  }

  async getById(id: string): Promise<QATask | null> {
    return this.tasks.get(id) ?? null;
  }

  async getBySourceTask(sourceTaskId: string): Promise<QATask[]> {
    return Array.from(this.tasks.values()).filter((t) => t.sourceTaskId === sourceTaskId);
  }

  async getByAssignee(personId: string): Promise<QATask[]> {
    return Array.from(this.tasks.values()).filter((t) => t.assignedTo === personId);
  }

  async getByOrg(orgId: string): Promise<QATask[]> {
    return Array.from(this.tasks.values()).filter((t) => t.orgId === orgId);
  }

  async getActiveByProject(projectId: string): Promise<QATask[]> {
    return Array.from(this.tasks.values()).filter(
      (t) => t.projectId === projectId && t.status !== "passed" && t.status !== "cancelled",
    );
  }

  async create(data: NewQATask): Promise<QATask> {
    const task: QATask = {
      id: generateId(),
      orgId: data.orgId,
      projectId: data.projectId,
      sourceTaskId: data.sourceTaskId,
      createdBy: data.createdBy,
      assignedTo: data.assignedTo,
      message: data.message,
      status: "pending",
      reasonNotStarted: null,
      deadlineAt: data.deadlineAt ?? null,
      startedAt: null,
      passedAt: null,
      changesRequestedAt: null,
      completedAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    this.tasks.set(task.id, task);
    return task;
  }

  async updateStatus(id: string, status: QAStatus, extra?: Record<string, unknown>): Promise<QATask> {
    const task = this.tasks.get(id);
    if (!task) throw new Error(`QA task ${id} not found`);
    const now = new Date();
    const updates: Partial<QATask> = { status, updatedAt: now };

    if (status === "in_progress" && !task.startedAt) {
      updates.startedAt = now;
    }
    if (status === "passed") {
      updates.passedAt = now;
      updates.completedAt = now;
    }
    if (status === "changes_requested") {
      updates.changesRequestedAt = now;
    }
    if (status === "cancelled") {
      updates.completedAt = now;
    }

    if (extra) {
      Object.assign(updates, extra);
    }

    Object.assign(task, updates);
    return task;
  }

  async updateReason(id: string, reason: string): Promise<QATask> {
    const task = this.tasks.get(id);
    if (!task) throw new Error(`QA task ${id} not found`);
    task.reasonNotStarted = reason;
    task.updatedAt = new Date();
    return task;
  }

  async delete(id: string): Promise<void> {
    this.tasks.delete(id);
  }
}
