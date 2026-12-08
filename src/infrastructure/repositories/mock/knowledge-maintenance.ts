import { generateId } from "@/lib/utils";
import type {
  CreateProposal,
  CreateSourceFile,
  KnowledgeMaintenanceRepository,
  KnowledgeProposalRecord,
  ProjectOverviewRecord,
  SourceFileRecord,
} from "@/infrastructure/repositories/contracts/knowledge-maintenance";
import type {
  ProjectOverview,
  SourceFile,
} from "@/domain/knowledge/maintenance";

function now(): Date {
  return new Date();
}

export class MockKnowledgeMaintenanceRepository implements KnowledgeMaintenanceRepository {
  private overviews: ProjectOverviewRecord[] = [];
  private sourceFiles: SourceFileRecord[] = [];
  private knowledgeLinks: Array<{ knowledgeId: string; sourceFileId: string }> = [];
  private factLinks: Array<{ factId: string; sourceFileId: string }> = [];
  private proposals: KnowledgeProposalRecord[] = [];
  private knowledgeRecords: Array<{
    id: string;
    orgId: string;
    projectId: string;
    topic: string;
    content: string;
    sourceType: string;
    sourceFile: string | null;
  }> = [];
  private factRecords: Array<{
    id: string;
    orgId: string;
    projectId: string;
    factType: string;
    fact: string;
    sourceType: string;
    confidence: number;
  }> = [];

  async getOverview(projectId: string): Promise<ProjectOverviewRecord | null> {
    return this.overviews.find((row) => row.projectId === projectId) ?? null;
  }

  async upsertOverview(
    orgId: string,
    projectId: string,
    content: string,
    model: string | null,
    promptVersion: string | null,
    sources: ProjectOverview["sources"],
  ): Promise<ProjectOverviewRecord> {
    const timestamp = now();
    const existing = this.overviews.find((row) => row.projectId === projectId);
    if (existing) {
      Object.assign(existing, { orgId, content, model, promptVersion, sources, updatedAt: timestamp });
      return { ...existing };
    }
    const row: ProjectOverviewRecord = {
      id: generateId(),
      orgId,
      projectId,
      content,
      model,
      promptVersion,
      sources,
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    this.overviews.push(row);
    return { ...row };
  }

  async getSourceFile(orgId: string, projectId: string, sourceType: string, path: string): Promise<SourceFileRecord | null> {
    return this.sourceFiles.find(
      (row) =>
        row.orgId === orgId &&
        row.projectId === projectId &&
        row.sourceType === sourceType &&
        row.path === path,
    ) ?? null;
  }

  async listSourceFiles(projectId: string): Promise<SourceFileRecord[]> {
    return this.sourceFiles.filter((row) => row.projectId === projectId);
  }

  async createSourceFile(data: CreateSourceFile): Promise<SourceFileRecord> {
    const timestamp = now();
    const existing = await this.getSourceFile(data.orgId, data.projectId, data.sourceType, data.path);
    if (existing) {
      Object.assign(existing, {
        contentHash: data.contentHash,
        repositoryId: data.repositoryId ?? null,
        repositoryOwner: data.repositoryOwner ?? null,
        repositoryName: data.repositoryName ?? null,
        branch: data.branch ?? null,
        blobSha: data.blobSha ?? null,
        commitSha: data.commitSha ?? null,
        updatedAt: timestamp,
      });
      return { ...existing };
    }
    const row: SourceFileRecord = {
      id: generateId(),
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
      status: "pending",
      lastProcessedAt: null,
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    this.sourceFiles.push(row);
    return { ...row };
  }

  async updateSourceFile(
    id: string,
    state: Partial<Pick<SourceFile, "contentHash" | "blobSha" | "commitSha" | "status" | "lastProcessedAt">>,
  ): Promise<void> {
    const row = this.sourceFiles.find((item) => item.id === id);
    if (row) Object.assign(row, state, { updatedAt: now() });
  }

  async listSourceFilesByCommit(projectId: string, commitSha: string): Promise<SourceFileRecord[]> {
    return this.sourceFiles.filter((row) => row.projectId === projectId && row.commitSha === commitSha);
  }

  async linkKnowledgeSource(orgId: string, knowledgeId: string, sourceFileId: string): Promise<void> {
    if (this.knowledgeLinks.some((link) => link.knowledgeId === knowledgeId && link.sourceFileId === sourceFileId)) {
      return;
    }
    this.knowledgeLinks.push({ knowledgeId, sourceFileId });
  }

  async linkFactSource(orgId: string, factId: string, sourceFileId: string): Promise<void> {
    if (this.factLinks.some((link) => link.factId === factId && link.sourceFileId === sourceFileId)) {
      return;
    }
    this.factLinks.push({ factId, sourceFileId });
  }

  async listKnowledgeSources(knowledgeId: string): Promise<SourceFileRecord[]> {
    const ids = new Set(
      this.knowledgeLinks.filter((link) => link.knowledgeId === knowledgeId).map((link) => link.sourceFileId),
    );
    return this.sourceFiles.filter((row) => ids.has(row.id));
  }

  async listFactSources(factId: string): Promise<SourceFileRecord[]> {
    const ids = new Set(
      this.factLinks.filter((link) => link.factId === factId).map((link) => link.sourceFileId),
    );
    return this.sourceFiles.filter((row) => ids.has(row.id));
  }

  async removeKnowledgeSourceLinks(knowledgeId: string): Promise<void> {
    this.knowledgeLinks = this.knowledgeLinks.filter((link) => link.knowledgeId !== knowledgeId);
  }

  async removeFactSourceLinks(factId: string): Promise<void> {
    this.factLinks = this.factLinks.filter((link) => link.factId !== factId);
  }

  async createProposal(data: CreateProposal): Promise<KnowledgeProposalRecord> {
    const timestamp = now();
    const row: KnowledgeProposalRecord = {
      id: generateId(),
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
      status: "pending",
      reviewedBy: null,
      reviewedAt: null,
      createdAt: timestamp,
    };
    this.proposals.push(row);
    return { ...row };
  }

  async listProposals(projectId: string, status?: string): Promise<KnowledgeProposalRecord[]> {
    return this.proposals
      .filter((row) => row.projectId === projectId && (!status || row.status === status))
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  }

  async getProposal(id: string): Promise<KnowledgeProposalRecord | null> {
    return this.proposals.find((row) => row.id === id) ?? null;
  }

  async reviewProposal(id: string, status: "approved" | "rejected", reviewedBy: string): Promise<void> {
    const row = this.proposals.find((item) => item.id === id);
    if (row) {
      row.status = status;
      row.reviewedBy = reviewedBy;
      row.reviewedAt = now();
    }
  }

  async listKnowledge(projectId: string): Promise<Array<{ id: string; topic: string; content: string; sourceType: string; sourceFile: string | null }>> {
    return this.knowledgeRecords
      .filter((row) => row.projectId === projectId)
      .map((row) => ({
        id: row.id,
        topic: row.topic,
        content: row.content,
        sourceType: row.sourceType,
        sourceFile: row.sourceFile,
      }));
  }

  async createKnowledge(
    data: { orgId: string; projectId: string; topic: string; content: string; sourceType: string; sourceFile?: string | null },
  ): Promise<{ id: string }> {
    const row = {
      id: generateId(),
      orgId: data.orgId,
      projectId: data.projectId,
      topic: data.topic,
      content: data.content,
      sourceType: data.sourceType,
      sourceFile: data.sourceFile ?? null,
    };
    this.knowledgeRecords.push(row);
    return { id: row.id };
  }

  async updateKnowledge(id: string, patch: { topic?: string; content?: string }): Promise<void> {
    const row = this.knowledgeRecords.find((item) => item.id === id);
    if (row) {
      if (patch.topic !== undefined) row.topic = patch.topic;
      if (patch.content !== undefined) row.content = patch.content;
    }
  }

  async archiveKnowledge(id: string): Promise<void> {
    this.knowledgeRecords = this.knowledgeRecords.filter((row) => row.id !== id);
    this.knowledgeLinks = this.knowledgeLinks.filter((link) => link.knowledgeId !== id);
  }

  async listFacts(projectId: string): Promise<Array<{ id: string; factType: string; fact: string; sourceType: string; confidence: number }>> {
    return this.factRecords
      .filter((row) => row.projectId === projectId)
      .map((row) => ({
        id: row.id,
        factType: row.factType,
        fact: row.fact,
        sourceType: row.sourceType,
        confidence: row.confidence,
      }));
  }

  async createFact(
    data: { orgId: string; projectId: string; factType: string; fact: string; sourceType: string; confidence?: number },
  ): Promise<{ id: string }> {
    const row = {
      id: generateId(),
      orgId: data.orgId,
      projectId: data.projectId,
      factType: data.factType,
      fact: data.fact,
      sourceType: data.sourceType,
      confidence: data.confidence ?? 80,
    };
    this.factRecords.push(row);
    return { id: row.id };
  }

  async updateFact(id: string, patch: { factType?: string; fact?: string; confidence?: number }): Promise<void> {
    const row = this.factRecords.find((item) => item.id === id);
    if (row) Object.assign(row, patch);
  }

  async archiveFact(id: string): Promise<void> {
    this.factRecords = this.factRecords.filter((row) => row.id !== id);
    this.factLinks = this.factLinks.filter((link) => link.factId !== id);
  }
}
