import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { createHmac, timingSafeEqual } from "node:crypto";
import { sql } from "drizzle-orm";
import { getContainer } from "@/config/container";
import { getAuthDb } from "@/infrastructure/db";
import { withOrgContext } from "@/infrastructure/db/session";
import { generateId } from "@/lib/utils";
import { readGitHubWebhookSecret } from "@/infrastructure/github/config";

interface RepositoryTarget {
  orgId: string;
  projectId: string;
  installationId: string;
  repositoryId: string;
  repositoryOwner: string;
  repositoryName: string;
  detectionEnabled: boolean;
  lastSyncedSha: string | null;
  lastDetectedSha: string | null;
}

interface GitHubWebhookResult {
  processed: boolean;
  eventId?: string;
  normalizedEventId?: string | null;
  error?: string;
}

export async function POST(request: NextRequest) {
  const secret = readGitHubWebhookSecret();
  if (!secret) {
    return NextResponse.json(
      { error: "GitHub webhook secret is not configured" },
      { status: 503 },
    );
  }

  const body = await request.text();
  const signature = request.headers.get("x-hub-signature-256") ?? "";
  const eventId = request.headers.get("x-github-delivery") ?? "";
  const eventType = request.headers.get("x-github-event") ?? "";

  if (!verifySignature(body, signature, secret)) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }
  if (!eventId) {
    return NextResponse.json({ error: "Missing event ID" }, { status: 400 });
  }

  try {
    const payload = JSON.parse(body) as GitHubPayload;
    const result = await processWebhook(eventId, eventType, payload);
    return NextResponse.json(result, { status: result.processed ? 200 : 202 });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Processing failed" },
      { status: 500 },
    );
  }
}

function verifySignature(body: string, signature: string, secret: string): boolean {
  if (!signature.startsWith("sha256=")) return false;
  const receivedDigest = signature.slice(7);
  const computedDigest = createHmac("sha256", secret).update(body).digest("hex");
  try {
    return timingSafeEqual(
      Buffer.from(receivedDigest, "hex"),
      Buffer.from(computedDigest, "hex"),
    );
  } catch {
    return false;
  }
}

async function processWebhook(
  eventId: string,
  eventType: string,
  payload: GitHubPayload,
): Promise<GitHubWebhookResult> {
  const installationId = payload.installation?.id != null ? String(payload.installation.id) : "";
  const repositoryId = payload.repository?.id != null ? String(payload.repository.id) : "";

  // Installation lifecycle events have no repository and are handled separately.
  if (!installationId) {
    return { processed: false, error: "Missing installation id" };
  }

  if (eventType === "installation" || eventType === "installation_target") {
    return handleInstallationEvent(eventId, eventType, payload);
  }
  if (eventType === "installation_repositories") {
    // Repository selection changed: clear cached metadata by marking jobs stale.
    // No repository is available, so there is nothing project-specific to do.
    return { processed: true };
  }

  if (!repositoryId) {
    return { processed: false, error: "Missing repository id" };
  }

  // Exact resolution by installation id + repository id. Never by name.
  const targets = await resolveTargets(installationId, repositoryId);
  if (targets.length === 0) {
    return { processed: false, error: "Repository is not connected to a Kept project" };
  }

  let lastResult: GitHubWebhookResult = { processed: false };
  for (const target of targets) {
    lastResult = await withOrgContext(target.orgId, async () => {
      const { repositories } = getContainer();
      const existing = await repositories.events.getExternalEvent("github", eventId);
      if (existing?.processed) {
        return { processed: true, eventId: existing.id };
      }

      const externalEvent = await repositories.events.createExternalEvent({
        orgId: target.orgId,
        source: "github",
        externalEventId: eventId,
        externalType: eventType,
        projectId: target.projectId,
        rawPayload: payload as Record<string, unknown>,
      });

      // Push events create a background sync job and a notification. No AI work
      // and no knowledge writes happen here.
      if (eventType === "push") {
        const afterSha = payload.after;
        const previousDetected = target.lastDetectedSha;
        if (
          target.detectionEnabled &&
          afterSha &&
          afterSha !== "0000000000000000000000000000000000000000" &&
          (target.lastSyncedSha ?? previousDetected) !== afterSha
        ) {
          await repositories.github.updateIntegrationSyncState(target.projectId, {
            lastDetectedSha: afterSha,
            lastDetectedAt: new Date(),
          });

          const beforeSha = target.lastSyncedSha ?? previousDetected ?? null;
          await repositories.github.createSyncJob({
            orgId: target.orgId,
            projectId: target.projectId,
            installationId: target.installationId,
            repositoryId: target.repositoryId,
            repositoryOwner: target.repositoryOwner,
            repositoryName: target.repositoryName,
            branch: payload.ref?.replace("refs/heads/", "") ?? null,
            beforeSha,
            afterSha,
            forced: false,
          });

          await notifyProject(target.projectId, {
            orgId: target.orgId,
            type: "GITHUB_CHANGES_DETECTED",
            title: "GitHub repository changes detected",
            message: `${target.repositoryOwner}/${target.repositoryName} has new commits. Review to update project knowledge.`,
            linkHref: `/projects/${target.projectId}/knowledge`,
          });
        }
      }

      const normalizedEventId = await normalizeEvent(
        eventType,
        payload,
        target.orgId,
        target.projectId,
      );

      if (normalizedEventId) {
        await repositories.events.markExternalEventProcessed(externalEvent.id, normalizedEventId);
      }

      return {
        processed: true,
        eventId: externalEvent.id,
        normalizedEventId,
      };
    });
  }

  return lastResult;
}

async function handleInstallationEvent(
  eventId: string,
  eventType: string,
  payload: GitHubPayload,
): Promise<GitHubWebhookResult> {
  const action = payload.action;
  const installationId = String(payload.installation?.id ?? "");
  const account = payload.installation?.account?.login ?? payload.target?.login ?? "";
  const accountType = payload.installation?.account?.type ?? payload.target?.type ?? null;

  // Installation events are not tenant-scoped; resolve the owning org from the
  // stored installation record when possible.
  const rows = (await getAuthDb().execute(sql`
    SELECT org_id FROM github_installations WHERE installation_id = ${installationId} LIMIT 1
  `)) as unknown as Array<{ org_id: string }>;
  const orgId = rows[0]?.org_id;
  if (!orgId) {
    return { processed: false, error: "Installation is not connected to a Kept organisation" };
  }

  return withOrgContext(orgId, async () => {
    const { repositories } = getContainer();
    if (action === "deleted" || action === "suspend") {
      await repositories.github.updateInstallationStatusByInstallationId(installationId, action === "deleted" ? "deleted" : "suspended");
      return { processed: true };
    }
    const existing = await repositories.github.getInstallation(orgId, installationId);
    if (!existing) {
      await repositories.github.createInstallation({
        orgId,
        installationId,
        accountLogin: account || `installation-${installationId}`,
        accountType,
        accountId: payload.installation?.account?.id != null ? String(payload.installation.account.id) : null,
        avatarUrl: payload.installation?.account?.avatar_url ?? null,
        createdBy: null,
      });
    }
    void eventType;
    return { processed: true, eventId };
  });
}

async function resolveTargets(installationId: string, repositoryId: string): Promise<RepositoryTarget[]> {
  const rows = (await getAuthDb().execute(sql`
    SELECT org_id, project_id, installation_id, external_repo_id,
           repository_owner, repository_name, detection_enabled,
           last_synced_sha, last_detected_sha
    FROM project_integrations
    WHERE installation_id = ${installationId}
      AND external_repo_id = ${repositoryId}
      AND active = true
    ORDER BY created_at ASC
  `)) as unknown as Array<{
    org_id: string;
    project_id: string;
    installation_id: string;
    external_repo_id: string;
    repository_owner: string | null;
    repository_name: string | null;
    detection_enabled: boolean;
    last_synced_sha: string | null;
    last_detected_sha: string | null;
  }>;

  return rows.map((row) => ({
    orgId: row.org_id,
    projectId: row.project_id,
    installationId: row.installation_id,
    repositoryId: row.external_repo_id,
    repositoryOwner: row.repository_owner ?? "",
    repositoryName: row.repository_name ?? "",
    detectionEnabled: row.detection_enabled,
    lastSyncedSha: row.last_synced_sha,
    lastDetectedSha: row.last_detected_sha,
  }));
}

async function notifyProject(
  targetProjectId: string,
  input: {
    orgId: string;
    type: string;
    title: string;
    message: string;
    linkHref: string;
  },
): Promise<void> {
  const { repositories } = getContainer();
  const project = await repositories.projects.getById(targetProjectId);
  if (!project?.primaryOwnerId) return;
  await repositories.notifications.create({
    orgId: input.orgId,
    personId: project.primaryOwnerId,
    type: input.type,
    title: input.title,
    message: input.message,
    linkHref: input.linkHref,
  });
}

interface GitHubPayload {
  installation?: { id?: number; account?: { login?: string; type?: string; id?: number; avatar_url?: string } };
  target?: { login?: string; type?: string; id?: number };
  repository?: { id?: number; name?: string; full_name?: string; owner?: { login?: string } };
  pull_request?: {
    number?: number;
    title?: string;
    html_url?: string;
    merged?: boolean;
    head?: { ref?: string };
    user?: { login?: string };
  };
  commits?: Array<{ sha?: string; message?: string }>;
  ref?: string;
  before?: string;
  after?: string;
  pusher?: { name?: string; email?: string };
  action?: string;
}

async function normalizeEvent(
  eventType: string,
  payload: GitHubPayload,
  orgId: string,
  projectId: string,
): Promise<string | null> {
  const { repositories } = getContainer();
  const normalizedId = generateId();

  switch (eventType) {
    case "pull_request": {
      const action = payload.action;
      const pr = payload.pull_request;
      if (action === "opened") {
        await repositories.events.create({
          orgId,
          projectId,
          actorId: null,
          eventType: "GITHUB_PR_OPENED",
          payload: {
            pr_number: pr?.number,
            pr_title: pr?.title,
            pr_url: pr?.html_url,
            branch: pr?.head?.ref,
            author: pr?.user?.login,
            normalizedId,
          },
        });
      } else if (action === "closed" && pr?.merged) {
        await repositories.events.create({
          orgId,
          projectId,
          actorId: null,
          eventType: "GITHUB_PR_MERGED",
          payload: {
            pr_number: pr?.number,
            pr_title: pr?.title,
            pr_url: pr?.html_url,
            author: pr?.user?.login,
            normalizedId,
          },
        });
      }
      return normalizedId;
    }

    case "push": {
      const commits = payload.commits ?? [];
      const branch = (payload.ref ?? "").replace("refs/heads/", "");
      await repositories.events.create({
        orgId,
        projectId,
        actorId: null,
        eventType: "GITHUB_COMMITS_PUSHED",
        payload: {
          branch,
          commit_count: commits.length,
          commits: commits.slice(0, 5).map((commit) => ({
            sha: commit.sha,
            message: commit.message,
          })),
          author: payload.pusher?.name,
          normalizedId,
        },
      });
      return normalizedId;
    }

    default:
      return null;
  }
}
