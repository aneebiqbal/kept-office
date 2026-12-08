import type { TaskUpdate, NewTaskUpdate } from "@/domain/tasks/task-update";
import type { TaskUpdateRepository } from "@/infrastructure/repositories/contracts/task-update";
import { seedTaskUpdates } from "@/mocks/fixtures/seed-data";
import { generateId } from "@/lib/utils";

export class MockTaskUpdateRepository implements TaskUpdateRepository {
  private updates: Map<string, TaskUpdate> = new Map();

  constructor() {
    for (const u of seedTaskUpdates) {
      this.updates.set(u.id, { ...u, waitingOnType: null, waitingOnPersonId: null, editedAt: null });
    }
  }

  async getById(id: string): Promise<TaskUpdate | null> {
    return this.updates.get(id) ?? null;
  }

  async getByTaskAndDate(taskId: string, workDate: string): Promise<TaskUpdate | null> {
    for (const u of this.updates.values()) {
      if (u.taskId === taskId && u.workDate === workDate) return u;
    }
    return null;
  }

  async getByTaskIdsAndDate(taskIds: string[], workDate: string): Promise<TaskUpdate[]> {
    const idSet = new Set(taskIds);
    return Array.from(this.updates.values()).filter(
      (u) => idSet.has(u.taskId) && u.workDate === workDate,
    );
  }

  async getByTaskId(taskId: string): Promise<TaskUpdate[]> {
    return Array.from(this.updates.values())
      .filter((u) => u.taskId === taskId)
      .sort((a, b) => b.workDate.localeCompare(a.workDate));
  }

  async getByPersonAndDate(personId: string, workDate: string): Promise<TaskUpdate[]> {
    return Array.from(this.updates.values()).filter(
      (u) => u.personId === personId && u.workDate === workDate,
    );
  }

  async getByOrgAndDate(orgId: string, workDate: string): Promise<TaskUpdate[]> {
    return Array.from(this.updates.values()).filter(
      (u) => u.orgId === orgId && u.workDate === workDate,
    );
  }

  async create(data: NewTaskUpdate): Promise<TaskUpdate> {
    const update: TaskUpdate = {
      id: generateId(),
      orgId: data.orgId,
      taskId: data.taskId,
      personId: data.personId,
      workDate: data.workDate,
      choice: data.choice,
      note: data.note ?? null,
      waitingOnType: data.waitingOnType ?? null,
      waitingOnPersonId: data.waitingOnPersonId ?? null,
      aiSuggested: data.aiSuggested ?? false,
      createdAt: new Date(),
      editedAt: null,
    };
    this.updates.set(update.id, update);
    return update;
  }

  async edit(id: string, data: { choice: string; note: string | null; waitingOnType?: string | null; waitingOnPersonId?: string | null }): Promise<TaskUpdate> {
    const existing = this.updates.get(id);
    if (!existing) throw new Error("Update not found");
    existing.choice = data.choice as typeof existing.choice;
    existing.note = data.note;
    existing.waitingOnType = data.waitingOnType ?? null;
    existing.waitingOnPersonId = data.waitingOnPersonId ?? null;
    existing.editedAt = new Date();
    return existing;
  }
}
