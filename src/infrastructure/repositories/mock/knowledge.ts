import type { ImportedKnowledge, NewImportedKnowledge } from "@/domain/knowledge/knowledge";
import type { KnowledgeRepository } from "@/infrastructure/repositories/contracts/knowledge";
import { seedImportedKnowledge } from "@/mocks/fixtures/seed-data";
import { generateId } from "@/lib/utils";

export class MockKnowledgeRepository implements KnowledgeRepository {
  private knowledge: Map<string, ImportedKnowledge> = new Map();

  constructor() {
    for (const k of seedImportedKnowledge) {
      this.knowledge.set(k.id, { ...k });
    }
  }

  async getByProject(projectId: string): Promise<ImportedKnowledge[]> {
    return Array.from(this.knowledge.values())
      .filter((k) => k.projectId === projectId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  }

  async getById(id: string): Promise<ImportedKnowledge | null> {
    return this.knowledge.get(id) ?? null;
  }

  async create(data: NewImportedKnowledge): Promise<ImportedKnowledge> {
    const entry: ImportedKnowledge = {
      id: generateId(),
      orgId: data.orgId,
      projectId: data.projectId,
      importId: data.importId ?? null,
      topic: data.topic,
      content: data.content,
      sourceFile: data.sourceFile ?? null,
      tags: data.tags ?? [],
      createdAt: new Date(),
    };
    this.knowledge.set(entry.id, entry);
    return entry;
  }
}
