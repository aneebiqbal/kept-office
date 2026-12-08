import type { Repositories } from "@/application/services";
import type { AiExecutor } from "@/infrastructure/ai/router";
import type {
  KnowledgeProposalProvenance,
  KnowledgeSourceType,
} from "@/domain/knowledge/maintenance";
import { redactSecrets } from "@/lib/safe-import/secret-redactor";
import { factKey, knowledgeKey } from "@/lib/safe-import/dedupe";
import {
  buildExtractionUnits,
  extractProjectUnderstanding,
  formatExtractionUnit,
  prepareExtractionFiles,
  type ExtractionFileInput,
} from "@/application/knowledge/extraction-engine";

export interface IngestFile {
  path: string;
  text: string;
  sha?: string | null;
}

export interface IngestOptions {
  sourceType: KnowledgeSourceType;
  repositoryId?: string | null;
  repositoryOwner?: string | null;
  repositoryName?: string | null;
  branch?: string | null;
  commitSha?: string | null;
}

export interface KnowledgeChange {
  op: "add" | "update" | "archive";
  kind: "fact" | "knowledge";
  targetId?: string;
  factType?: string;
  fact?: string;
  topic?: string;
  content?: string;
  sourceFileId?: string;
  sources?: string[];
  provenance: KnowledgeProposalProvenance;
  rationale?: string;
}

export interface IngestResult {
  knowledgeAdded: number;
  factsAdded: number;
  sourceFiles: number;
  ignoredPaths: string[];
}

const PROVENANCE_LIMIT = 20;

/**
 * Project knowledge maintenance.
 *
 * Retrieval operations (get/search) feed client-reply generation. Maintenance
 * operations (update/ingest/reconcile) are used by ZIP and GitHub ingestion and
 * never run automatically from a webhook.
 */
export class ProjectKnowledgeService {
  constructor(
    private readonly repos: Repositories,
    private readonly ai: AiExecutor,
  ) {}

  // --- Retrieval ---------------------------------------------------------

  async getProjectOverview(projectId: string): Promise<string | null> {
    const overview = await this.repos.knowledgeMaintenance.getOverview(projectId);
    return overview?.content ?? null;
  }

  async searchProjectKnowledge(
    projectId: string,
    query: string,
    limit = 5,
  ): Promise<Array<{ id: string; topic: string; content: string; sourceFile: string | null; score: number }>> {
    const all = await this.repos.knowledgeMaintenance.listKnowledge(projectId);
    const terms = query.toLowerCase().split(/\s+/).filter((term) => term.length > 2);
    if (terms.length === 0) {
      return all.slice(0, limit).map((row) => ({
        id: row.id,
        topic: row.topic,
        content: row.content,
        sourceFile: row.sourceFile,
        score: 1,
      }));
    }

    return all
      .map((row) => {
        const haystack = `${row.topic} ${row.content}`.toLowerCase();
        let score = 0;
        for (const term of terms) {
          if (haystack.includes(term)) score += 1;
        }
        return { id: row.id, topic: row.topic, content: row.content, sourceFile: row.sourceFile, score };
      })
      .filter((row) => row.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, limit);
  }

  async getProjectFacts(projectId: string): Promise<Array<{ id: string; factType: string; fact: string; confidence: number }>> {
    const facts = await this.repos.knowledgeMaintenance.listFacts(projectId);
    return facts.map((fact) => ({
      id: fact.id,
      factType: fact.factType,
      fact: fact.fact,
      confidence: fact.confidence,
    }));
  }

  // --- Maintenance -------------------------------------------------------

  async updateProjectOverview(
    orgId: string,
    projectId: string,
    content: string,
    model: string | null,
    promptVersion: string | null,
    sources: Array<{ sourceFileId: string; path: string; commitSha?: string | null }>,
  ): Promise<void> {
    await this.repos.knowledgeMaintenance.upsertOverview(
      orgId,
      projectId,
      content,
      model,
      promptVersion,
      sources,
    );
  }

  async updateProjectKnowledge(
    orgId: string,
    projectId: string,
    changes: KnowledgeChange[],
  ): Promise<{ applied: number }> {
    let applied = 0;
    for (const change of changes) {
      if (change.kind !== "knowledge") continue;
      if (change.op === "add" && change.topic && change.content) {
        const created = await this.repos.knowledgeMaintenance.createKnowledge({
          orgId,
          projectId,
          topic: change.topic,
          content: change.content,
          sourceType: "github",
          sourceFile: null,
        });
        if (change.sourceFileId) {
          await this.repos.knowledgeMaintenance.linkKnowledgeSource(orgId, created.id, change.sourceFileId);
        }
        applied += 1;
      } else if (change.op === "update" && change.targetId) {
        await this.repos.knowledgeMaintenance.updateKnowledge(change.targetId, {
          topic: change.topic,
          content: change.content,
        });
        applied += 1;
      } else if (change.op === "archive" && change.targetId) {
        await this.repos.knowledgeMaintenance.archiveKnowledge(change.targetId);
        applied += 1;
      }
    }
    return { applied };
  }

  async updateProjectFacts(
    orgId: string,
    projectId: string,
    changes: KnowledgeChange[],
  ): Promise<{ applied: number }> {
    let applied = 0;
    for (const change of changes) {
      if (change.kind !== "fact") continue;
      if (change.op === "add" && change.fact) {
        const created = await this.repos.knowledgeMaintenance.createFact({
          orgId,
          projectId,
          factType: change.factType ?? "context",
          fact: change.fact,
          sourceType: "github",
          confidence: 80,
        });
        if (change.sourceFileId) {
          await this.repos.knowledgeMaintenance.linkFactSource(orgId, created.id, change.sourceFileId);
        }
        applied += 1;
      } else if (change.op === "update" && change.targetId) {
        await this.repos.knowledgeMaintenance.updateFact(change.targetId, {
          factType: change.factType,
          fact: change.fact,
        });
        applied += 1;
      } else if (change.op === "archive" && change.targetId) {
        await this.repos.knowledgeMaintenance.archiveFact(change.targetId);
        applied += 1;
      }
    }
    return { applied };
  }

  // --- Ingestion ---------------------------------------------------------

  /**
   * Ingest files into a project. Used by both ZIP and GitHub adapters.
   * Records source files, extracts knowledge/facts, reconciles against what
   * already exists, and updates the overview.
   */
  async ingestFiles(
    orgId: string,
    projectId: string,
    files: IngestFile[],
    options: IngestOptions,
  ): Promise<IngestResult> {
    const inputs: ExtractionFileInput[] = files.map((file) => ({
      path: file.path,
      text: redactSecrets(file.text),
      sourceType: options.sourceType,
      repositoryId: options.repositoryId ?? null,
      repositoryOwner: options.repositoryOwner ?? null,
      repositoryName: options.repositoryName ?? null,
      branch: options.branch ?? null,
      blobSha: file.sha ?? null,
      commitSha: options.commitSha ?? null,
    }));

    const extracted = await extractProjectUnderstanding(inputs, orgId, this.ai, {
      sourceType: options.sourceType,
    });

    const sourceIdByPath = new Map<string, string>();
    const sourceFileIds: string[] = [];
    for (const file of extracted.processedFiles) {
      const record = await this.repos.knowledgeMaintenance.createSourceFile({
        orgId,
        projectId,
        sourceType: file.sourceType,
        path: file.path,
        contentHash: file.contentHash,
        repositoryId: file.repositoryId,
        repositoryOwner: file.repositoryOwner,
        repositoryName: file.repositoryName,
        branch: file.branch,
        blobSha: file.blobSha,
        commitSha: file.commitSha,
      });
      sourceIdByPath.set(file.path, record.id);
      sourceFileIds.push(record.id);
      await this.repos.knowledgeMaintenance.updateSourceFile(record.id, {
        status: "processed",
        lastProcessedAt: new Date(),
      });
    }

    const existingKnowledge = await this.repos.knowledgeMaintenance.listKnowledge(projectId);
    const existingFacts = await this.repos.knowledgeMaintenance.listFacts(projectId);

    const knowledgeSeen = new Set(existingKnowledge.map((row) => knowledgeKey(row.topic, row.content)));
    const factSeen = new Set(existingFacts.map((row) => factKey(row.fact)));

    const linkSources = async (
      link: (orgId: string, id: string, sourceFileId: string) => Promise<void>,
      id: string,
      entrySources: string[],
    ) => {
      for (const path of entrySources) {
        const sourceId = sourceIdByPath.get(path);
        if (sourceId) await link(orgId, id, sourceId);
      }
    };

    let knowledgeAdded = 0;
    for (const entry of extracted.knowledgeEntries) {
      const topic = entry.topic || "notes";
      const content = entry.content.trim();
      if (!content || knowledgeSeen.has(knowledgeKey(topic, content))) continue;
      const sources = entry.sources?.length
        ? entry.sources
        : entry.source
          ? [entry.source]
          : [];
      const created = await this.repos.knowledgeMaintenance.createKnowledge({
        orgId,
        projectId,
        topic,
        content,
        sourceType: options.sourceType,
        sourceFile: entry.source ?? sources[0] ?? null,
      });
      await linkSources(
        (org, id, sourceId) => this.repos.knowledgeMaintenance.linkKnowledgeSource(org, id, sourceId),
        created.id,
        sources,
      );
      knowledgeSeen.add(knowledgeKey(topic, content));
      knowledgeAdded += 1;
    }

    let factsAdded = 0;
    for (const fact of extracted.facts) {
      const text = fact.fact.trim();
      if (!text || factSeen.has(factKey(text))) continue;
      const sources = fact.sources?.length ? fact.sources : fact.source ? [fact.source] : [];
      const created = await this.repos.knowledgeMaintenance.createFact({
        orgId,
        projectId,
        factType: fact.type || "context",
        fact: text,
        sourceType: options.sourceType,
        confidence: Math.min(100, Math.max(0, fact.confidence ?? 80)),
      });
      await linkSources(
        (org, id, sourceId) => this.repos.knowledgeMaintenance.linkFactSource(org, id, sourceId),
        created.id,
        sources,
      );
      factSeen.add(factKey(text));
      factsAdded += 1;
    }

    if (extracted.overview) {
      await this.repos.knowledgeMaintenance.upsertOverview(
        orgId,
        projectId,
        extracted.overview,
        null,
        "knowledge-overview-v1",
        sourceFileIds.map((id, index) => ({
          sourceFileId: id,
          path: extracted.processedFiles[index]?.path ?? id,
          commitSha: options.commitSha,
        })),
      );
    } else {
      await this.refreshOverview(orgId, projectId, options.sourceType, sourceFileIds);
    }

    return {
      knowledgeAdded,
      factsAdded,
      sourceFiles: files.length,
      ignoredPaths: extracted.ignoredPaths,
    };
  }

  /**
   * Reconcile changed files against existing project knowledge.
   *
   * The AI receives the current overview, knowledge and facts plus the changed
   * file contents, and returns add/update/archive decisions with provenance.
   * Only the decisions are applied; nothing is replaced wholesale.
   */
  async reconcileFiles(
    orgId: string,
    projectId: string,
    files: IngestFile[],
    options: IngestOptions,
  ): Promise<{ proposalsCreated: number; ignoredPaths: string[] }> {
    const inputs: ExtractionFileInput[] = files.map((file) => ({
      path: file.path,
      text: redactSecrets(file.text),
      sourceType: options.sourceType,
      repositoryId: options.repositoryId ?? null,
      repositoryOwner: options.repositoryOwner ?? null,
      repositoryName: options.repositoryName ?? null,
      branch: options.branch ?? null,
      blobSha: file.sha ?? null,
      commitSha: options.commitSha ?? null,
    }));
    const { files: prepared, ignoredPaths } = prepareExtractionFiles(inputs);
    const units = buildExtractionUnits(prepared);

    const sourceFileIds: string[] = [];
    for (const file of prepared) {
      const record = await this.repos.knowledgeMaintenance.createSourceFile({
        orgId,
        projectId,
        sourceType: file.sourceType,
        path: file.path,
        contentHash: file.contentHash,
        repositoryId: file.repositoryId,
        repositoryOwner: file.repositoryOwner,
        repositoryName: file.repositoryName,
        branch: file.branch,
        blobSha: file.blobSha,
        commitSha: file.commitSha,
      });
      sourceFileIds.push(record.id);
      await this.repos.knowledgeMaintenance.updateSourceFile(record.id, {
        status: "processed",
        lastProcessedAt: new Date(),
      });
    }

    const overview = (await this.repos.knowledgeMaintenance.getOverview(projectId))?.content ?? "(none yet)";
    const knowledge = await this.repos.knowledgeMaintenance.listKnowledge(projectId);
    const facts = await this.repos.knowledgeMaintenance.listFacts(projectId);

    const clip = (value: string, max: number) =>
      value.length <= max ? value : `${value.slice(0, max)}…`;

    const buildPrompt = (changedText: string): string => [
      "You reconcile project knowledge after repository changes. Never invent work and never delete manual information.",
      "Return JSON with: overview (string, the reconciled concise project overview), changes: [{op: add|update|archive, kind: fact|knowledge, targetId?, factType?, fact?, topic?, content?, rationale?, confidence?, sourceFiles?: [paths]}].",
      "Rules: keep information still supported by another source; archive only information contradicted or made obsolete by these files; never modify or archive records marked [manual]; attribute every change with sourceFiles.",
      "",
      "CURRENT OVERVIEW:",
      clip(overview, 4000),
      "",
      "CURRENT KNOWLEDGE:",
      knowledge
        .slice(0, 50)
        .map((row) => `[${row.id}]${row.sourceType === "manual" ? "[manual]" : ""} ${clip(row.topic, 60)}: ${clip(row.content, 500)}`)
        .join("\n"),
      "",
      "CURRENT FACTS:",
      facts
        .slice(0, 30)
        .map((row) => `[${row.id}]${row.sourceType === "manual" ? "[manual]" : ""} ${clip(row.factType, 40)}: ${clip(row.fact, 250)}`)
        .join("\n"),
      "",
      "CHANGED FILE GROUPS:",
      changedText,
    ].join("\n");

    // Add whole-file groups until the prompt budget is full; if even one group
    // cannot fit, fall back to that single file (line-truncated) so attribution
    // and path context survive.
    const MAX_RECONCILE_PROMPT = 60_000;
    const singleFallback = prepared[0]
      ? formatExtractionUnit({ key: prepared[0].path, label: prepared[0].path, files: [prepared[0]], truncatedFiles: [] })
      : "";
    let changedFilesText = "";
    for (let count = units.length; count >= 1; count -= 1) {
      const candidate = units.slice(0, count).map(formatExtractionUnit).join("\n\n");
      if (buildPrompt(candidate).length <= MAX_RECONCILE_PROMPT) {
        changedFilesText = candidate;
        break;
      }
    }
    if (!changedFilesText && singleFallback && buildPrompt(singleFallback).length <= MAX_RECONCILE_PROMPT) {
      changedFilesText = singleFallback;
    }

    const prompt = buildPrompt(changedFilesText);

    const result = await this.ai.generateStructured<{
      overview?: string;
      changes?: Array<{
        op: "add" | "update" | "archive";
        kind: "fact" | "knowledge";
        targetId?: string;
        factType?: string;
        fact?: string;
        topic?: string;
        content?: string;
        rationale?: string;
        confidence?: number;
        sourceFiles?: string[];
      }>;
    }>("KNOWLEDGE_SYNC", prompt);

    const changes = (result.data.changes ?? []).slice(0, PROVENANCE_LIMIT);

    if (result.data.overview && result.data.overview.trim()) {
      await this.updateProjectOverview(
        orgId,
        projectId,
        result.data.overview.trim(),
        result.model,
        "knowledge-sync-v1",
        sourceFileIds.map((id, index) => ({
          sourceFileId: id,
          path: prepared[index]?.path ?? id,
          commitSha: options.commitSha,
        })),
      );
    }

    // Proposals are created, never applied automatically. A person must review
    // and approve them before project knowledge changes.
    for (const change of changes) {
      const primarySource = change.sourceFiles?.[0] ?? prepared[0]?.path ?? "repository";
      const provenance: KnowledgeProposalProvenance = {
        repositoryId: options.repositoryId ?? null,
        repositoryOwner: options.repositoryOwner ?? null,
        repositoryName: options.repositoryName ?? null,
        branch: options.branch ?? null,
        commitSha: options.commitSha ?? null,
        blobSha: null,
        filePath: primarySource,
        lineStart: null,
        lineEnd: null,
        sourceUrl: null,
        detectedAt: new Date().toISOString(),
      };

      await this.repos.knowledgeMaintenance.createProposal({
        orgId,
        projectId,
        changeType: change.op,
        kind: change.kind,
        targetFactId: change.kind === "fact" ? change.targetId ?? null : null,
        targetKnowledgeId: change.kind === "knowledge" ? change.targetId ?? null : null,
        proposedFactType: change.kind === "fact" ? change.factType ?? null : null,
        proposedFact: change.kind === "fact" ? change.fact ?? null : null,
        proposedTopic: change.kind === "knowledge" ? change.topic ?? null : null,
        proposedContent: change.kind === "knowledge" ? change.content ?? null : null,
        provenance,
        rationale: change.rationale ?? null,
        confidence: change.confidence ?? 70,
      });
    }

    return { proposalsCreated: changes.length, ignoredPaths };
  }

  /** Apply one approved proposal. Rejected or already-reviewed proposals are ignored. */
  async applyProposal(id: string, reviewedBy: string): Promise<void> {
    const proposal = await this.repos.knowledgeMaintenance.getProposal(id);
    if (!proposal || proposal.status !== "pending") return;

    // Automated ingestion must never modify or delete manually created records.
    if (proposal.changeType === "update" || proposal.changeType === "archive") {
      const manualTarget = proposal.kind === "fact"
        ? (await this.repos.knowledgeMaintenance.listFacts(proposal.projectId))
            .some((row) => row.id === proposal.targetFactId && row.sourceType === "manual")
        : (await this.repos.knowledgeMaintenance.listKnowledge(proposal.projectId))
            .some((row) => row.id === proposal.targetKnowledgeId && row.sourceType === "manual");
      if (manualTarget) {
        await this.repos.knowledgeMaintenance.reviewProposal(id, "rejected", reviewedBy);
        return;
      }
    }

    if (proposal.kind === "fact") {
      await this.updateProjectFacts(proposal.orgId, proposal.projectId, [{
        op: proposal.changeType,
        kind: "fact",
        targetId: proposal.targetFactId ?? undefined,
        factType: proposal.proposedFactType ?? undefined,
        fact: proposal.proposedFact ?? undefined,
        provenance: proposal.provenance,
        rationale: proposal.rationale ?? undefined,
      }]);
    } else {
      await this.updateProjectKnowledge(proposal.orgId, proposal.projectId, [{
        op: proposal.changeType,
        kind: "knowledge",
        targetId: proposal.targetKnowledgeId ?? undefined,
        topic: proposal.proposedTopic ?? undefined,
        content: proposal.proposedContent ?? undefined,
        provenance: proposal.provenance,
        rationale: proposal.rationale ?? undefined,
      }]);
    }

    // Keep the approved record's source attribution even though proposals only
    // carry the primary file path in their provenance.
    if (proposal.changeType === "add") {
      if (proposal.kind === "fact" && proposal.proposedFact) {
        const facts = await this.repos.knowledgeMaintenance.listFacts(proposal.projectId);
        const created = facts.find((row) => row.fact === proposal.proposedFact);
        if (created) await this.linkProvenanceSource(proposal, created.id, "fact");
      }
      if (proposal.kind === "knowledge" && proposal.proposedContent) {
        const knowledge = await this.repos.knowledgeMaintenance.listKnowledge(proposal.projectId);
        const created = knowledge.find((row) => row.content === proposal.proposedContent);
        if (created) await this.linkProvenanceSource(proposal, created.id, "knowledge");
      }
    }

    await this.repos.knowledgeMaintenance.reviewProposal(id, "approved", reviewedBy);
    await this.refreshOverview(proposal.orgId, proposal.projectId, "github", []);
  }

  private async linkProvenanceSource(
    proposal: { orgId: string; projectId: string; provenance: KnowledgeProposalProvenance },
    id: string,
    kind: "fact" | "knowledge",
  ): Promise<void> {
    const filePath = proposal.provenance.filePath;
    if (!filePath || filePath === "repository") return;
    const files = await this.repos.knowledgeMaintenance.listSourceFiles(proposal.projectId);
    const match = files.find((file) => file.path === filePath);
    if (!match) return;
    if (kind === "fact") {
      await this.repos.knowledgeMaintenance.linkFactSource(proposal.orgId, id, match.id);
    } else {
      await this.repos.knowledgeMaintenance.linkKnowledgeSource(proposal.orgId, id, match.id);
    }
  }

  async rejectProposal(id: string, reviewedBy: string): Promise<void> {
    await this.repos.knowledgeMaintenance.reviewProposal(id, "rejected", reviewedBy);
  }

  async listProposals(projectId: string, status = "pending") {
    return this.repos.knowledgeMaintenance.listProposals(projectId, status);
  }

  private async refreshOverview(
    orgId: string,
    projectId: string,
    sourceType: KnowledgeSourceType,
    sourceFileIds: string[],
  ): Promise<void> {
    const existing = await this.repos.knowledgeMaintenance.getOverview(projectId);
    const knowledge = await this.repos.knowledgeMaintenance.listKnowledge(projectId);
    const facts = await this.repos.knowledgeMaintenance.listFacts(projectId);

    const prompt = [
      "Write one concise project overview (purpose, domain, main features, stack, architecture, modules, status, constraints).",
      "Use only the knowledge below. Reply with JSON: {overview: string}.",
      "",
      "KNOWLEDGE:",
      knowledge.map((row) => `- ${row.topic}: ${row.content}`).join("\n"),
      "",
      "FACTS:",
      facts.map((row) => `- ${row.factType}: ${row.fact}`).join("\n"),
      "",
      `SOURCE TYPE: ${sourceType}`,
    ].join("\n");

    try {
      const result = await this.ai.generateStructured<{ overview?: string }>("KNOWLEDGE_SYNC", prompt);
      if (result.data.overview?.trim()) {
        await this.updateProjectOverview(
          orgId,
          projectId,
          result.data.overview.trim(),
          result.model,
          "knowledge-overview-v1",
          sourceFileIds.map((id) => ({ sourceFileId: id, path: id })),
        );
        return;
      }
    } catch {
      // Fall through to a deterministic overview.
    }

    if (!existing) {
      const fallback = [
        "Project overview",
        "",
        "Knowledge:",
        ...knowledge.map((row) => `- ${row.topic}: ${row.content}`),
        "",
        "Facts:",
        ...facts.map((row) => `- ${row.factType}: ${row.fact}`),
      ].join("\n");
      await this.updateProjectOverview(orgId, projectId, fallback, null, "knowledge-overview-v1", []);
    }
  }
}
