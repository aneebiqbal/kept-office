import type { TaskContextLink, NewTaskContextLink } from "@/domain/tasks/task-context-link";
import type { TaskContextLinkRepository } from "@/infrastructure/repositories/contracts/task-context-link";
import { generateId } from "@/lib/utils";

export class MockTaskContextLinkRepository implements TaskContextLinkRepository {
  private links: Map<string, TaskContextLink> = new Map();

  async getByTask(taskId: string): Promise<TaskContextLink[]> {
    return Array.from(this.links.values())
      .filter((l) => l.taskId === taskId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  }

  async getByTarget(kind: TaskContextLink["kind"], targetId: string): Promise<TaskContextLink[]> {
    return Array.from(this.links.values()).filter(
      (l) => l.kind === kind && l.targetId === targetId,
    );
  }

  async create(data: NewTaskContextLink): Promise<TaskContextLink> {
    const link: TaskContextLink = {
      id: generateId(),
      orgId: data.orgId,
      taskId: data.taskId,
      kind: data.kind,
      targetId: data.targetId ?? null,
      label: data.label,
      url: data.url ?? null,
      createdBy: data.createdBy ?? null,
      createdAt: new Date(),
    };
    this.links.set(link.id, link);
    return link;
  }
}
