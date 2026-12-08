import type { DbRunner } from "@/infrastructure/db/transaction";

export interface GitHubInstallation {
  id: string;
  orgId: string;
  installationId: string;
  accountLogin: string;
  accountType: string | null;
  accountId: string | null;
  avatarUrl: string | null;
  status: string;
  createdBy: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface GitHubSyncJob {
  id: string;
  orgId: string;
  projectId: string;
  installationId: string;
  repositoryId: string;
  repositoryOwner: string;
  repositoryName: string;
  branch: string | null;
  beforeSha: string | null;
  afterSha: string;
  forced: boolean;
  status: string;
  attempts: number;
  nextAttemptAt: Date | null;
  lastError: string | null;
  claimedAt: Date | null;
  claimedWorker: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface ProjectIntegration {
  id: string;
  orgId: string;
  projectId: string;
  provider: string;
  externalAccountId: string | null;
  externalRepoId: string | null;
  repositoryOwner: string | null;
  repositoryName: string | null;
  installationId: string | null;
  defaultBranch: string | null;
  detectionEnabled: boolean;
  eventTypes: string[];
  lastDetectedSha: string | null;
  lastSyncedSha: string | null;
  lastDetectedAt: Date | null;
  lastSyncedAt: Date | null;
  lastSyncStatus: string | null;
  lastSyncError: string | null;
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateGitHubInstallation {
  orgId: string;
  installationId: string;
  accountLogin: string;
  accountType?: string | null;
  accountId?: string | null;
  avatarUrl?: string | null;
  createdBy?: string | null;
}

export interface CreateGitHubSyncJob {
  orgId: string;
  projectId: string;
  installationId: string;
  repositoryId: string;
  repositoryOwner: string;
  repositoryName: string;
  branch?: string | null;
  beforeSha?: string | null;
  afterSha: string;
  forced?: boolean;
}

export interface UpsertProjectIntegration {
  orgId: string;
  projectId: string;
  provider?: string;
  installationId: string;
  externalRepoId: string;
  externalAccountId?: string | null;
  repositoryOwner: string;
  repositoryName: string;
  defaultBranch?: string | null;
  detectionEnabled?: boolean;
  eventTypes?: string[];
}

export interface ClaimableJob {
  job: GitHubSyncJob;
  /** Commit the claim; returns false if another worker won the row. */
  commit: () => Promise<void>;
  /** Release the claim so another worker can retry. */
  release: () => Promise<void>;
}

export interface GitHubRepository {
  // Installations
  getInstallation(orgId: string, installationId: string, db?: DbRunner): Promise<GitHubInstallation | null>;
  listInstallations(orgId: string, db?: DbRunner): Promise<GitHubInstallation[]>;
  createInstallation(data: CreateGitHubInstallation, db?: DbRunner): Promise<GitHubInstallation>;
  updateInstallationStatus(id: string, status: string, db?: DbRunner): Promise<void>;
  updateInstallationStatusByInstallationId(installationId: string, status: string, db?: DbRunner): Promise<void>;
  deleteInstallation(orgId: string, installationId: string, db?: DbRunner): Promise<void>;

  // Sync jobs
  getSyncJob(id: string, db?: DbRunner): Promise<GitHubSyncJob | null>;
  listSyncJobs(projectId: string, db?: DbRunner): Promise<GitHubSyncJob[]>;
  createSyncJob(data: CreateGitHubSyncJob, db?: DbRunner): Promise<GitHubSyncJob>;
  claimNextSyncJob(worker: string, db?: DbRunner): Promise<ClaimableJob | null>;
  /** Cross-tenant claim for the cron worker (owner connection, RLS bypassed). */
  claimNextSyncJobSystem(worker: string): Promise<ClaimableJob | null>;
  /**
   * Atomically claim the oldest pending job for one project. Used by manual
   * synchronisation so it can never process a job another worker owns.
   * Returns null when no claimable job exists.
   */
  claimProjectSyncJob(projectId: string, worker: string, db?: DbRunner): Promise<GitHubSyncJob | null>;
  /**
   * Return claims that have been `running` longer than `maxAgeMs` to `pending`.
   * Runs on the owner connection so a dead worker cannot strand a job forever.
   */
  recoverStaleSyncJobs(maxAgeMs: number): Promise<string[]>;
  completeSyncJob(id: string, status: string, db?: DbRunner): Promise<void>;
  failSyncJob(id: string, error: string, retryDelayMs: number, db?: DbRunner): Promise<void>;

  /**
   * Every active GitHub integration across organisations. Owner-connection,
   * RLS-bypassed; used only by the scheduler's daily discovery pass.
   */
  listActiveIntegrations(): Promise<ProjectIntegration[]>;

  // Project integrations
  getIntegrationByProject(projectId: string, db?: DbRunner): Promise<ProjectIntegration | null>;
  getIntegrationByRepo(orgId: string, installationId: string, repositoryId: string, db?: DbRunner): Promise<ProjectIntegration | null>;
  /** Webhook resolution: find the integration by installation + repository only. */
  findIntegrationByRepo(installationId: string, repositoryId: string, db?: DbRunner): Promise<ProjectIntegration | null>;
  listIntegrations(orgId: string, db?: DbRunner): Promise<ProjectIntegration[]>;
  upsertIntegration(data: UpsertProjectIntegration, db?: DbRunner): Promise<ProjectIntegration>;
  updateIntegrationSyncState(
    id: string,
    state: Partial<Pick<ProjectIntegration, "lastDetectedSha" | "lastSyncedSha" | "lastDetectedAt" | "lastSyncedAt" | "lastSyncStatus" | "lastSyncError">>,
    db?: DbRunner,
  ): Promise<void>;
  deactivateIntegration(projectId: string, db?: DbRunner): Promise<void>;
}
