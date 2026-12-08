import type { Blocker, NewBlocker } from "@/domain/blockers/blocker";
import type { BlockerRepository } from "@/infrastructure/repositories/contracts/blocker";
import { seedBlockers } from "@/mocks/fixtures/seed-data";
import { generateId } from "@/lib/utils";

export class MockBlockerRepository implements BlockerRepository {
  private blockers: Map<string, Blocker> = new Map();

  constructor() {
    for (const b of seedBlockers) {
      this.blockers.set(b.id, { ...b });
    }
  }

  async getById(id: string): Promise<Blocker | null> {
    return this.blockers.get(id) ?? null;
  }

  async getByTaskId(taskId: string): Promise<Blocker[]> {
    return Array.from(this.blockers.values()).filter(
      (b) => b.taskId === taskId,
    );
  }

  async getByTaskIds(taskIds: string[]): Promise<Map<string, Blocker[]>> {
    const idSet = new Set(taskIds);
    const map = new Map<string, Blocker[]>();
    for (const b of this.blockers.values()) {
      if (idSet.has(b.taskId)) {
        if (!map.has(b.taskId)) map.set(b.taskId, []);
        map.get(b.taskId)!.push({ ...b });
      }
    }
    return map;
  }

  async getOpenByProject(projectId: string): Promise<Blocker[]> {
    return Array.from(this.blockers.values()).filter(
      (b) => b.projectId === projectId && b.status === "active",
    );
  }

  async getOpenByProjectIds(projectIds: string[]): Promise<Map<string, Blocker[]>> {
    const idSet = new Set(projectIds);
    const map = new Map<string, Blocker[]>();
    for (const b of this.blockers.values()) {
      if (b.status !== "active" || !idSet.has(b.projectId)) continue;
      if (!map.has(b.projectId)) map.set(b.projectId, []);
      map.get(b.projectId)!.push({ ...b });
    }
    return map;
  }

  async getOpenByOrg(orgId: string): Promise<Blocker[]> {
    return Array.from(this.blockers.values()).filter(
      (b) => b.orgId === orgId && b.status === "active",
    );
  }

  async create(data: NewBlocker): Promise<Blocker> {
    const blocker: Blocker = {
      id: generateId(),
      orgId: data.orgId,
      projectId: data.projectId,
      taskId: data.taskId,
      openedBy: data.openedBy,
      description: data.description,
      waitingOnPersonId: data.waitingOnPersonId ?? null,
      waitingOnType: (data as { waitingOnType?: string }).waitingOnType ?? null,
      status: "active",
      openedAt: new Date(),
      resolvedAt: null,
    };
    this.blockers.set(blocker.id, blocker);
    return blocker;
  }

  async resolve(id: string): Promise<Blocker> {
    const blocker = this.blockers.get(id);
    if (!blocker) throw new Error(`Blocker ${id} not found`);
    blocker.status = "resolved";
    blocker.resolvedAt = new Date();
    return blocker;
  }
}
