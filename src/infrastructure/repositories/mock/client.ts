import type {
  Client,
  NewClient,
  ClientCommunicationProfilePatch,
} from "@/domain/clients/client";
import type { ClientRepository } from "@/infrastructure/repositories/contracts/client";
import { seedClients } from "@/mocks/fixtures/seed-data";
import { generateId } from "@/lib/utils";

export class MockClientRepository implements ClientRepository {
  private clients: Map<string, Client> = new Map();

  constructor() {
    for (const c of seedClients) {
      this.clients.set(c.id, { ...c });
    }
  }

  async getById(id: string): Promise<Client | null> {
    return this.clients.get(id) ?? null;
  }

  async getByIds(ids: string[]): Promise<Map<string, Client>> {
    const idSet = new Set(ids);
    const map = new Map<string, Client>();
    for (const c of this.clients.values()) {
      if (idSet.has(c.id)) map.set(c.id, { ...c });
    }
    return map;
  }

  async getByOrgId(orgId: string): Promise<Client[]> {
    return Array.from(this.clients.values()).filter((c) => c.orgId === orgId);
  }

  async getByProjectId(_projectId: string): Promise<Client | null> {
    return Array.from(this.clients.values())[0] ?? null;
  }

  async create(data: NewClient): Promise<Client> {
    const client: Client = {
      id: generateId(),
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
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    this.clients.set(client.id, client);
    return client;
  }

  async update(
    id: string,
    data: ClientCommunicationProfilePatch,
  ): Promise<Client> {
    const client = this.clients.get(id);
    if (!client) throw new Error(`Client ${id} not found`);
    Object.assign(client, data, { updatedAt: new Date() });
    return client;
  }
}
