import { generateId } from "@/lib/utils";
import type {
  ClaimableJob,
  CreateGitHubInstallation,
  CreateGitHubSyncJob,
  GitHubInstallation,
  GitHubSyncJob,
  ProjectIntegration,
  UpsertProjectIntegration,
} from "@/infrastructure/repositories/contracts/github";
import type { GitHubRepository } from "@/infrastructure/repositories/contracts/github";

export class MockGitHubRepository implements GitHubRepository {
  private installations: GitHubInstallation[] = [];
  private syncJobs: GitHubSyncJob[] = [];
  private integrations: ProjectIntegration[] = [];

  async getInstallation(orgId: string, installationId: string): Promise<GitHubInstallation | null> {
    return this.installations.find(
      (row) => row.orgId === orgId && row.installationId === installationId,
    ) ?? null;
  }

  async listInstallations(orgId: string): Promise<GitHubInstallation[]> {
    return this.installations.filter((row) => row.orgId === orgId);
  }

  async createInstallation(data: CreateGitHubInstallation): Promise<GitHubInstallation> {
    const now = new Date();
    const row: GitHubInstallation = {
      id: generateId(),
      orgId: data.orgId,
      installationId: data.installationId,
      accountLogin: data.accountLogin,
      accountType: data.accountType ?? null,
      accountId: data.accountId ?? null,
      avatarUrl: data.avatarUrl ?? null,
      status: "active",
      createdBy: data.createdBy ?? null,
      createdAt: now,
      updatedAt: now,
    };
    this.installations.push(row);
    return row;
  }

  async updateInstallationStatus(id: string, status: string): Promise<void> {
    const row = this.installations.find((item) => item.id === id);
    if (row) {
      row.status = status;
      row.updatedAt = new Date();
    }
  }

  async updateInstallationStatusByInstallationId(installationId: string, status: string): Promise<void> {
    const row = this.installations.find((item) => item.installationId === installationId);
    if (row) {
      row.status = status;
      row.updatedAt = new Date();
    }
  }

  async deleteInstallation(orgId: string, installationId: string): Promise<void> {
    this.installations = this.installations.filter(
      (row) => !(row.orgId === orgId && row.installationId === installationId),
    );
  }

  async getSyncJob(id: string): Promise<GitHubSyncJob | null> {
    return this.syncJobs.find((row) => row.id === id) ?? null;
  }

  async listSyncJobs(projectId: string): Promise<GitHubSyncJob[]> {
    return this.syncJobs
      .filter((row) => row.projectId === projectId)
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
      .slice(-50);
  }

  async createSyncJob(data: CreateGitHubSyncJob): Promise<GitHubSyncJob> {
    const now = new Date();
    const row: GitHubSyncJob = {
      id: generateId(),
      orgId: data.orgId,
      projectId: data.projectId,
      installationId: data.installationId,
      repositoryId: data.repositoryId,
      repositoryOwner: data.repositoryOwner,
      repositoryName: data.repositoryName,
      branch: data.branch ?? null,
      beforeSha: data.beforeSha ?? null,
      afterSha: data.afterSha,
      forced: data.forced ?? false,
      status: "pending",
      attempts: 0,
      nextAttemptAt: null,
      lastError: null,
      claimedAt: null,
      claimedWorker: null,
      createdAt: now,
      updatedAt: now,
    };
    this.syncJobs.push(row);
    return row;
  }

  async claimNextSyncJob(worker: string): Promise<ClaimableJob | null> {
    const now = new Date();
    const row = this.syncJobs
      .filter((job) => job.status === "pending")
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())[0];
    if (!row) return null;
    row.status = "running";
    row.claimedAt = now;
    row.claimedWorker = worker;
    row.updatedAt = now;
    return {
      job: { ...row },
      commit: async () => {
        row.status = "completed";
        row.claimedAt = null;
        row.claimedWorker = null;
        row.updatedAt = new Date();
      },
      release: async () => {
        row.status = "pending";
        row.claimedAt = null;
        row.claimedWorker = null;
        row.updatedAt = new Date();
      },
    };
  }

  async claimNextSyncJobSystem(worker: string): Promise<ClaimableJob | null> {
    return this.claimNextSyncJob(worker);
  }

  async claimProjectSyncJob(projectId: string, worker: string): Promise<GitHubSyncJob | null> {
    const now = new Date();
    const row = this.syncJobs
      .filter((job) => job.projectId === projectId && job.status === "pending")
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())[0];
    if (!row) return null;
    row.status = "running";
    row.claimedAt = now;
    row.claimedWorker = worker;
    row.updatedAt = now;
    return { ...row };
  }

  async recoverStaleSyncJobs(maxAgeMs: number): Promise<string[]> {
    const cutoff = Date.now() - maxAgeMs;
    const recovered: string[] = [];
    for (const row of this.syncJobs) {
      if (row.status !== "running" || !row.claimedAt) continue;
      if (row.claimedAt.getTime() >= cutoff) continue;
      row.status = "pending";
      row.claimedAt = null;
      row.claimedWorker = null;
      row.updatedAt = new Date();
      recovered.push(row.id);
    }
    return recovered;
  }

  async listActiveIntegrations(): Promise<ProjectIntegration[]> {
    return this.integrations.filter(
      (row) => row.active && row.detectionEnabled && row.installationId && row.externalRepoId,
    );
  }

  async completeSyncJob(id: string, status: string): Promise<void> {
    const row = this.syncJobs.find((job) => job.id === id);
    if (row) {
      row.status = status;
      row.claimedAt = null;
      row.claimedWorker = null;
      row.updatedAt = new Date();
    }
  }

  async failSyncJob(id: string, error: string, retryDelayMs: number): Promise<void> {
    const row = this.syncJobs.find((job) => job.id === id);
    if (!row) return;
    row.attempts += 1;
    row.lastError = error.slice(0, 2000);
    row.status = row.attempts >= 5 ? "failed" : "pending";
    row.nextAttemptAt = new Date(Date.now() + retryDelayMs);
    row.claimedAt = null;
    row.claimedWorker = null;
    row.updatedAt = new Date();
  }

  async getIntegrationByProject(projectId: string): Promise<ProjectIntegration | null> {
    return this.integrations.find((row) => row.projectId === projectId) ?? null;
  }

  async getIntegrationByRepo(orgId: string, installationId: string, repositoryId: string): Promise<ProjectIntegration | null> {
    return this.integrations.find(
      (row) =>
        row.orgId === orgId &&
        row.installationId === installationId &&
        row.externalRepoId === repositoryId,
    ) ?? null;
  }

  async findIntegrationByRepo(installationId: string, repositoryId: string): Promise<ProjectIntegration | null> {
    return this.integrations.find(
      (row) =>
        row.installationId === installationId &&
        row.externalRepoId === repositoryId &&
        row.active,
    ) ?? null;
  }

  async listIntegrations(orgId: string): Promise<ProjectIntegration[]> {
    return this.integrations.filter((row) => row.orgId === orgId);
  }

  async upsertIntegration(data: UpsertProjectIntegration): Promise<ProjectIntegration> {
    const now = new Date();
    const existing = this.integrations.find((row) => row.projectId === data.projectId);
    if (existing) {
      Object.assign(existing, {
        provider: data.provider ?? "github",
        installationId: data.installationId,
        externalRepoId: data.externalRepoId,
        externalAccountId: data.externalAccountId ?? existing.externalAccountId,
        repositoryOwner: data.repositoryOwner,
        repositoryName: data.repositoryName,
        defaultBranch: data.defaultBranch ?? existing.defaultBranch,
        detectionEnabled: data.detectionEnabled ?? true,
        eventTypes: data.eventTypes ?? ["push", "pull_request"],
        active: true,
        updatedAt: now,
      });
      return { ...existing };
    }
    const row: ProjectIntegration = {
      id: generateId(),
      orgId: data.orgId,
      projectId: data.projectId,
      provider: data.provider ?? "github",
      externalAccountId: data.externalAccountId ?? null,
      externalRepoId: data.externalRepoId,
      repositoryOwner: data.repositoryOwner,
      repositoryName: data.repositoryName,
      installationId: data.installationId,
      defaultBranch: data.defaultBranch ?? null,
      detectionEnabled: data.detectionEnabled ?? true,
      eventTypes: data.eventTypes ?? ["push", "pull_request"],
      lastDetectedSha: null,
      lastSyncedSha: null,
      lastDetectedAt: null,
      lastSyncedAt: null,
      lastSyncStatus: null,
      lastSyncError: null,
      active: true,
      createdAt: now,
      updatedAt: now,
    };
    this.integrations.push(row);
    return { ...row };
  }

  async updateIntegrationSyncState(
    id: string,
    state: Partial<Pick<ProjectIntegration, "lastDetectedSha" | "lastSyncedSha" | "lastDetectedAt" | "lastSyncedAt" | "lastSyncStatus" | "lastSyncError">>,
  ): Promise<void> {
    // Callers pass the project id (the Postgres implementation scopes by
    // project_id); accept a row id as well so both remain usable in tests.
    const row = this.integrations.find((item) => item.projectId === id || item.id === id);
    if (row) {
      Object.assign(row, state, { updatedAt: new Date() });
    }
  }

  async deactivateIntegration(projectId: string): Promise<void> {
    const row = this.integrations.find((item) => item.projectId === projectId);
    if (row) {
      row.active = false;
      row.detectionEnabled = false;
      row.updatedAt = new Date();
    }
  }
}
