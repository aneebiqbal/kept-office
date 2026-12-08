import { createHmac, timingSafeEqual } from "node:crypto";
import type { Repositories } from "@/application/services";
import { getEnv } from "@/lib/env";
import { getGitHubClient } from "@/infrastructure/github";

const STATE_TTL_MS = 10 * 60 * 1000;

interface ConnectionState {
  orgId: string;
  projectId: string;
  userId: string;
  exp: number;
}

function stateSecret(): string {
  const secret = process.env.GITHUB_WEBHOOK_SECRET ?? "";
  if (!secret) {
    throw new Error("GITHUB_WEBHOOK_SECRET is required to start a GitHub connection.");
  }
  return secret;
}

function sign(value: string): string {
  return createHmac("sha256", stateSecret()).update(value).digest("base64url");
}

function verify(value: string, signature: string): boolean {
  const expected = Buffer.from(sign(value));
  const received = Buffer.from(signature);
  return expected.length === received.length && timingSafeEqual(expected, received);
}

/**
 * GitHub App installation URL. The slug is required for a deep link; without it
 * we fall back to the generic installations page.
 */
export function githubAppInstallUrl(state: string): string {
  let slug = process.env.GITHUB_APP_SLUG ?? "";
  try {
    slug = getEnv().GITHUB_APP_SLUG ?? slug;
  } catch {
    // keep direct value
  }
  const base = slug
    ? `https://github.com/apps/${encodeURIComponent(slug)}/installations/new`
    : "https://github.com/settings/installations";
  return `${base}?state=${encodeURIComponent(state)}`;
}

export function createConnectionState(
  orgId: string,
  projectId: string,
  userId: string,
): string {
  const payload = Buffer.from(
    JSON.stringify({ orgId, projectId, userId, exp: Date.now() + STATE_TTL_MS } satisfies ConnectionState),
  ).toString("base64url");
  return `${payload}.${sign(payload)}`;
}

export function verifyConnectionState(state: string | null | undefined): ConnectionState | null {
  if (!state) return null;
  const separator = state.lastIndexOf(".");
  if (separator <= 0) return null;
  const payload = state.slice(0, separator);
  const signature = state.slice(separator + 1);
  if (!verify(payload, signature)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as ConnectionState;
    if (!parsed.orgId || !parsed.projectId || !parsed.userId) return null;
    if (parsed.exp < Date.now()) return null;
    return parsed;
  } catch {
    return null;
  }
}

export interface GitHubConnection {
  projectId: string;
  installationId: string | null;
  repositoryId: string | null;
  repositoryOwner: string | null;
  repositoryName: string | null;
  defaultBranch: string | null;
  detectionEnabled: boolean;
  lastDetectedSha: string | null;
  lastSyncedSha: string | null;
  lastSyncStatus: string | null;
  lastSyncError: string | null;
}

/**
 * Project-level GitHub connection management.
 *
 * A connection is always initiated and scoped to one Kept project. The GitHub
 * installation is account-level and is reused across projects.
 */
export class GitHubConnectionService {
  constructor(private readonly repos: Repositories) {}

  async getConnection(projectId: string): Promise<GitHubConnection | null> {
    const integration = await this.repos.github.getIntegrationByProject(projectId);
    if (!integration) return null;
    return {
      projectId: integration.projectId,
      installationId: integration.installationId,
      repositoryId: integration.externalRepoId,
      repositoryOwner: integration.repositoryOwner,
      repositoryName: integration.repositoryName,
      defaultBranch: integration.defaultBranch,
      detectionEnabled: integration.detectionEnabled,
      lastDetectedSha: integration.lastDetectedSha,
      lastSyncedSha: integration.lastSyncedSha,
      lastSyncStatus: integration.lastSyncStatus,
      lastSyncError: integration.lastSyncError,
    };
  }

  async listRepositories(installationId: string) {
    const client = getGitHubClient();
    return client.listRepositories({ installationId });
  }

  async connect(input: {
    orgId: string;
    projectId: string;
    installationId: string;
    repositoryId: string;
    repositoryOwner: string;
    repositoryName: string;
    defaultBranch?: string | null;
    userId: string;
  }): Promise<GitHubConnection> {
    const existingInstallation = await this.repos.github.getInstallation(input.orgId, input.installationId);
    if (!existingInstallation) {
      await this.repos.github.createInstallation({
        orgId: input.orgId,
        installationId: input.installationId,
        accountLogin: input.repositoryOwner,
        accountType: null,
        accountId: null,
        createdBy: input.userId,
      });
    }

    await this.repos.github.upsertIntegration({
      orgId: input.orgId,
      projectId: input.projectId,
      installationId: input.installationId,
      externalRepoId: input.repositoryId,
      externalAccountId: null,
      repositoryOwner: input.repositoryOwner,
      repositoryName: input.repositoryName,
      defaultBranch: input.defaultBranch ?? null,
      detectionEnabled: true,
      eventTypes: ["push", "pull_request"],
    });

    const connection = await this.getConnection(input.projectId);
    if (!connection) throw new Error("Failed to store the GitHub connection.");
    return connection;
  }

  async disconnect(projectId: string): Promise<void> {
    await this.repos.github.deactivateIntegration(projectId);
  }
}
