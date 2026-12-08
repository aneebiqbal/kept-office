import type {
  Task,
  NewTask,
  TaskState,
  NewTaskState,
} from "@/domain/tasks/task";
import type { TaskRepository } from "@/infrastructure/repositories/contracts/task";
import { seedTasks, seedTaskStates } from "@/mocks/fixtures/seed-data";
import { generateId } from "@/lib/utils";

export class MockTaskRepository implements TaskRepository {
  private tasks: Map<string, Task> = new Map();
  private states: Map<string, TaskState> = new Map();

  constructor() {
    for (const t of seedTasks) {
      this.tasks.set(t.id, { ...t, checklist: [...t.checklist] });
    }
    for (const s of seedTaskStates) {
      this.states.set(s.taskId, { ...s });
    }
  }

  async getById(id: string): Promise<Task | null> {
    return this.tasks.get(id) ?? null;
  }

  async getByIds(ids: string[]): Promise<Map<string, Task>> {
    const idSet = new Set(ids);
    const map = new Map<string, Task>();
    for (const task of this.tasks.values()) {
      if (idSet.has(task.id)) map.set(task.id, task);
    }
    return map;
  }

  async getByProjectId(projectId: string): Promise<Task[]> {
    return Array.from(this.tasks.values()).filter((t) => t.projectId === projectId);
  }

  async getByProjectIds(projectIds: string[]): Promise<Map<string, Task[]>> {
    const idSet = new Set(projectIds);
    const map = new Map<string, Task[]>();
    for (const t of this.tasks.values()) {
      if (!idSet.has(t.projectId)) continue;
      if (!map.has(t.projectId)) map.set(t.projectId, []);
      map.get(t.projectId)!.push(t);
    }
    return map;
  }

  async getByAssignee(personId: string): Promise<Task[]> {
    return Array.from(this.tasks.values()).filter((t) => t.assignedTo === personId);
  }

  async getByOrgId(orgId: string): Promise<Task[]> {
    return Array.from(this.tasks.values()).filter((t) => t.orgId === orgId);
  }

  async getByOrgAndWeek(orgId: string, weekStart: string): Promise<Task[]> {
    return Array.from(this.tasks.values()).filter(
      (t) => t.orgId === orgId && t.plannedWeek === weekStart,
    );
  }

  async create(data: NewTask): Promise<Task> {
    const task: Task = {
      id: generateId(),
      orgId: data.orgId,
      projectId: data.projectId,
      assignedTo: data.assignedTo,
      createdBy: data.createdBy ?? null,
      type: data.type,
      title: data.title,
      context: data.context ?? null,
      priority: data.priority ?? "normal",
      requiresDailyUpdate: data.requiresDailyUpdate ?? true,
      source: data.source ?? "manual",
      plannedWeek: data.plannedWeek ?? null,
      startDate: data.startDate ?? null,
      dueDate: data.dueDate ?? null,
      checklist: data.checklist ?? [],
      seenAt: undefined,
      acknowledgedAt: undefined,
      startedAt: undefined,
      submittedAt: undefined,
      acknowledgementRequired: data.acknowledgementRequired ?? false,
      createdAt: new Date(),
      updatedAt: new Date(),
      completedAt: null,
    };
    this.tasks.set(task.id, task);
    const state: TaskState = {
      taskId: task.id,
      orgId: task.orgId,
      status: "active",
      lastUpdateAt: null,
      lastUpdateNote: null,
      openBlockerId: null,
      updatedAt: new Date(),
    };
    this.states.set(task.id, state);
    return task;
  }

  async update(id: string, data: Partial<NewTask>): Promise<Task> {
    const task = this.tasks.get(id);
    if (!task) throw new Error(`Task ${id} not found`);
    Object.assign(task, data, { updatedAt: new Date() });
    return task;
  }

  async getState(taskId: string): Promise<TaskState | null> {
    return this.states.get(taskId) ?? null;
  }

  async getStatesByTaskIds(taskIds: string[]): Promise<Map<string, TaskState>> {
    const map = new Map<string, TaskState>();
    for (const id of taskIds) {
      const state = this.states.get(id);
      if (state) map.set(id, { ...state });
    }
    return map;
  }

  async upsertState(data: NewTaskState): Promise<TaskState> {
    const existing = this.states.get(data.taskId);
    if (existing) {
      Object.assign(existing, data, { updatedAt: new Date() });
      return existing;
    }
    const state: TaskState = {
      taskId: data.taskId,
      orgId: data.orgId,
      status: data.status ?? "active",
      lastUpdateAt: data.lastUpdateAt ?? null,
      lastUpdateNote: data.lastUpdateNote ?? null,
      openBlockerId: data.openBlockerId ?? null,
      updatedAt: new Date(),
    };
    this.states.set(data.taskId, state);
    return state;
  }

  async updateState(taskId: string, data: Partial<NewTaskState>): Promise<TaskState> {
    const state = this.states.get(taskId);
    if (!state) throw new Error(`State for task ${taskId} not found`);
    Object.assign(state, data, { updatedAt: new Date() });
    return state;
  }

  async activateDueForAssignee(personId: string, currentWeekStart: string): Promise<number> {
    let promoted = 0;
    for (const task of this.tasks.values()) {
      if (task.assignedTo !== personId) continue;
      if (task.plannedWeek && task.plannedWeek > currentWeekStart) continue;
      const state = this.states.get(task.id);
      if (state && state.status === "planned") {
        state.status = "active";
        state.updatedAt = new Date();
        promoted += 1;
      }
    }
    return promoted;
  }

  async activateDueForOrg(orgId: string, currentWeekStart: string): Promise<number> {
    let promoted = 0;
    for (const task of this.tasks.values()) {
      if (task.orgId !== orgId) continue;
      if (task.plannedWeek && task.plannedWeek > currentWeekStart) continue;
      const state = this.states.get(task.id);
      if (state && state.status === "planned") {
        state.status = "active";
        state.updatedAt = new Date();
        promoted += 1;
      }
    }
    return promoted;
  }

  async markSeen(taskId: string, personId: string): Promise<void> {
    const task = this.tasks.get(taskId);
    if (task && task.assignedTo === personId && !task.seenAt) {
      task.seenAt = new Date();
    }
  }

  async markAcknowledged(taskId: string): Promise<void> {
    const task = this.tasks.get(taskId);
    if (task && !task.acknowledgedAt) {
      task.acknowledgedAt = new Date();
    }
  }

  async markStarted(taskId: string): Promise<void> {
    const task = this.tasks.get(taskId);
    if (task && !task.startedAt) {
      task.startedAt = new Date();
    }
  }

  async markSubmitted(taskId: string): Promise<void> {
    const task = this.tasks.get(taskId);
    if (task && !task.submittedAt) {
      task.submittedAt = new Date();
    }
  }
}
