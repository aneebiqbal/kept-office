import { eq, and, desc, inArray } from "drizzle-orm";
import type { Commitment, NewCommitment } from "@/domain/commitments/commitment";
import type { CommitmentRepository } from "@/infrastructure/repositories/contracts/commitment";
import { getDb } from "@/infrastructure/db";
import type { DbRunner } from "@/infrastructure/db/transaction";
import { commitments } from "@/infrastructure/db/schema";

function rowToCommitment(row: typeof commitments.$inferSelect): Commitment {
  return {
    id: row.id,
    orgId: row.orgId,
    projectId: row.projectId,
    taskId: row.taskId,
    ownerId: row.ownerId,
    text: row.text,
    dueAt: row.dueAt,
    sourceMessageId: row.sourceMessageId,
    status: row.status as Commitment["status"],
    confirmedByHuman: row.confirmedByHuman,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export class PostgresCommitmentRepository implements CommitmentRepository {
  private db = getDb();

  async getById(id: string, db?: DbRunner): Promise<Commitment | null> {
    const runner = db ?? this.db;
    const rows = await runner.select().from(commitments).where(eq(commitments.id, id)).limit(1);
    return rows[0] ? rowToCommitment(rows[0]) : null;
  }

  async getByProjectId(projectId: string, db?: DbRunner): Promise<Commitment[]> {
    const runner = db ?? this.db;
    const rows = await runner.select().from(commitments)
      .where(eq(commitments.projectId, projectId))
      .orderBy(desc(commitments.createdAt));
    return rows.map(rowToCommitment);
  }

  async getByOwnerId(ownerId: string, db?: DbRunner): Promise<Commitment[]> {
    const runner = db ?? this.db;
    const rows = await runner.select().from(commitments)
      .where(eq(commitments.ownerId, ownerId))
      .orderBy(desc(commitments.createdAt));
    return rows.map(rowToCommitment);
  }

  async getOpenByProject(projectId: string, db?: DbRunner): Promise<Commitment[]> {
    const runner = db ?? this.db;
    const rows = await runner.select().from(commitments)
      .where(and(eq(commitments.projectId, projectId), eq(commitments.status, "open")));
    return rows.map(rowToCommitment);
  }

  async getOpenByProjectIds(projectIds: string[], db?: DbRunner): Promise<Map<string, Commitment[]>> {
    const map = new Map<string, Commitment[]>();
    if (projectIds.length === 0) return map;
    const runner = db ?? this.db;
    const rows = await runner.select().from(commitments)
      .where(and(inArray(commitments.projectId, projectIds), eq(commitments.status, "open")));
    for (const row of rows) {
      if (!map.has(row.projectId)) map.set(row.projectId, []);
      map.get(row.projectId)!.push(rowToCommitment(row));
    }
    return map;
  }

  async getOpenByOrg(orgId: string, db?: DbRunner): Promise<Commitment[]> {
    const runner = db ?? this.db;
    const rows = await runner.select().from(commitments)
      .where(and(eq(commitments.orgId, orgId), eq(commitments.status, "open")));
    return rows.map(rowToCommitment);
  }

  async create(data: NewCommitment, db?: DbRunner): Promise<Commitment> {
    const runner = db ?? this.db;
    const rows = await runner.insert(commitments).values({
      orgId: data.orgId,
      projectId: data.projectId,
      taskId: data.taskId ?? null,
      ownerId: data.ownerId,
      text: data.text,
      dueAt: data.dueAt ?? null,
      sourceMessageId: data.sourceMessageId ?? null,
      status: data.status ?? "open",
      confirmedByHuman: data.confirmedByHuman ?? false,
    }).returning();
    return rowToCommitment(rows[0]);
  }

  async updateStatus(id: string, status: Commitment["status"], db?: DbRunner): Promise<Commitment> {
    const runner = db ?? this.db;
    const rows = await runner.update(commitments)
      .set({ status, updatedAt: new Date() })
      .where(eq(commitments.id, id))
      .returning();
    if (!rows[0]) throw new Error(`Commitment ${id} not found`);
    return rowToCommitment(rows[0]);
  }
}
