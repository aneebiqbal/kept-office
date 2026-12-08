import { and, asc, eq, isNull, lte, or, sql } from "drizzle-orm";
import type { DbRunner } from "@/infrastructure/db/transaction";
import { getDb, getAuthDb } from "@/infrastructure/db";
import {
  githubInstallations,
  githubSyncJobs,
  projectIntegrations,
} from "@/infrastructure/db/schema";
import type {
  ClaimableJob,
  CreateGitHubInstallation,
  CreateGitHubSyncJob,
  GitHubInstallation,
  GitHubRepository,
  GitHubSyncJob,
  ProjectIntegration,
  UpsertProjectIntegration,
} from "@/infrastructure/repositories/contracts/github";

function rowToInstallation(row: typeof githubInstallations.$inferSelect): GitHubInstallation {
  return {
    id: row.id,
    orgId: row.orgId,
    installationId: row.installationId,
    accountLogin: row.accountLogin,
    accountType: row.accountType,
    accountId: row.accountId,
    avatarUrl: row.avatarUrl,
    status: row.status,
    createdBy: row.createdBy,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function rowToSyncJob(row: typeof githubSyncJobs.$inferSelect): GitHubSyncJob {
  return {
    id: row.id,
    orgId: row.orgId,
    projectId: row.projectId,
    installationId: row.installationId,
    repositoryId: row.repositoryId,
    repositoryOwner: row.repositoryOwner,
    repositoryName: row.repositoryName,
    branch: row.branch,
    beforeSha: row.beforeSha,
    afterSha: row.afterSha,
    forced: row.forced,
    status: row.status,
    attempts: row.attempts,
    nextAttemptAt: row.nextAttemptAt,
    lastError: row.lastError,
    claimedAt: row.claimedAt,
    claimedWorker: row.claimedWorker,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function rowToIntegration(row: typeof projectIntegrations.$inferSelect): ProjectIntegration {
  return {
    id: row.id,
    orgId: row.orgId,
    projectId: row.projectId,
    provider: row.provider,
    externalAccountId: row.externalAccountId,
    externalRepoId: row.externalRepoId,
    repositoryOwner: row.repositoryOwner,
    repositoryName: row.repositoryName,
    installationId: row.installationId,
    defaultBranch: row.defaultBranch,
    detectionEnabled: row.detectionEnabled,
    eventTypes: row.eventTypes ?? [],
    lastDetectedSha: row.lastDetectedSha,
    lastSyncedSha: row.lastSyncedSha,
    lastDetectedAt: row.lastDetectedAt,
    lastSyncedAt: row.lastSyncedAt,
    lastSyncStatus: row.lastSyncStatus,
    lastSyncError: row.lastSyncError,
    active: row.active,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export class PostgresGitHubRepository implements GitHubRepository {
  private db = getDb();

  async getInstallation(orgId: string, installationId: string, db?: DbRunner): Promise<GitHubInstallation | null> {
    const runner = db ?? this.db;
    const rows = await runner.select().from(githubInstallations)
      .where(and(eq(githubInstallations.orgId, orgId), eq(githubInstallations.installationId, installationId)))
      .limit(1);
    return rows[0] ? rowToInstallation(rows[0]) : null;
  }

  async listInstallations(orgId: string, db?: DbRunner): Promise<GitHubInstallation[]> {
    const runner = db ?? this.db;
    const rows = await runner.select().from(githubInstallations)
      .where(eq(githubInstallations.orgId, orgId))
      .orderBy(asc(githubInstallations.createdAt));
    return rows.map(rowToInstallation);
  }

  async createInstallation(data: CreateGitHubInstallation, db?: DbRunner): Promise<GitHubInstallation> {
    const runner = db ?? this.db;
    const rows = await runner.insert(githubInstallations).values({
      orgId: data.orgId,
      installationId: data.installationId,
      accountLogin: data.accountLogin,
      accountType: data.accountType ?? null,
      accountId: data.accountId ?? null,
      avatarUrl: data.avatarUrl ?? null,
      createdBy: data.createdBy ?? null,
    }).returning();
    return rowToInstallation(rows[0]);
  }

  async updateInstallationStatus(id: string, status: string, db?: DbRunner): Promise<void> {
    const runner = db ?? this.db;
    await runner.update(githubInstallations)
      .set({ status, updatedAt: new Date() })
      .where(eq(githubInstallations.id, id));
  }

  async updateInstallationStatusByInstallationId(installationId: string, status: string, db?: DbRunner): Promise<void> {
    const runner = db ?? this.db;
    await runner.update(githubInstallations)
      .set({ status, updatedAt: new Date() })
      .where(eq(githubInstallations.installationId, installationId));
  }

  async deleteInstallation(orgId: string, installationId: string, db?: DbRunner): Promise<void> {
    const runner = db ?? this.db;
    await runner.delete(githubInstallations)
      .where(and(eq(githubInstallations.orgId, orgId), eq(githubInstallations.installationId, installationId)));
  }

  async getSyncJob(id: string, db?: DbRunner): Promise<GitHubSyncJob | null> {
    const runner = db ?? this.db;
    const rows = await runner.select().from(githubSyncJobs).where(eq(githubSyncJobs.id, id)).limit(1);
    return rows[0] ? rowToSyncJob(rows[0]) : null;
  }

  async listSyncJobs(projectId: string, db?: DbRunner): Promise<GitHubSyncJob[]> {
    const runner = db ?? this.db;
    const rows = await runner.select().from(githubSyncJobs)
      .where(eq(githubSyncJobs.projectId, projectId))
      .orderBy(asc(githubSyncJobs.createdAt))
      .limit(50);
    return rows.map(rowToSyncJob);
  }

  async createSyncJob(data: CreateGitHubSyncJob, db?: DbRunner): Promise<GitHubSyncJob> {
    const runner = db ?? this.db;
    const rows = await runner.insert(githubSyncJobs).values({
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
    }).returning();
    return rowToSyncJob(rows[0]);
  }

  async claimNextSyncJob(worker: string, db?: DbRunner): Promise<ClaimableJob | null> {
    const runner = db ?? this.db;
    const claim = async (tx: NonNullable<DbRunner>) => {
      const rows = await tx.select().from(githubSyncJobs)
        .where(and(
          eq(githubSyncJobs.status, "pending"),
          or(isNull(githubSyncJobs.nextAttemptAt), lte(githubSyncJobs.nextAttemptAt, new Date())),
        ))
        .orderBy(asc(githubSyncJobs.createdAt))
        .limit(1)
        .for("update", { skipLocked: true });
      const row = rows[0];
      if (!row) return null;
      const now = new Date();
      await tx.update(githubSyncJobs)
        .set({ status: "running", claimedAt: now, claimedWorker: worker, updatedAt: now })
        .where(eq(githubSyncJobs.id, row.id));
      const job = rowToSyncJob({ ...row, status: "running", claimedAt: now, claimedWorker: worker });
      return {
        job,
        commit: async () => {
          await runner.update(githubSyncJobs)
            .set({ status: "completed", claimedAt: null, claimedWorker: null, updatedAt: new Date() })
            .where(eq(githubSyncJobs.id, job.id));
        },
        release: async () => {
          await runner.update(githubSyncJobs)
            .set({ status: "pending", claimedAt: null, claimedWorker: null, updatedAt: new Date() })
            .where(eq(githubSyncJobs.id, job.id));
        },
      };
    };

    if (db) return claim(db);
    return runner.transaction(claim);
  }

  async claimNextSyncJobSystem(worker: string): Promise<ClaimableJob | null> {
    return getAuthDb().transaction(async (tx) => {
      const rows = (await tx.execute(sql`
        SELECT * FROM github_sync_jobs
        WHERE status = 'pending' AND (next_attempt_at IS NULL OR next_attempt_at <= now())
        ORDER BY created_at ASC
        LIMIT 1
        FOR UPDATE SKIP LOCKED
      `)) as unknown as Array<typeof githubSyncJobs.$inferSelect>;
      const row = rows[0];
      if (!row) return null;
      const now = new Date();
      await tx.execute(sql`
        UPDATE github_sync_jobs
        SET status = 'running', claimed_at = ${now}, claimed_worker = ${worker}, updated_at = ${now}
        WHERE id = ${row.id}
      `);
      const job = rowToSyncJob({ ...row, status: "running", claimedAt: now, claimedWorker: worker });
      return {
        job,
        commit: async () => {
          await getAuthDb().execute(sql`
            UPDATE github_sync_jobs
            SET status = 'completed', claimed_at = NULL, claimed_worker = NULL, updated_at = now()
            WHERE id = ${row.id}
          `);
        },
        release: async () => {
          await getAuthDb().execute(sql`
            UPDATE github_sync_jobs
            SET status = 'pending', claimed_at = NULL, claimed_worker = NULL, updated_at = now()
            WHERE id = ${row.id}
          `);
        },
      };
    });
  }

  async claimProjectSyncJob(projectId: string, worker: string, db?: DbRunner): Promise<GitHubSyncJob | null> {
    const runner = db ?? this.db;
    const rows = (await runner.execute(sql`
      UPDATE github_sync_jobs AS job
      SET status = 'running', claimed_at = now(), claimed_worker = ${worker}, updated_at = now()
      FROM (
        SELECT id FROM github_sync_jobs
        WHERE project_id = ${projectId} AND status = 'pending'
        ORDER BY created_at ASC
        LIMIT 1
        FOR UPDATE SKIP LOCKED
      ) AS candidate
      WHERE job.id = candidate.id
      RETURNING job.*
    `)) as unknown as Array<typeof githubSyncJobs.$inferSelect>;
    return rows[0] ? rowToSyncJob(rows[0]) : null;
  }

  async recoverStaleSyncJobs(maxAgeMs: number): Promise<string[]> {
    const rows = (await getAuthDb().execute(sql`
      UPDATE github_sync_jobs
      SET status = 'pending', claimed_at = NULL, claimed_worker = NULL, updated_at = now()
      WHERE status = 'running'
        AND claimed_at IS NOT NULL
        AND claimed_at < now() - (${maxAgeMs} * interval '1 millisecond')
      RETURNING id
    `)) as unknown as Array<{ id: string }>;
    return rows.map((row) => row.id);
  }

  async listActiveIntegrations(): Promise<ProjectIntegration[]> {
    const rows = (await getAuthDb().execute(sql`
      SELECT * FROM project_integrations
      WHERE active = true
        AND detection_enabled = true
        AND installation_id IS NOT NULL
        AND external_repo_id IS NOT NULL
      ORDER BY created_at ASC
    `)) as unknown as Array<typeof projectIntegrations.$inferSelect>;
    return rows.map(rowToIntegration);
  }

  async completeSyncJob(id: string, status: string, db?: DbRunner): Promise<void> {
    const runner = db ?? this.db;
    await runner.update(githubSyncJobs)
      .set({ status, claimedAt: null, claimedWorker: null, updatedAt: new Date() })
      .where(eq(githubSyncJobs.id, id));
  }

  async failSyncJob(id: string, error: string, retryDelayMs: number, db?: DbRunner): Promise<void> {
    const runner = db ?? this.db;
    const rows = await runner.select({ attempts: githubSyncJobs.attempts }).from(githubSyncJobs)
      .where(eq(githubSyncJobs.id, id)).limit(1);
    const attempts = (rows[0]?.attempts ?? 0) + 1;
    const nextAttemptAt = new Date(Date.now() + retryDelayMs);
    await runner.update(githubSyncJobs)
      .set({
        status: attempts >= 5 ? "failed" : "pending",
        attempts,
        nextAttemptAt,
        lastError: error.slice(0, 2000),
        claimedAt: null,
        claimedWorker: null,
        updatedAt: new Date(),
      })
      .where(eq(githubSyncJobs.id, id));
  }

  async getIntegrationByProject(projectId: string, db?: DbRunner): Promise<ProjectIntegration | null> {
    const runner = db ?? this.db;
    const rows = await runner.select().from(projectIntegrations)
      .where(eq(projectIntegrations.projectId, projectId))
      .limit(1);
    return rows[0] ? rowToIntegration(rows[0]) : null;
  }

  async getIntegrationByRepo(orgId: string, installationId: string, repositoryId: string, db?: DbRunner): Promise<ProjectIntegration | null> {
    const runner = db ?? this.db;
    const rows = await runner.select().from(projectIntegrations)
      .where(and(
        eq(projectIntegrations.orgId, orgId),
        eq(projectIntegrations.installationId, installationId),
        eq(projectIntegrations.externalRepoId, repositoryId),
      ))
      .limit(1);
    return rows[0] ? rowToIntegration(rows[0]) : null;
  }

  async findIntegrationByRepo(installationId: string, repositoryId: string, db?: DbRunner): Promise<ProjectIntegration | null> {
    const runner = db ?? this.db;
    const rows = await runner.select().from(projectIntegrations)
      .where(and(
        eq(projectIntegrations.installationId, installationId),
        eq(projectIntegrations.externalRepoId, repositoryId),
        eq(projectIntegrations.active, true),
      ))
      .limit(1);
    return rows[0] ? rowToIntegration(rows[0]) : null;
  }

  async listIntegrations(orgId: string, db?: DbRunner): Promise<ProjectIntegration[]> {
    const runner = db ?? this.db;
    const rows = await runner.select().from(projectIntegrations)
      .where(eq(projectIntegrations.orgId, orgId))
      .orderBy(asc(projectIntegrations.createdAt));
    return rows.map(rowToIntegration);
  }

  async upsertIntegration(data: UpsertProjectIntegration, db?: DbRunner): Promise<ProjectIntegration> {
    const runner = db ?? this.db;
    const existing = await this.getIntegrationByProject(data.projectId, runner);
    if (existing) {
      await runner.update(projectIntegrations).set({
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
        updatedAt: new Date(),
      }).where(eq(projectIntegrations.id, existing.id));
      const rows = await runner.select().from(projectIntegrations).where(eq(projectIntegrations.id, existing.id)).limit(1);
      return rowToIntegration(rows[0]);
    }

    const rows = await runner.insert(projectIntegrations).values({
      orgId: data.orgId,
      projectId: data.projectId,
      provider: data.provider ?? "github",
      installationId: data.installationId,
      externalRepoId: data.externalRepoId,
      externalAccountId: data.externalAccountId ?? null,
      repositoryOwner: data.repositoryOwner,
      repositoryName: data.repositoryName,
      defaultBranch: data.defaultBranch ?? null,
      detectionEnabled: data.detectionEnabled ?? true,
      eventTypes: data.eventTypes ?? ["push", "pull_request"],
    }).returning();
    return rowToIntegration(rows[0]);
  }

  async updateIntegrationSyncState(
    id: string,
    state: Partial<Pick<ProjectIntegration, "lastDetectedSha" | "lastSyncedSha" | "lastDetectedAt" | "lastSyncedAt" | "lastSyncStatus" | "lastSyncError">>,
    db?: DbRunner,
  ): Promise<void> {
    const runner = db ?? this.db;
    await runner.update(projectIntegrations)
      .set({ ...state, updatedAt: new Date() })
      .where(eq(projectIntegrations.id, id));
  }

  async deactivateIntegration(projectId: string, db?: DbRunner): Promise<void> {
    const runner = db ?? this.db;
    await runner.update(projectIntegrations)
      .set({ active: false, detectionEnabled: false, updatedAt: new Date() })
      .where(eq(projectIntegrations.projectId, projectId));
  }
}
