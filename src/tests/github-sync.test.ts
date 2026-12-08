import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Repositories } from "@/application/services";
import type { AiExecutor, AiTask } from "@/infrastructure/ai/router";
import type * as GitHubModule from "@/infrastructure/github";
import { GitHubSyncService } from "@/application/github/sync-service";
import { ProjectKnowledgeService } from "@/application/knowledge/project-knowledge-service";
import { MockGitHubRepository } from "@/infrastructure/repositories/mock/github";
import { MockKnowledgeMaintenanceRepository } from "@/infrastructure/repositories/mock/knowledge-maintenance";
import { GitHubError } from "@/infrastructure/github/errors";

const state = vi.hoisted(() => ({
  client: {} as Record<string, unknown>,
}));

vi.mock("@/infrastructure/github", async (importOriginal) => {
  const actual = await importOriginal<typeof GitHubModule>();
  return { ...actual, getGitHubClient: () => state.client };
});

const ORG_ID = "org-1";
const PROJECT_ID = "proj-1";
const INSTALLATION_ID = "999";
const MAIN_SHA = "1111111111111111111111111111111111111111";
const NEW_SHA = "2222222222222222222222222222222222222222";

function executor(): AiExecutor {
  return {
    generateText: async (task: AiTask) => ({
      text: "",
      inputTokens: 0,
      outputTokens: 0,
      model: "mock",
      provider: "mock",
      task,
    }),
    generateStructured: (async <T,>(_task: AiTask) => ({
      data: {} as T,
      inputTokens: 0,
      outputTokens: 0,
      model: "mock",
      provider: "mock",
      task: _task,
    })) as AiExecutor["generateStructured"],
  };
}

function repos(): Repositories {
  return {
    github: new MockGitHubRepository(),
    knowledgeMaintenance: new MockKnowledgeMaintenanceRepository(),
  } as unknown as Repositories;
}

async function seed(options: {
  lastSyncedSha?: string | null;
  beforeSha?: string | null;
  afterSha: string;
}) {
  const repositories = repos();
  await repositories.github.upsertIntegration({
    orgId: ORG_ID,
    projectId: PROJECT_ID,
    installationId: INSTALLATION_ID,
    externalRepoId: "501",
    repositoryOwner: "acme",
    repositoryName: "web",
    defaultBranch: "main",
  });
  if (options.lastSyncedSha) {
    await repositories.github.updateIntegrationSyncState(PROJECT_ID, {
      lastSyncedSha: options.lastSyncedSha,
    });
  }
  const job = await repositories.github.createSyncJob({
    orgId: ORG_ID,
    projectId: PROJECT_ID,
    installationId: INSTALLATION_ID,
    repositoryId: "501",
    repositoryOwner: "acme",
    repositoryName: "web",
    branch: "main",
    beforeSha: options.beforeSha ?? null,
    afterSha: options.afterSha,
    forced: false,
  });

  const service = new GitHubSyncService(
    repositories,
    new ProjectKnowledgeService(repositories, executor()),
  );
  return { repositories, job, service };
}

describe("GitHubSyncService", () => {
  beforeEach(() => {
    state.client = {};
  });

  it("resolves HEAD to the real branch commit and persists that SHA on initial sync", async () => {
    const getBranchCommit = vi.fn(async () => MAIN_SHA);
    const getTree = vi.fn(async () => [
      { path: "src/a.ts", type: "blob", sha: "blob-a", size: 12 },
      { path: "node_modules/dep/index.js", type: "blob", sha: "blob-b", size: 5 },
    ]);
    const getFileContent = vi.fn(async () => ({
      path: "src/a.ts",
      sha: "blob-a",
      content: "export const a = 1;",
    }));
    state.client = { getBranchCommit, getTree, getFileContent };

    const { repositories, job, service } = await seed({ beforeSha: null, afterSha: "HEAD" });
    await service.processJob(job.id);

    expect(getBranchCommit).toHaveBeenCalledWith("acme", "web", "main", {
      installationId: INSTALLATION_ID,
    });
    // The tree is fetched with the resolved commit, never the literal "HEAD".
    expect(getTree).toHaveBeenCalledWith("acme", "web", MAIN_SHA, {
      installationId: INSTALLATION_ID,
    });
    expect(getFileContent).toHaveBeenCalledWith("acme", "web", "src/a.ts", MAIN_SHA, {
      installationId: INSTALLATION_ID,
    });

    const integration = await repositories.github.getIntegrationByProject(PROJECT_ID);
    expect(integration?.lastSyncedSha).toBe(MAIN_SHA);
    expect(integration?.lastSyncStatus).toBe("success");
    expect(integration?.lastSyncError).toBeNull();

    const completed = await repositories.github.getSyncJob(job.id);
    expect(completed?.status).toBe("completed");
  });

  it("marks an empty repository (no commits) as a clear empty result instead of failing", async () => {
    const getBranchCommit = vi.fn(async () => {
      throw new GitHubError("not_found", "Not Found");
    });
    const getTree = vi.fn(async () => []);
    state.client = { getBranchCommit, getTree };

    const { repositories, job, service } = await seed({ beforeSha: null, afterSha: "HEAD" });
    await service.processJob(job.id);

    const integration = await repositories.github.getIntegrationByProject(PROJECT_ID);
    expect(integration?.lastSyncStatus).toBe("empty");
    expect(integration?.lastSyncError).toContain("empty");
    expect(integration?.lastSyncedSha).toBeNull();
    expect((await repositories.github.getSyncJob(job.id))?.status).toBe("completed");
    expect(getTree).not.toHaveBeenCalled();
  });

  it("handles a repository whose files are all ignored while still recording the commit", async () => {
    const getBranchCommit = vi.fn(async () => MAIN_SHA);
    const getTree = vi.fn(async () => [
      { path: "node_modules/dep/index.js", type: "blob", sha: "blob-b", size: 5 },
    ]);
    const getFileContent = vi.fn(async () => null);
    state.client = { getBranchCommit, getTree, getFileContent };

    const { repositories, job, service } = await seed({ beforeSha: null, afterSha: "HEAD" });
    await service.processJob(job.id);

    const integration = await repositories.github.getIntegrationByProject(PROJECT_ID);
    expect(integration?.lastSyncStatus).toBe("empty");
    expect(integration?.lastSyncError).toContain("No eligible files");
    expect(integration?.lastSyncedSha).toBe(MAIN_SHA);
    expect(getFileContent).not.toHaveBeenCalled();

    const sources = await repositories.knowledgeMaintenance.listSourceFiles(PROJECT_ID);
    expect(sources.map((row) => row.status)).toEqual(["ignored"]);
  });

  it("runs an incremental sync by comparing the previous successful SHA with the new one", async () => {
    const getBranchCommit = vi.fn(async () => MAIN_SHA);
    const compare = vi.fn(async () => ({
      status: "ahead",
      aheadBy: 1,
      behindBy: 0,
      totalCommits: 1,
      commits: [],
      files: [{ filename: "src/a.ts", status: "modified", previousFilename: null }],
    }));
    const getFileContent = vi.fn(async () => ({
      path: "src/a.ts",
      sha: "blob-a2",
      content: "export const a = 2;",
    }));
    state.client = { getBranchCommit, compare, getFileContent };

    const { repositories, job, service } = await seed({
      lastSyncedSha: MAIN_SHA,
      beforeSha: MAIN_SHA,
      afterSha: NEW_SHA,
    });
    await service.processJob(job.id);

    expect(getBranchCommit).not.toHaveBeenCalled();
    expect(compare).toHaveBeenCalledWith("acme", "web", MAIN_SHA, NEW_SHA, {
      installationId: INSTALLATION_ID,
    });
    expect(getFileContent).toHaveBeenCalledWith("acme", "web", "src/a.ts", NEW_SHA, {
      installationId: INSTALLATION_ID,
    });

    const integration = await repositories.github.getIntegrationByProject(PROJECT_ID);
    expect(integration?.lastSyncedSha).toBe(NEW_SHA);
    expect(integration?.lastSyncStatus).toBe("success");
    expect((await repositories.github.getSyncJob(job.id))?.status).toBe("completed");
  });

  it("resolves HEAD for scheduled daily polls and only ingests real changes", async () => {
    const getBranchCommit = vi.fn(async () => MAIN_SHA);
    const compare = vi.fn(async () => ({ files: [], status: "identical" }));
    const getTree = vi.fn(async () => []);
    const getFileContent = vi.fn(async () => null);
    state.client = { getBranchCommit, compare, getTree, getFileContent };

    // Nothing changed remotely: no compare, no tree fetch, no ingestion.
    const unchanged = await seed({
      lastSyncedSha: MAIN_SHA,
      beforeSha: MAIN_SHA,
      afterSha: "HEAD",
    });
    await unchanged.service.processJob(unchanged.job.id);
    expect(compare).not.toHaveBeenCalled();
    expect(getTree).not.toHaveBeenCalled();
    expect((await unchanged.repositories.github.getSyncJob(unchanged.job.id))?.status).toBe("completed");

    // Remote advanced: the resolved SHA is used for the incremental comparison.
    getBranchCommit.mockClear();
    getBranchCommit.mockResolvedValueOnce(NEW_SHA);
    const changed = await seed({
      lastSyncedSha: MAIN_SHA,
      beforeSha: MAIN_SHA,
      afterSha: "HEAD",
    });
    await changed.service.processJob(changed.job.id);
    expect(getBranchCommit).toHaveBeenCalledWith("acme", "web", "main", {
      installationId: INSTALLATION_ID,
    });
    expect(compare).toHaveBeenCalledWith("acme", "web", MAIN_SHA, NEW_SHA, {
      installationId: INSTALLATION_ID,
    });
    const integration = await changed.repositories.github.getIntegrationByProject(PROJECT_ID);
    expect(integration?.lastSyncedSha).toBe(NEW_SHA);
  });

  it("does not update lastSyncedSha when a sync fails", async () => {
    const compare = vi.fn(async () => {
      throw new GitHubError("network", "GitHub request failed (500)");
    });
    state.client = { compare };

    const { repositories, job, service } = await seed({
      lastSyncedSha: MAIN_SHA,
      beforeSha: MAIN_SHA,
      afterSha: NEW_SHA,
    });
    await service.processJob(job.id);

    const integration = await repositories.github.getIntegrationByProject(PROJECT_ID);
    expect(integration?.lastSyncedSha).toBe(MAIN_SHA);
    expect(integration?.lastSyncStatus).toBe("failed");
    expect(integration?.lastSyncError).toContain("500");

    const failed = await repositories.github.getSyncJob(job.id);
    expect(failed?.lastError).toContain("500");
  });
});
