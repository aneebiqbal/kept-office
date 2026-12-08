import type { Commitment, NewCommitment } from "@/domain/commitments/commitment";
import type { CommitmentRepository } from "@/infrastructure/repositories/contracts/commitment";
import { seedCommitments } from "@/mocks/fixtures/seed-data";
import { generateId } from "@/lib/utils";

export class MockCommitmentRepository implements CommitmentRepository {
  private commitments: Map<string, Commitment> = new Map();

  constructor() {
    for (const c of seedCommitments) {
      this.commitments.set(c.id, { ...c });
    }
  }

  async getById(id: string): Promise<Commitment | null> {
    return this.commitments.get(id) ?? null;
  }

  async getByProjectId(projectId: string): Promise<Commitment[]> {
    return Array.from(this.commitments.values()).filter((c) => c.projectId === projectId);
  }

  async getByOwnerId(ownerId: string): Promise<Commitment[]> {
    return Array.from(this.commitments.values()).filter((c) => c.ownerId === ownerId);
  }

  async getOpenByProject(projectId: string): Promise<Commitment[]> {
    return Array.from(this.commitments.values()).filter(
      (c) => c.projectId === projectId && c.status === "open",
    );
  }

  async getOpenByProjectIds(projectIds: string[]): Promise<Map<string, Commitment[]>> {
    const idSet = new Set(projectIds);
    const map = new Map<string, Commitment[]>();
    for (const c of this.commitments.values()) {
      if (c.status !== "open" || !idSet.has(c.projectId)) continue;
      if (!map.has(c.projectId)) map.set(c.projectId, []);
      map.get(c.projectId)!.push({ ...c });
    }
    return map;
  }

  async getOpenByOrg(orgId: string): Promise<Commitment[]> {
    return Array.from(this.commitments.values()).filter(
      (c) => c.orgId === orgId && c.status === "open",
    );
  }

  async create(data: NewCommitment): Promise<Commitment> {
    const commitment: Commitment = {
      id: generateId(),
      orgId: data.orgId,
      projectId: data.projectId,
      taskId: data.taskId ?? null,
      ownerId: data.ownerId,
      text: data.text,
      dueAt: data.dueAt ?? null,
      sourceMessageId: data.sourceMessageId ?? null,
      status: data.status ?? "open",
      confirmedByHuman: data.confirmedByHuman ?? false,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    this.commitments.set(commitment.id, commitment);
    return commitment;
  }

  async updateStatus(id: string, status: Commitment["status"]): Promise<Commitment> {
    const commitment = this.commitments.get(id);
    if (!commitment) throw new Error(`Commitment ${id} not found`);
    commitment.status = status;
    commitment.updatedAt = new Date();
    return commitment;
  }
}
