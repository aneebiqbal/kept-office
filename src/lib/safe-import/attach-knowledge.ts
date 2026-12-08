import { eq, sql } from "drizzle-orm";
import { importedKnowledge, projectFacts, projectOverviews } from "@/infrastructure/db/schema";
import { runInTransaction, type Tx } from "@/infrastructure/db/transaction";
import { normalizeKnowledgeTopic } from "@/domain/knowledge/knowledge";
import { dedupeFacts, dedupeKnowledge } from "@/lib/safe-import/dedupe";

export interface AttachKnowledgeInput {
  importId: string;
  orgId: string;
  projectId: string;
  ownerId: string;
  facts: Array<{ fact: string; type: string; confidence: number }>;
  knowledgeEntries: Array<{ topic: string; content: string; source?: string | null }>;
  overview?: string | null;
  tx?: Tx;
}

export interface AttachKnowledgeResult {
  factsAdded: number;
  knowledgeAdded: number;
  factsSkipped: number;
  knowledgeSkipped: number;
}

/**
 * Attach an approved import to an ALREADY-EXISTING project.
 *
 * It adds facts and knowledge only — never tasks, blockers or commitments —
 * and skips anything that already exists in the project. The project row,
 * client and company are never created or modified.
 */
export async function attachImportToExistingProject(
  input: AttachKnowledgeInput,
): Promise<AttachKnowledgeResult> {
  if (input.tx) {
    return attach(input.tx, input);
  }
  return runInTransaction((tx) => attach(tx, input));
}

async function attach(tx: Tx, input: AttachKnowledgeInput): Promise<AttachKnowledgeResult> {
  await tx.execute(sql`SELECT set_config('app.current_org_id', ${input.orgId}, true)`);

  const existingFacts = await tx.select().from(projectFacts)
    .where(eq(projectFacts.projectId, input.projectId));
  const existingKnowledge = await tx.select().from(importedKnowledge)
    .where(eq(importedKnowledge.projectId, input.projectId));

  const facts = dedupeFacts(input.facts ?? [], existingFacts);
  const knowledge = dedupeKnowledge(input.knowledgeEntries ?? [], existingKnowledge);

  for (const fact of facts.kept) {
    await tx.insert(projectFacts).values({
      orgId: input.orgId,
      projectId: input.projectId,
      factType: fact.type || "context",
      fact: fact.fact,
      source: "import",
      confidence: fact.confidence || 70,
      addedBy: input.ownerId,
    });
  }

  for (const entry of knowledge.kept) {
    await tx.insert(importedKnowledge).values({
      orgId: input.orgId,
      projectId: input.projectId,
      importId: input.importId,
      topic: normalizeKnowledgeTopic(entry.topic),
      content: entry.content,
      sourceFile: entry.source ?? null,
      tags: [],
    });
  }

  if (input.overview?.trim()) {
    await tx.insert(projectOverviews).values({
      orgId: input.orgId,
      projectId: input.projectId,
      content: input.overview.trim(),
      model: null,
      promptVersion: "knowledge-overview-v1",
      sources: [],
    }).onConflictDoUpdate({
      target: [projectOverviews.orgId, projectOverviews.projectId],
      set: { content: input.overview.trim(), updatedAt: new Date() },
    });
  }

  return {
    factsAdded: facts.kept.length,
    knowledgeAdded: knowledge.kept.length,
    factsSkipped: facts.skipped.length,
    knowledgeSkipped: knowledge.skipped.length,
  };
}
