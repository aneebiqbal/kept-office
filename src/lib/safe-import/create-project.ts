import { runInTransaction, type Tx } from "@/infrastructure/db/transaction";
import { sql } from "drizzle-orm";
import {
  projects,
  projectFacts,
  importedKnowledge,
  projectOverviews,
  projectAssignments,
} from "@/infrastructure/db/schema";
import { normalizeKnowledgeTopic } from "@/domain/knowledge/knowledge";
import { generateId } from "@/lib/utils";

/**
 * Import approval creates KNOWLEDGE only:
 * project, facts, imported knowledge, historical context.
 *
 * It NEVER creates tasks, blockers, commitments, or assignments.
 * Pending work stays as knowledge; the admin decides what becomes a task.
 */
export interface CreateProjectInput {
  importId: string;
  orgId: string;
  clientId: string;
  ownerId: string;
  name: string;
  slug: string;
  description: string | null;
  facts: Array<{ fact: string; type: string; confidence: number }>;
  knowledgeEntries: Array<{ topic: string; content: string; source?: string | null }>;
  overview?: string | null;
  tx?: Tx;
}

export async function createProjectFromImport(input: CreateProjectInput): Promise<string> {
  if (input.tx) {
    return insertImportedProject(input.tx, input);
  }
  return runInTransaction(async (tx) => insertImportedProject(tx, input));
}

async function insertImportedProject(tx: Tx, input: CreateProjectInput): Promise<string> {
    await tx.execute(sql`SELECT set_config('app.current_org_id', ${input.orgId}, true)`);

    const projectId = generateId();

    await tx.insert(projects).values({
      id: projectId,
      orgId: input.orgId,
      clientId: input.clientId,
      name: input.name,
      slug: input.slug,
      description: input.description,
      status: "active",
      createdFromLead: false,
      primaryOwnerId: input.ownerId,
    });

    await tx.insert(projectAssignments).values({
      orgId: input.orgId,
      projectId,
      personId: input.ownerId,
      role: "owner",
      assignedBy: input.ownerId,
    });

    for (const fact of input.facts) {
      await tx.insert(projectFacts).values({
        orgId: input.orgId,
        projectId,
        factType: fact.type || "context",
        fact: fact.fact,
        source: "import",
        confidence: fact.confidence || 70,
        addedBy: input.ownerId,
      });
    }

    const entries = input.knowledgeEntries.length > 0
      ? input.knowledgeEntries
      : [{ topic: "notes", content: "No structured knowledge extracted from this import." }];

    for (const knowledge of entries) {
      await tx.insert(importedKnowledge).values({
        orgId: input.orgId,
        projectId,
        importId: input.importId,
        topic: normalizeKnowledgeTopic(knowledge.topic),
        content: knowledge.content,
        sourceFile: knowledge.source,
        tags: [],
      });
    }

    if (input.overview?.trim()) {
      await tx.insert(projectOverviews).values({
        orgId: input.orgId,
        projectId,
        content: input.overview.trim(),
        model: null,
        promptVersion: "knowledge-overview-v1",
        sources: [],
      });
    }

    return projectId;
}
