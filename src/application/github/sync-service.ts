import type { Repositories } from "@/application/services";
import type { ProjectIntegration } from "@/infrastructure/repositories/contracts/github";
import { getGitHubClient, GitHubError } from "@/infrastructure/github";
import type {
  IngestFile,
  ProjectKnowledgeService,
} from "@/application/knowledge/project-knowledge-service";
import { isTooLarge, shouldIgnorePath } from "@/lib/ingest/ignore-rules";
import { rankSourcePaths } from "@/application/knowledge/extraction-engine";

/** Upper bound on GitHub content fetches per sync; the shared engine selects the best subset. */
const MAX_FILES_TO_FETCH = 120;
const MAX_CHANGED_FILES = 80;

interface InitialSyncOutcome {
  /** Resolved commit sha, or "" when the repository has no commits. */
  commitSha: string;
  /** Human-readable reason when nothing was ingested, otherwise null. */
  notice: string | null;
}

/**
 * Executes GitHub synchronisation jobs.
 *
 * Repository fetching and AI analysis happen outside database transactions;
 * the resulting knowledge changes are applied in short transactions by the
 * knowledge service. A webhook only enqueues a job — it never calls this.
 */
export class GitHubSyncService {
  constructor(
    private readonly repos: Repositories,
    private readonly knowledge: ProjectKnowledgeService,
  ) {}

  async processJob(jobId: string): Promise<void> {
    const job = await this.repos.github.getSyncJob(jobId);
    if (!job || job.status === "completed" || job.status === "failed") return;

    const integration = await this.repos.github.getIntegrationByProject(job.projectId);
    if (!integration || !integration.active) {
      await this.repos.github.completeSyncJob(job.id, "failed");
      return;
    }

    const client = getGitHubClient();
    const owner = integration.repositoryOwner ?? job.repositoryOwner;
    const name = integration.repositoryName ?? job.repositoryName;
    const branch = job.branch ?? integration.defaultBranch ?? "main";

    try {
      let syncedSha: string | null = integration.lastSyncedSha ?? null;
      let notice: string | null = null;

      // A scheduled poll enqueues `afterSha: "HEAD"` with a real `beforeSha`.
      // Resolve the branch once so daily runs use the cheap incremental path
      // and skip ingestion entirely when the remote SHA is unchanged.
      let targetSha = job.afterSha;
      if (targetSha === "HEAD" && job.beforeSha) {
        targetSha = await client.getBranchCommit(owner, name, branch, {
          installationId: job.installationId,
        });
      }

      const isInitial = !job.beforeSha || job.beforeSha === "HEAD" || job.forced;

      if (!isInitial && targetSha === job.beforeSha) {
        // Nothing changed on the remote branch since the last successful sync.
        await this.repos.github.completeSyncJob(job.id, "completed");
        await this.repos.github.updateIntegrationSyncState(job.projectId, {
          lastSyncedSha: targetSha,
          lastSyncedAt: new Date(),
          lastSyncStatus: "success",
          lastSyncError: null,
        });
        return;
      }

      if (isInitial) {
        // Only pass a resolved SHA when we actually resolved one; otherwise let
        // initialSync resolve "HEAD" itself so empty repositories are detected.
        const resolvedOverride = targetSha === "HEAD" ? undefined : targetSha;
        const outcome = await this.initialSync(job, integration, client, owner, name, branch, resolvedOverride);
        // An empty repository has no commit to record; keep any previous value.
        syncedSha = outcome.commitSha || integration.lastSyncedSha || null;
        notice = outcome.notice;
      } else {
        await this.incrementalSync(job, integration, client, owner, name, branch, targetSha);
        syncedSha = targetSha || integration.lastSyncedSha || null;
      }

      await this.repos.github.completeSyncJob(job.id, "completed");
      await this.repos.github.updateIntegrationSyncState(job.projectId, {
        lastSyncedSha: syncedSha,
        lastSyncedAt: new Date(),
        lastSyncStatus: notice ? "empty" : "success",
        lastSyncError: notice,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "GitHub sync failed";
      await this.repos.github.failSyncJob(job.id, message, 60_000);
      await this.repos.github.updateIntegrationSyncState(job.projectId, {
        lastSyncStatus: "failed",
        lastSyncError: message.slice(0, 1000),
      });
    }
  }

  private async initialSync(
    job: { orgId: string; projectId: string; installationId: string; afterSha: string },
    integration: ProjectIntegration,
    client: ReturnType<typeof getGitHubClient>,
    owner: string,
    name: string,
    branch: string,
    resolvedSha?: string,
  ): Promise<InitialSyncOutcome> {
    // "HEAD" is a job marker, never a commit sha. Resolve the branch to the
    // real commit before fetching the tree or persisting lastSyncedSha.
    let headSha = resolvedSha ?? (job.afterSha === "HEAD" ? "" : job.afterSha);
    if (!headSha) {
      try {
        headSha = await client.getBranchCommit(owner, name, branch, {
          installationId: job.installationId,
        });
      } catch (error) {
        if (error instanceof GitHubError && error.kind === "not_found") {
          return {
            commitSha: "",
            notice: "Repository is empty — there are no commits to synchronise.",
          };
        }
        throw error;
      }
    }

    if (!headSha) {
      return {
        commitSha: "",
        notice: `Could not resolve branch "${branch}" to a commit.`,
      };
    }

    const tree = await client.getTree(owner, name, headSha, { installationId: job.installationId });
    const candidates = tree
      .filter((entry) => entry.type === "blob")
      .map((entry) => ({ path: entry.path, sha: entry.sha, size: entry.size ?? 0 }));

    // Cheap path/size filter first; the shared engine re-ranks and selects the
    // highest-value subset after contents are available.
    const eligible = candidates.filter(
      (entry) => !shouldIgnorePath(entry.path) && !isTooLarge(entry.size),
    );
    const ignored = candidates
      .filter((entry) => !eligible.includes(entry))
      .map((entry) => entry.path);

    if (eligible.length === 0) {
      for (const path of ignored.slice(0, 50)) {
        await this.recordIgnoredFile(job, integration, owner, name, branch, headSha, path);
      }
      return {
        commitSha: headSha,
        notice: "No eligible files to ingest in this repository.",
      };
    }

    const files: IngestFile[] = [];
    for (const entry of rankSourcePaths(eligible).slice(0, MAX_FILES_TO_FETCH)) {
      const content = await client.getFileContent(owner, name, entry.path, headSha, {
        installationId: job.installationId,
      });
      if (content) {
        files.push({ path: content.path, text: content.content, sha: content.sha });
      }
    }

    const result = await this.knowledge.ingestFiles(job.orgId, job.projectId, files, {
      sourceType: "github",
      repositoryId: integration.externalRepoId,
      repositoryOwner: owner,
      repositoryName: name,
      branch,
      commitSha: headSha,
    });

    const ignoredPaths = [...new Set([...ignored, ...result.ignoredPaths])];
    for (const path of ignoredPaths.slice(0, 50)) {
      await this.recordIgnoredFile(job, integration, owner, name, branch, headSha, path);
    }

    return { commitSha: headSha, notice: null };
  }

  private async recordIgnoredFile(
    job: { orgId: string; projectId: string },
    integration: ProjectIntegration,
    owner: string,
    name: string,
    branch: string,
    commitSha: string,
    path: string,
  ): Promise<void> {
    const record = await this.repos.knowledgeMaintenance.createSourceFile({
      orgId: job.orgId,
      projectId: job.projectId,
      sourceType: "github",
      path,
      contentHash: "",
      repositoryId: integration.externalRepoId,
      repositoryOwner: owner,
      repositoryName: name,
      branch,
      commitSha,
    });
    await this.repos.knowledgeMaintenance.updateSourceFile(record.id, { status: "ignored" });
  }

  private async incrementalSync(
    job: { orgId: string; projectId: string; installationId: string; beforeSha: string | null; afterSha: string },
    integration: ProjectIntegration,
    client: ReturnType<typeof getGitHubClient>,
    owner: string,
    name: string,
    branch: string,
    targetSha: string,
  ): Promise<void> {
    if (!job.beforeSha) {
      throw new Error("Incremental sync requires a base commit.");
    }
    const comparison = await client.compare(owner, name, job.beforeSha, targetSha, {
      installationId: job.installationId,
    });

    const files: IngestFile[] = [];
    const removedPaths: string[] = [];

    for (const file of comparison.files.slice(0, MAX_CHANGED_FILES)) {
      if (file.status === "removed") {
        removedPaths.push(file.filename);
        continue;
      }
      const path = file.status === "renamed" && file.previousFilename
        ? file.previousFilename
        : file.filename;
      const content = await client.getFileContent(owner, name, file.filename, targetSha, {
        installationId: job.installationId,
      });
      if (content) {
        files.push({ path: content.path, text: content.content, sha: content.sha });
      }
      void path;
    }

    if (files.length > 0) {
      await this.knowledge.reconcileFiles(job.orgId, job.projectId, files, {
        sourceType: "github",
        repositoryId: integration.externalRepoId,
        repositoryOwner: owner,
        repositoryName: name,
        branch,
        commitSha: targetSha,
      });
    }

    for (const path of removedPaths) {
      const record = await this.repos.knowledgeMaintenance.getSourceFile(
        job.orgId, job.projectId, "github", path,
      );
      if (record) {
        await this.repos.knowledgeMaintenance.updateSourceFile(record.id, { status: "ignored" });
      }
    }
  }
}
