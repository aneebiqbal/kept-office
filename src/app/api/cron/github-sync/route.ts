import { NextResponse } from "next/server";
import { withContainer } from "@/config/container";
import { GitHubSyncService } from "@/application/github/sync-service";
import { ProjectKnowledgeService } from "@/application/knowledge/project-knowledge-service";
import { cronSecretConfigured, hasValidCronSecret } from "@/lib/cron-auth";

// Daily runs may process several repositories with real changes (GitHub API +
// bounded AI extraction). Raise the function ceiling above the platform default
// so a legitimate batch is not killed mid-job; the batch cap still bounds work.
export const maxDuration = 60;

/**
 * Database-backed GitHub sync worker.
 *
 * Daily Vercel Cron invokes this route with GET and an
 * `Authorization: Bearer <CRON_SECRET>` header. The handler:
 *   1. returns stale `running` claims to `pending` (crash recovery),
 *   2. discovers every active integration and queues one `HEAD` check job per
 *      repository that has no pending/running job (webhook-free daily check),
 *   3. drains a bounded batch of pending jobs through the existing queue.
 *
 * Webhooks, manual "Sync now" and this daily pass all share `github_sync_jobs`
 * and the same claim/commit/release mechanism.
 */

// Keep a single invocation short enough for a Hobby function. Most daily runs
// only resolve the branch SHA and compare, which is cheap; repositories with
// actual changes are processed incrementally.
const BATCH_SIZE = Number(process.env.GITHUB_SYNC_BATCH_SIZE ?? 5);
const WORKER_ID = `cron-${process.pid}-${Date.now()}`;
// A claim older than this belongs to a dead function/process.
const STALE_CLAIM_MS = 5 * 60 * 1000;

async function handle(request: Request) {
  if (!cronSecretConfigured()) {
    return NextResponse.json(
      { error: "CRON_SECRET is not configured. Set it to enable the GitHub sync worker." },
      { status: 503 },
    );
  }
  if (!hasValidCronSecret(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // 1. Recover claims left behind by a crashed worker. Fresh claims are untouched.
  const recovered = await withContainer(() => null, "", async (container) =>
    container.repositories.github.recoverStaleSyncJobs(STALE_CLAIM_MS),
  );

  // 2. Queue one change-detection job per connected repository. Jobs use the
  //    last successful SHA as the base, so unchanged repositories cost one
  //    branch lookup and never trigger ingestion.
  let queued = 0;
  const integrations = await withContainer(() => null, "", async (container) =>
    container.repositories.github.listActiveIntegrations(),
  );
  for (const integration of integrations) {
    await withContainer(() => null, integration.orgId, async (container) => {
      const jobs = await container.repositories.github.listSyncJobs(integration.projectId);
      if (jobs.some((job) => job.status === "pending" || job.status === "running")) return;
      await container.repositories.github.createSyncJob({
        orgId: integration.orgId,
        projectId: integration.projectId,
        installationId: integration.installationId ?? "",
        repositoryId: integration.externalRepoId ?? "",
        repositoryOwner: integration.repositoryOwner ?? "",
        repositoryName: integration.repositoryName ?? "",
        branch: integration.defaultBranch,
        beforeSha: integration.lastSyncedSha ?? null,
        afterSha: "HEAD",
        forced: false,
      });
      queued += 1;
    });
  }

  // 3. Drain a bounded batch of pending jobs.
  let processed = 0;
  let failed = 0;
  for (let index = 0; index < BATCH_SIZE; index += 1) {
    // Cross-tenant claim uses the owner connection; RLS would otherwise hide
    // other organisations' jobs. An empty org id is safe here because the
    // claim method does not run RLS-scoped repository queries.
    const claimed = await withContainer(() => null, "", async (container) =>
      container.repositories.github.claimNextSyncJobSystem(WORKER_ID),
    );
    if (!claimed) break;

    try {
      await withContainer(() => null, claimed.job.orgId, async (container) => {
        const knowledge = new ProjectKnowledgeService(container.repositories, container.aiExecutor);
        const service = new GitHubSyncService(container.repositories, knowledge);
        await service.processJob(claimed.job.id);
      });
      await claimed.commit();
      processed += 1;
    } catch {
      await claimed.release();
      failed += 1;
    }
  }

  return NextResponse.json({ ok: true, recovered: recovered.length, queued, processed, failed });
}

export async function GET(request: Request) {
  return handle(request);
}

export async function POST(request: Request) {
  return handle(request);
}
