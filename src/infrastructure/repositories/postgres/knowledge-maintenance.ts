import { and, desc, eq } from "drizzle-orm";
import type { DbRunner } from "@/infrastructure/db/transaction";
import { getDb } from "@/infrastructure/db";
import {
  importedKnowledge,
  importedKnowledgeSources,
  knowledgeProposals,
  projectFacts,
  projectFactSources,
  projectOverviews,
  sourceFiles,
} from "@/infrastructure/db/schema";
import type {
  CreateProposal,
  CreateSourceFile,
  KnowledgeMaintenanceRepository,
  KnowledgeProposalRecord,
  ProjectOverviewRecord,
  SourceFileRecord,
} from "@/infrastructure/repositories/contracts/knowledge-maintenance";
import type {
  KnowledgeProposal,
  ProjectOverview,
  SourceFile,
} from "@/domain/knowledge/maintenance";

function rowToOverview(row: typeof projectOverviews.$inferSelect): ProjectOverviewRecord {
  return {
    id: row.id,
    orgId: row.orgId,
    projectId: row.projectId,
    content: row.content,
    model: row.model,
    promptVersion: row.promptVersion,
    sources: (row.sources as ProjectOverview["sources"]) ?? [],
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function rowToSourceFile(row: typeof sourceFiles.$inferSelect): SourceFileRecord {
  return {
    id: row.id,
    orgId: row.orgId,
    projectId: row.projectId,
    sourceType: row.sourceType as SourceFile["sourceType"],
    path: row.path,
    contentHash: row.contentHash,
    repositoryId: row.repositoryId,
    repositoryOwner: row.repositoryOwner,
    repositoryName: row.repositoryName,
    branch: row.branch,
    blobSha: row.blobSha,
    commitSha: row.commitSha,
    status: row.status as SourceFile["status"],
    lastProcessedAt: row.lastProcessedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function rowToProposal(row: typeof knowledgeProposals.$inferSelect): KnowledgeProposalRecord {
  return {
    id: row.id,
    orgId: row.orgId,
    projectId: row.projectId,
    changeType: row.changeType as KnowledgeProposal["changeType"],
    kind: row.kind as KnowledgeProposal["kind"],
    targetFactId: row.targetFactId,
    targetKnowledgeId: row.targetKnowledgeId,
    proposedFactType: row.proposedFactType,
    proposedFact: row.proposedFact,
    proposedTopic: row.proposedTopic,
    proposedContent: row.proposedContent,
    provenance: row.provenance,
    rationale: row.rationale,
    confidence: row.confidence,
    status: row.status as KnowledgeProposal["status"],
    reviewedBy: row.reviewedBy,
    reviewedAt: row.reviewedAt,
    createdAt: row.createdAt,
  };
}

export class PostgresKnowledgeMaintenanceRepository implements KnowledgeMaintenanceRepository {
  private db = getDb();

  async getOverview(projectId: string, db?: DbRunner): Promise<ProjectOverviewRecord | null> {
    const runner = db ?? this.db;
    const rows = await runner.select().from(projectOverviews)
      .where(eq(projectOverviews.projectId, projectId))
      .limit(1);
    return rows[0] ? rowToOverview(rows[0]) : null;
  }

  async upsertOverview(
    orgId: string,
    projectId: string,
    content: string,
    model: string | null,
    promptVersion: string | null,
    sources: ProjectOverview["sources"],
    db?: DbRunner,
  ): Promise<ProjectOverviewRecord> {
    const runner = db ?? this.db;
    const rows = await runner.insert(projectOverviews).values({
      orgId,
      projectId,
      content,
      model,
      promptVersion,
      sources,
    }).onConflictDoUpdate({
      target: [projectOverviews.orgId, projectOverviews.projectId],
      set: { content, model, promptVersion, sources, updatedAt: new Date() },
    }).returning();
    return rowToOverview(rows[0]);
  }

  async getSourceFile(orgId: string, projectId: string, sourceType: string, path: string, db?: DbRunner): Promise<SourceFileRecord | null> {
    const runner = db ?? this.db;
    const rows = await runner.select().from(sourceFiles)
      .where(and(
        eq(sourceFiles.orgId, orgId),
        eq(sourceFiles.projectId, projectId),
        eq(sourceFiles.sourceType, sourceType),
        eq(sourceFiles.path, path),
      ))
      .limit(1);
    return rows[0] ? rowToSourceFile(rows[0]) : null;
  }

  async listSourceFiles(projectId: string, db?: DbRunner): Promise<SourceFileRecord[]> {
    const runner = db ?? this.db;
    const rows = await runner.select().from(sourceFiles)
      .where(eq(sourceFiles.projectId, projectId))
      .orderBy(desc(sourceFiles.createdAt));
    return rows.map(rowToSourceFile);
  }

  async createSourceFile(data: CreateSourceFile, db?: DbRunner): Promise<SourceFileRecord> {
    const runner = db ?? this.db;
    const rows = await runner.insert(sourceFiles).values({
      orgId: data.orgId,
      projectId: data.projectId,
      sourceType: data.sourceType,
      path: data.path,
      contentHash: data.contentHash,
      repositoryId: data.repositoryId ?? null,
      repositoryOwner: data.repositoryOwner ?? null,
      repositoryName: data.repositoryName ?? null,
      branch: data.branch ?? null,
      blobSha: data.blobSha ?? null,
      commitSha: data.commitSha ?? null,
    }).onConflictDoUpdate({
      target: [sourceFiles.orgId, sourceFiles.projectId, sourceFiles.sourceType, sourceFiles.path],
      set: {
        contentHash: data.contentHash,
        repositoryId: data.repositoryId ?? null,
        repositoryOwner: data.repositoryOwner ?? null,
        repositoryName: data.repositoryName ?? null,
        branch: data.branch ?? null,
        blobSha: data.blobSha ?? null,
        commitSha: data.commitSha ?? null,
        updatedAt: new Date(),
      },
    }).returning();
    return rowToSourceFile(rows[0]);
  }

  async updateSourceFile(
    id: string,
    state: Partial<Pick<SourceFile, "contentHash" | "blobSha" | "commitSha" | "status" | "lastProcessedAt">>,
    db?: DbRunner,
  ): Promise<void> {
    const runner = db ?? this.db;
    await runner.update(sourceFiles)
      .set({ ...state, updatedAt: new Date() })
      .where(eq(sourceFiles.id, id));
  }

  async listSourceFilesByCommit(projectId: string, commitSha: string, db?: DbRunner): Promise<SourceFileRecord[]> {
    const runner = db ?? this.db;
    const rows = await runner.select().from(sourceFiles)
      .where(and(eq(sourceFiles.projectId, projectId), eq(sourceFiles.commitSha, commitSha)));
    return rows.map(rowToSourceFile);
  }

  async linkKnowledgeSource(orgId: string, knowledgeId: string, sourceFileId: string, db?: DbRunner): Promise<void> {
    const runner = db ?? this.db;
    await runner.insert(importedKnowledgeSources).values({
      orgId,
      knowledgeId,
      sourceFileId,
    }).onConflictDoNothing();
  }

  async linkFactSource(orgId: string, factId: string, sourceFileId: string, db?: DbRunner): Promise<void> {
    const runner = db ?? this.db;
    await runner.insert(projectFactSources).values({
      orgId,
      factId,
      sourceFileId,
    }).onConflictDoNothing();
  }

  async listKnowledgeSources(knowledgeId: string, db?: DbRunner): Promise<SourceFileRecord[]> {
    const runner = db ?? this.db;
    const rows = await runner.select({ file: sourceFiles })
      .from(importedKnowledgeSources)
      .innerJoin(sourceFiles, eq(importedKnowledgeSources.sourceFileId, sourceFiles.id))
      .where(eq(importedKnowledgeSources.knowledgeId, knowledgeId));
    return rows.map((row) => rowToSourceFile(row.file));
  }

  async listFactSources(factId: string, db?: DbRunner): Promise<SourceFileRecord[]> {
    const runner = db ?? this.db;
    const rows = await runner.select({ file: sourceFiles })
      .from(projectFactSources)
      .innerJoin(sourceFiles, eq(projectFactSources.sourceFileId, sourceFiles.id))
      .where(eq(projectFactSources.factId, factId));
    return rows.map((row) => rowToSourceFile(row.file));
  }

  async removeKnowledgeSourceLinks(knowledgeId: string, db?: DbRunner): Promise<void> {
    const runner = db ?? this.db;
    await runner.delete(importedKnowledgeSources).where(eq(importedKnowledgeSources.knowledgeId, knowledgeId));
  }

  async removeFactSourceLinks(factId: string, db?: DbRunner): Promise<void> {
    const runner = db ?? this.db;
    await runner.delete(projectFactSources).where(eq(projectFactSources.factId, factId));
  }

  async createProposal(data: CreateProposal, db?: DbRunner): Promise<KnowledgeProposalRecord> {
    const runner = db ?? this.db;
    const rows = await runner.insert(knowledgeProposals).values({
      orgId: data.orgId,
      projectId: data.projectId,
      changeType: data.changeType,
      kind: data.kind,
      targetFactId: data.targetFactId ?? null,
      targetKnowledgeId: data.targetKnowledgeId ?? null,
      proposedFactType: data.proposedFactType ?? null,
      proposedFact: data.proposedFact ?? null,
      proposedTopic: data.proposedTopic ?? null,
      proposedContent: data.proposedContent ?? null,
      provenance: data.provenance,
      rationale: data.rationale ?? null,
      confidence: data.confidence ?? 70,
    }).returning();
    return rowToProposal(rows[0]);
  }

  async listProposals(projectId: string, status?: string, db?: DbRunner): Promise<KnowledgeProposalRecord[]> {
    const runner = db ?? this.db;
    const conditions = [eq(knowledgeProposals.projectId, projectId)];
    if (status) conditions.push(eq(knowledgeProposals.status, status));
    const rows = await runner.select().from(knowledgeProposals)
      .where(and(...conditions))
      .orderBy(desc(knowledgeProposals.createdAt));
    return rows.map(rowToProposal);
  }

  async getProposal(id: string, db?: DbRunner): Promise<KnowledgeProposalRecord | null> {
    const runner = db ?? this.db;
    const rows = await runner.select().from(knowledgeProposals).where(eq(knowledgeProposals.id, id)).limit(1);
    return rows[0] ? rowToProposal(rows[0]) : null;
  }

  async reviewProposal(id: string, status: "approved" | "rejected", reviewedBy: string, db?: DbRunner): Promise<void> {
    const runner = db ?? this.db;
    await runner.update(knowledgeProposals)
      .set({ status, reviewedBy, reviewedAt: new Date(), updatedAt: new Date() })
      .where(eq(knowledgeProposals.id, id));
  }

  async listKnowledge(projectId: string, db?: DbRunner): Promise<Array<{ id: string; topic: string; content: string; sourceType: string; sourceFile: string | null }>> {
    const runner = db ?? this.db;
    const rows = await runner.select().from(importedKnowledge)
      .where(eq(importedKnowledge.projectId, projectId))
      .orderBy(desc(importedKnowledge.createdAt));
    return rows.map((row) => ({
      id: row.id,
      topic: row.topic,
      content: row.content,
      sourceType: row.sourceType,
      sourceFile: row.sourceFile,
    }));
  }

  async createKnowledge(
    data: { orgId: string; projectId: string; topic: string; content: string; sourceType: string; sourceFile?: string | null },
    db?: DbRunner,
  ): Promise<{ id: string }> {
    const runner = db ?? this.db;
    const rows = await runner.insert(importedKnowledge).values({
      orgId: data.orgId,
      projectId: data.projectId,
      importId: null,
      topic: data.topic,
      content: data.content,
      sourceFile: data.sourceFile ?? null,
      sourceType: data.sourceType,
      tags: [],
    }).returning({ id: importedKnowledge.id });
    return { id: rows[0].id };
  }

  async updateKnowledge(id: string, patch: { topic?: string; content?: string }, db?: DbRunner): Promise<void> {
    const runner = db ?? this.db;
    await runner.update(importedKnowledge)
      .set({ ...patch, updatedAt: new Date() })
      .where(eq(importedKnowledge.id, id));
  }

  async archiveKnowledge(id: string, db?: DbRunner): Promise<void> {
    const runner = db ?? this.db;
    await this.removeKnowledgeSourceLinks(id, runner);
    await runner.delete(importedKnowledge).where(eq(importedKnowledge.id, id));
  }

  async listFacts(projectId: string, db?: DbRunner): Promise<Array<{ id: string; factType: string; fact: string; sourceType: string; confidence: number }>> {
    const runner = db ?? this.db;
    const rows = await runner.select().from(projectFacts)
      .where(eq(projectFacts.projectId, projectId))
      .orderBy(desc(projectFacts.createdAt));
    return rows.map((row) => ({
      id: row.id,
      factType: row.factType,
      fact: row.fact,
      sourceType: row.sourceType,
      confidence: row.confidence,
    }));
  }

  async createFact(
    data: { orgId: string; projectId: string; factType: string; fact: string; sourceType: string; confidence?: number },
    db?: DbRunner,
  ): Promise<{ id: string }> {
    const runner = db ?? this.db;
    const rows = await runner.insert(projectFacts).values({
      orgId: data.orgId,
      projectId: data.projectId,
      factType: data.factType,
      fact: data.fact,
      sourceType: data.sourceType,
      source: data.sourceType,
      confidence: data.confidence ?? 80,
    }).returning({ id: projectFacts.id });
    return { id: rows[0].id };
  }

  async updateFact(id: string, patch: { factType?: string; fact?: string; confidence?: number }, db?: DbRunner): Promise<void> {
    const runner = db ?? this.db;
    await runner.update(projectFacts)
      .set({ ...patch, updatedAt: new Date() })
      .where(eq(projectFacts.id, id));
  }

  async archiveFact(id: string, db?: DbRunner): Promise<void> {
    const runner = db ?? this.db;
    await this.removeFactSourceLinks(id, runner);
    await runner.delete(projectFacts).where(eq(projectFacts.id, id));
  }
}
