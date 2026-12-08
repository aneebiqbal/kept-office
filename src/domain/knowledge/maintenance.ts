/**
 * Project knowledge maintenance domain types.
 *
 * Three categories of understanding are maintained per project:
 *  - one project overview (concise, continuously reconciled);
 *  - topic-based detailed knowledge records;
 *  - small structured facts.
 *
 * Every generated record is traceable to one or more source files.
 */

export type KnowledgeSourceType = "manual" | "zip" | "github";

export type SourceFileStatus = "pending" | "processed" | "failed" | "ignored";

export interface SourceFile {
  id: string;
  orgId: string;
  projectId: string;
  sourceType: KnowledgeSourceType;
  path: string;
  contentHash: string;
  repositoryId: string | null;
  repositoryOwner: string | null;
  repositoryName: string | null;
  branch: string | null;
  blobSha: string | null;
  commitSha: string | null;
  status: SourceFileStatus;
  lastProcessedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface ProjectOverview {
  id: string;
  orgId: string;
  projectId: string;
  content: string;
  model: string | null;
  promptVersion: string | null;
  sources: Array<{
    sourceFileId: string;
    path: string;
    commitSha?: string | null;
  }>;
  createdAt: Date;
  updatedAt: Date;
}

export interface KnowledgeProposalProvenance {
  repositoryId: string | null;
  repositoryOwner: string | null;
  repositoryName: string | null;
  branch: string | null;
  commitSha: string | null;
  blobSha: string | null;
  filePath: string;
  lineStart: number | null;
  lineEnd: number | null;
  sourceUrl: string | null;
  detectedAt: string;
}

export type KnowledgeProposalChangeType = "add" | "update" | "archive";
export type KnowledgeProposalStatus = "pending" | "approved" | "rejected";

export interface KnowledgeProposal {
  id: string;
  orgId: string;
  projectId: string;
  changeType: KnowledgeProposalChangeType;
  kind: "fact" | "knowledge";
  targetFactId: string | null;
  targetKnowledgeId: string | null;
  proposedFactType: string | null;
  proposedFact: string | null;
  proposedTopic: string | null;
  proposedContent: string | null;
  provenance: KnowledgeProposalProvenance;
  rationale: string | null;
  confidence: number;
  status: KnowledgeProposalStatus;
  reviewedBy: string | null;
  reviewedAt: Date | null;
  createdAt: Date;
}
