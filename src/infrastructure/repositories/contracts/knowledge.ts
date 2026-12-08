import type { ImportedKnowledge, NewImportedKnowledge } from "@/domain/knowledge/knowledge";
import type { DbRunner } from "@/infrastructure/db/transaction";

export interface KnowledgeRepository {
  getByProject(projectId: string, db?: DbRunner): Promise<ImportedKnowledge[]>;
  getById(id: string, db?: DbRunner): Promise<ImportedKnowledge | null>;
  create(data: NewImportedKnowledge, db?: DbRunner): Promise<ImportedKnowledge>;
}
