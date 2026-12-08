import { eq, inArray } from "drizzle-orm";
import type {
  Client,
  NewClient,
  ClientCommunicationProfilePatch,
} from "@/domain/clients/client";
import type { ClientRepository } from "@/infrastructure/repositories/contracts/client";
import { getDb } from "@/infrastructure/db";
import type { DbRunner } from "@/infrastructure/db/transaction";
import { clients } from "@/infrastructure/db/schema";

function rowToClient(row: typeof clients.$inferSelect): Client {
  return {
    id: row.id,
    orgId: row.orgId,
    name: row.name,
    contactName: row.contactName,
    email: row.email,
    technicalLevel: row.technicalLevel as Client["technicalLevel"],
    communicationTone: row.communicationTone as Client["communicationTone"],
    preferredDetail: row.preferredDetail as Client["preferredDetail"],
    preferredLanguage: row.preferredLanguage,
    terminologyNotes: row.terminologyNotes,
    communicationNotes: row.communicationNotes,
    notes: row.notes,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export class PostgresClientRepository implements ClientRepository {
  private db = getDb();

  async getById(id: string, db?: DbRunner): Promise<Client | null> {
    const runner = db ?? this.db;
    const rows = await runner.select().from(clients).where(eq(clients.id, id)).limit(1);
    return rows[0] ? rowToClient(rows[0]) : null;
  }

  async getByIds(ids: string[], db?: DbRunner): Promise<Map<string, Client>> {
    if (ids.length === 0) return new Map();
    const runner = db ?? this.db;
    const rows = await runner.select().from(clients).where(inArray(clients.id, ids));
    const map = new Map<string, Client>();
    for (const row of rows) {
      map.set(row.id, rowToClient(row));
    }
    return map;
  }

  async getByOrgId(orgId: string, db?: DbRunner): Promise<Client[]> {
    const runner = db ?? this.db;
    const rows = await runner.select().from(clients).where(eq(clients.orgId, orgId));
    return rows.map(rowToClient);
  }

  async getByProjectId(projectId: string, db?: DbRunner): Promise<Client | null> {
    const runner = db ?? this.db;
    const { projects } = await import("@/infrastructure/db/schema");
    const projectRows = await runner.select().from(projects).where(eq(projects.id, projectId)).limit(1);
    if (!projectRows[0]) return null;
    return this.getById(projectRows[0].clientId, db);
  }

  async create(data: NewClient, db?: DbRunner): Promise<Client> {
    const runner = db ?? this.db;
    const rows = await runner.insert(clients).values({
      orgId: data.orgId,
      name: data.name,
      contactName: data.contactName,
      email: data.email ?? null,
      technicalLevel: data.technicalLevel ?? "moderate",
      communicationTone: data.communicationTone ?? "professional",
      preferredDetail: data.preferredDetail ?? "balanced",
      preferredLanguage: data.preferredLanguage ?? "en",
      terminologyNotes: data.terminologyNotes ?? null,
      communicationNotes: data.communicationNotes ?? null,
      notes: data.notes ?? null,
    }).returning();
    return rowToClient(rows[0]);
  }

  async update(
    id: string,
    data: ClientCommunicationProfilePatch,
    db?: DbRunner,
  ): Promise<Client> {
    const runner = db ?? this.db;
    const rows = await runner.update(clients)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(clients.id, id))
      .returning();
    if (!rows[0]) throw new Error(`Client ${id} not found`);
    return rowToClient(rows[0]);
  }
}
