import { eq, desc } from "drizzle-orm";
import type { ImportedKnowledge } from "@/domain/knowledge/knowledge";
import type { KnowledgeRepository } from "@/infrastructure/repositories/contracts/knowledge";
import { getDb } from "@/infrastructure/db";
import type { DbRunner } from "@/infrastructure/db/transaction";
import { importedKnowledge } from "@/infrastructure/db/schema";

function rowToKnowledge(row: typeof importedKnowledge.$inferSelect): ImportedKnowledge {
  return {
    id: row.id,
    orgId: row.orgId,
    projectId: row.projectId,
    importId: row.importId,
    topic: row.topic,
    content: row.content,
    sourceFile: row.sourceFile,
    tags: (row.tags as string[]) ?? [],
    createdAt: row.createdAt,
  };
}

export class PostgresKnowledgeRepository implements KnowledgeRepository {
  private db = getDb();

  async getByProject(projectId: string, db?: DbRunner): Promise<ImportedKnowledge[]> {
    const runner = db ?? this.db;
    const rows = await runner.select().from(importedKnowledge)
      .where(eq(importedKnowledge.projectId, projectId))
      .orderBy(desc(importedKnowledge.createdAt));
    return rows.map(rowToKnowledge);
  }

  async getById(id: string, db?: DbRunner): Promise<ImportedKnowledge | null> {
    const runner = db ?? this.db;
    const rows = await runner.select().from(importedKnowledge)
      .where(eq(importedKnowledge.id, id))
      .limit(1);
    return rows[0] ? rowToKnowledge(rows[0]) : null;
  }

  async create(data: Parameters<KnowledgeRepository["create"]>[0], db?: DbRunner): Promise<ImportedKnowledge> {
    const runner = db ?? this.db;
    const rows = await runner.insert(importedKnowledge).values({
      orgId: data.orgId,
      projectId: data.projectId,
      importId: data.importId ?? null,
      topic: data.topic,
      content: data.content,
      sourceFile: data.sourceFile ?? null,
      tags: data.tags ?? [],
    }).returning();
    return rowToKnowledge(rows[0]);
  }
}
