import type { DbRunner } from "@/infrastructure/db/transaction";
import type {
  KnowledgeProposal,
  KnowledgeSourceType,
  ProjectOverview,
  SourceFile,
} from "@/domain/knowledge/maintenance";

export type SourceFileRecord = SourceFile;
export type ProjectOverviewRecord = ProjectOverview;
export type KnowledgeProposalRecord = KnowledgeProposal;

export interface CreateSourceFile {
  orgId: string;
  projectId: string;
  sourceType: KnowledgeSourceType;
  path: string;
  contentHash: string;
  repositoryId?: string | null;
  repositoryOwner?: string | null;
  repositoryName?: string | null;
  branch?: string | null;
  blobSha?: string | null;
  commitSha?: string | null;
}

export interface CreateProposal {
  orgId: string;
  projectId: string;
  changeType: KnowledgeProposal["changeType"];
  kind: KnowledgeProposal["kind"];
  targetFactId?: string | null;
  targetKnowledgeId?: string | null;
  proposedFactType?: string | null;
  proposedFact?: string | null;
  proposedTopic?: string | null;
  proposedContent?: string | null;
  provenance: KnowledgeProposal["provenance"];
  rationale?: string | null;
  confidence?: number;
}

export interface KnowledgeMaintenanceRepository {
  getOverview(projectId: string, db?: DbRunner): Promise<ProjectOverviewRecord | null>;
  upsertOverview(
    orgId: string,
    projectId: string,
    content: string,
    model: string | null,
    promptVersion: string | null,
    sources: ProjectOverview["sources"],
    db?: DbRunner,
  ): Promise<ProjectOverviewRecord>;

  getSourceFile(orgId: string, projectId: string, sourceType: string, path: string, db?: DbRunner): Promise<SourceFileRecord | null>;
  listSourceFiles(projectId: string, db?: DbRunner): Promise<SourceFileRecord[]>;
  createSourceFile(data: CreateSourceFile, db?: DbRunner): Promise<SourceFileRecord>;
  updateSourceFile(
    id: string,
    state: Partial<Pick<SourceFile, "contentHash" | "blobSha" | "commitSha" | "status" | "lastProcessedAt">>,
    db?: DbRunner,
  ): Promise<void>;
  listSourceFilesByCommit(projectId: string, commitSha: string, db?: DbRunner): Promise<SourceFileRecord[]>;

  linkKnowledgeSource(orgId: string, knowledgeId: string, sourceFileId: string, db?: DbRunner): Promise<void>;
  linkFactSource(orgId: string, factId: string, sourceFileId: string, db?: DbRunner): Promise<void>;
  listKnowledgeSources(knowledgeId: string, db?: DbRunner): Promise<SourceFileRecord[]>;
  listFactSources(factId: string, db?: DbRunner): Promise<SourceFileRecord[]>;
  removeKnowledgeSourceLinks(knowledgeId: string, db?: DbRunner): Promise<void>;
  removeFactSourceLinks(factId: string, db?: DbRunner): Promise<void>;

  createProposal(data: CreateProposal, db?: DbRunner): Promise<KnowledgeProposalRecord>;
  listProposals(projectId: string, status?: string, db?: DbRunner): Promise<KnowledgeProposalRecord[]>;
  getProposal(id: string, db?: DbRunner): Promise<KnowledgeProposalRecord | null>;
  reviewProposal(id: string, status: "approved" | "rejected", reviewedBy: string, db?: DbRunner): Promise<void>;

  // Knowledge record maintenance (topic-based detailed knowledge).
  listKnowledge(projectId: string, db?: DbRunner): Promise<Array<{ id: string; topic: string; content: string; sourceType: string; sourceFile: string | null }>>;
  createKnowledge(
    data: { orgId: string; projectId: string; topic: string; content: string; sourceType: string; sourceFile?: string | null },
    db?: DbRunner,
  ): Promise<{ id: string }>;
  updateKnowledge(id: string, patch: { topic?: string; content?: string }, db?: DbRunner): Promise<void>;
  archiveKnowledge(id: string, db?: DbRunner): Promise<void>;

  // Fact maintenance.
  listFacts(projectId: string, db?: DbRunner): Promise<Array<{ id: string; factType: string; fact: string; sourceType: string; confidence: number }>>;
  createFact(
    data: { orgId: string; projectId: string; factType: string; fact: string; sourceType: string; confidence?: number },
    db?: DbRunner,
  ): Promise<{ id: string }>;
  updateFact(id: string, patch: { factType?: string; fact?: string; confidence?: number }, db?: DbRunner): Promise<void>;
  archiveFact(id: string, db?: DbRunner): Promise<void>;
}
