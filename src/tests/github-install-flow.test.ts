import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  authUser: null as unknown,
  project: null as unknown,
  repositories: [] as Array<Record<string, unknown>>,
  installations: [] as Array<Record<string, unknown>>,
  createdInstallations: [] as Array<Record<string, unknown>>,
  upserts: [] as Array<Record<string, unknown>>,
  jobs: [] as Array<Record<string, unknown>>,
  failUpsert: false,
  failJob: false,
  processedJobIds: [] as string[],
  claimedJobIds: [] as string[],
}));

vi.mock("@/lib/auth/session", () => ({
  getAuthUserFromSession: async () => state.authUser,
}));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => undefined }),
}));
vi.mock("@/application/github/sync-service", () => ({
  GitHubSyncService: class {
    async processJob(id: string) {
      state.processedJobIds.push(id);
    }
  },
}));
vi.mock("@/infrastructure/github", () => ({
  getGitHubClient: () => ({
    listRepositories: async () => state.repositories,
  }),
}));
vi.mock("@/config/container", () => ({
  withContainer: async (
    _getCookie: unknown,
    _orgId: unknown,
    fn: (container: unknown) => unknown,
  ) =>
    fn({
      repositories: {
        projects: { getById: async () => state.project },
        github: {
          listInstallations: async () => state.installations,
          getInstallation: async (_orgId: string, installationId: string) =>
            state.installations.find((row) => row.installationId === installationId) ?? null,
          createInstallation: async (data: Record<string, unknown>) => {
            state.createdInstallations.push(data);
            const created = { id: `inst-${state.createdInstallations.length}`, ...data };
            state.installations.push(created);
            return created;
          },
          deleteInstallation: async () => {},
          upsertIntegration: async (data: Record<string, unknown>) => {
            if (state.failUpsert) {
              throw new Error('new row violates row-level security policy for table "project_integrations"');
            }
            state.upserts.push(data);
            return data;
          },
          getIntegrationByProject: async () => {
            const last = state.upserts[state.upserts.length - 1];
            if (!last) return null;
            return {
              projectId: "proj1",
              installationId: last.installationId,
              externalRepoId: last.externalRepoId,
              repositoryOwner: last.repositoryOwner,
              repositoryName: last.repositoryName,
              defaultBranch: last.defaultBranch,
              detectionEnabled: last.detectionEnabled,
              lastDetectedSha: (last.lastDetectedSha as string | null | undefined) ?? null,
              lastSyncedSha: (last.lastSyncedSha as string | null | undefined) ?? null,
              lastSyncStatus: (last.lastSyncStatus as string | null | undefined) ?? null,
              lastSyncError: (last.lastSyncError as string | null | undefined) ?? null,
            };
          },
          createSyncJob: async (data: Record<string, unknown>) => {
            if (state.failJob) throw new Error("job queue unavailable");
            const created = { id: `job-${state.jobs.length + 1}`, status: "pending", ...data };
            state.jobs.push(created);
            return created;
          },
          listSyncJobs: async () => state.jobs,
          claimProjectSyncJob: async (_projectId: string, _worker: string) => {
            const pending = state.jobs.find((row) => row.status === "pending");
            if (!pending) return null;
            pending.status = "running";
            state.claimedJobIds.push(String(pending.id));
            return pending;
          },
        },
      },
    }),
}));

import { GET as callbackGET } from "@/app/api/github/installations/callback/route";
import { POST as githubPOST } from "@/app/api/projects/[projectId]/github/route";
import { createConnectionState } from "@/application/github/connection-service";

function authUser(role = "owner", personId = "p-owner") {
  return {
    authUserId: personId,
    person: {
      id: personId,
      orgId: "org1",
      name: role,
      email: `${role}@x.test`,
      role,
      active: true,
    },
    organization: { id: "org1", name: "Org", timezone: "UTC" },
  };
}

const project = {
  id: "proj1",
  orgId: "org1",
  clientId: "client1",
  name: "Relay",
  slug: "relay",
  description: null,
  status: "active",
  createdFromLead: false,
  primaryOwnerId: null,
  createdAt: new Date("2026-01-01T00:00:00Z"),
  updatedAt: new Date("2026-01-01T00:00:00Z"),
};

function callbackRequest(url: string) {
  return new Request(url);
}

const projectCtx = { params: Promise.resolve({ projectId: "proj1" }) };

function post(body: unknown) {
  return new Request("http://localhost/api/projects/proj1/github", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("post-installation GitHub flow", () => {
  beforeEach(() => {
    state.authUser = null;
    state.project = project;
    state.repositories = [
      { id: 501, name: "web", fullName: "acme/web", ownerLogin: "acme", defaultBranch: "main" },
    ];
    state.installations = [];
    state.createdInstallations = [];
    state.upserts = [];
    state.jobs = [];
    state.failUpsert = false;
    state.failJob = false;
    state.processedJobIds = [];
    state.claimedJobIds = [];
    process.env.NEXT_PUBLIC_SITE_URL = "https://kept.test";
    process.env.GITHUB_WEBHOOK_SECRET = "whsec-test-secret";
  });

  it("redirects the install callback to the Knowledge tab with a fresh signed state", async () => {
    state.authUser = authUser();
    const signedState = createConnectionState("org1", "proj1", "p-owner");
    const url = new URL(
      "http://localhost/api/github/installations/callback?installation_id=999&setup_action=install&state=STATE",
    );
    url.searchParams.set("state", signedState);

    const res = await callbackGET(
      callbackRequest(url.toString()),
    );

    expect(res.status).toBe(307);
    const location = new URL(res.headers.get("location") ?? "");
    expect(location.pathname).toBe("/projects/proj1/knowledge");
    expect(location.searchParams.get("github")).toBe("connected");
    expect(location.searchParams.get("installation_id")).toBe("999");
    const nextState = location.searchParams.get("state") ?? "";
    expect(nextState).toBeTruthy();
    expect(nextState).not.toBe(signedState);
    // The installation is recorded so the next step can resolve it.
    expect(state.createdInstallations).toHaveLength(1);
    expect(state.createdInstallations[0]).toMatchObject({ orgId: "org1", installationId: "999" });
  });

  it("rejects an invalid callback state without creating anything", async () => {
    state.authUser = authUser();
    const res = await callbackGET(
      callbackRequest(
        "http://localhost/api/github/installations/callback?installation_id=999&setup_action=install&state=tampered",
      ),
    );
    expect(res.status).toBe(307);
    expect(new URL(res.headers.get("location") ?? "").searchParams.get("error")).toBe(
      "invalid_github_state",
    );
    expect(state.createdInstallations).toHaveLength(0);
  });

  it("lists repositories for the new installation without starting ingestion", async () => {
    state.authUser = authUser();
    state.installations = [{ id: "inst-1", installationId: "999", accountLogin: "acme", accountType: "Organization", status: "active" }];
    const signedState = createConnectionState("org1", "proj1", "p-owner");

    const res = await githubPOST(
      post({ action: "installed", installationId: "999", state: signedState }),
      projectCtx,
    );

    expect(res.status).toBe(200);
    const body = await res.json() as { repositories: unknown[]; installations: unknown[]; selectedInstallationId: string };
    expect(body.repositories).toEqual(state.repositories);
    expect(body.selectedInstallationId).toBe("999");
    expect(body.installations).toHaveLength(1);
    expect(state.jobs).toHaveLength(0);
    expect(state.upserts).toHaveLength(0);
  });

  it("refuses an installed state that belongs to another organisation or project", async () => {
    state.authUser = authUser();
    state.installations = [{ id: "inst-1", installationId: "999", accountLogin: "acme", accountType: null, status: "active" }];

    const otherOrg = await githubPOST(
      post({ action: "installed", installationId: "999", state: createConnectionState("org2", "proj1", "p-owner") }),
      projectCtx,
    );
    expect(otherOrg.status).toBe(400);

    const otherProject = await githubPOST(
      post({ action: "installed", installationId: "999", state: createConnectionState("org1", "proj2", "p-owner") }),
      projectCtx,
    );
    expect(otherProject.status).toBe(400);

    const otherUser = await githubPOST(
      post({ action: "installed", installationId: "999", state: createConnectionState("org1", "proj1", "p-other") }),
      projectCtx,
    );
    expect(otherUser.status).toBe(400);
  });

  it("refuses an installation that is not registered for the organisation", async () => {
    state.authUser = authUser();
    state.installations = [];
    const res = await githubPOST(
      post({ action: "installed", installationId: "999", state: createConnectionState("org1", "proj1", "p-owner") }),
      projectCtx,
    );
    expect(res.status).toBe(404);
  });

  it("requires project:edit permission to list repositories", async () => {
    state.authUser = authUser("team_lead", "p-lead");
    state.installations = [{ id: "inst-1", installationId: "999", accountLogin: "acme", accountType: null, status: "active" }];
    const res = await githubPOST(
      post({ action: "installed", installationId: "999", state: createConnectionState("org1", "proj1", "p-lead") }),
      projectCtx,
    );
    expect(res.status).toBe(403);
  });

  it("associates the selected repository and queues exactly one initial sync", async () => {
    state.authUser = authUser();
    const res = await githubPOST(
      post({
        action: "connect",
        installationId: "999",
        repositoryId: "501",
        repositoryOwner: "acme",
        repositoryName: "web",
        defaultBranch: "main",
      }),
      projectCtx,
    );

    expect(res.status).toBe(200);
    const body = await res.json() as {
      ok: boolean;
      jobQueued: boolean;
      connection: { repositoryId: string | null; installationId: string | null };
    };
    expect(body.ok).toBe(true);
    expect(body.jobQueued).toBe(true);
    // The response carries the refreshed connection so the UI can re-render.
    expect(body.connection).toMatchObject({ repositoryId: "501", installationId: "999" });
    expect(state.upserts).toHaveLength(1);
    expect(state.upserts[0]).toMatchObject({
      orgId: "org1",
      projectId: "proj1",
      installationId: "999",
      externalRepoId: "501",
      repositoryOwner: "acme",
      repositoryName: "web",
      detectionEnabled: true,
    });
    expect(state.jobs).toHaveLength(1);
    expect(state.jobs[0]).toMatchObject({
      orgId: "org1",
      projectId: "proj1",
      repositoryId: "501",
      branch: "main",
      beforeSha: null,
      afterSha: "HEAD",
    });
  });

  it("returns a JSON 500 (not an opaque error page) when the integration insert fails", async () => {
    state.authUser = authUser();
    state.failUpsert = true;

    const res = await githubPOST(
      post({
        action: "connect",
        installationId: "999",
        repositoryId: "501",
        repositoryOwner: "acme",
        repositoryName: "web",
        defaultBranch: "main",
      }),
      projectCtx,
    );

    expect(res.status).toBe(500);
    expect(res.headers.get("content-type")).toContain("application/json");
    const body = await res.json() as { error?: string };
    expect(body.error).toBeTruthy();
    expect(state.upserts).toHaveLength(0);
    expect(state.jobs).toHaveLength(0);
  });

  it("still reports success when the repository is saved but the initial sync cannot be queued", async () => {
    state.authUser = authUser();
    state.failJob = true;

    const res = await githubPOST(
      post({
        action: "connect",
        installationId: "999",
        repositoryId: "501",
        repositoryOwner: "acme",
        repositoryName: "web",
        defaultBranch: "main",
      }),
      projectCtx,
    );

    expect(res.status).toBe(200);
    const body = await res.json() as { ok: boolean; jobQueued: boolean };
    expect(body.ok).toBe(true);
    expect(body.jobQueued).toBe(false);
    expect(state.upserts).toHaveLength(1);
    expect(state.jobs).toHaveLength(0);
  });

  it("queues an initial HEAD job and processes it when a never-synced repository is synced", async () => {
    state.authUser = authUser();
    state.upserts.push({
      orgId: "org1",
      projectId: "proj1",
      installationId: "999",
      externalRepoId: "501",
      repositoryOwner: "acme",
      repositoryName: "web",
      defaultBranch: "main",
      detectionEnabled: true,
    });

    const res = await githubPOST(post({ action: "sync" }), projectCtx);

    expect(res.status).toBe(200);
    expect(state.jobs).toHaveLength(1);
    expect(state.jobs[0]).toMatchObject({
      orgId: "org1",
      projectId: "proj1",
      installationId: "999",
      repositoryId: "501",
      branch: "main",
      beforeSha: null,
      afterSha: "HEAD",
    });
    const body = await res.json() as { ok: boolean; job: { id: string } };
    expect(body.ok).toBe(true);
    expect(state.processedJobIds).toContain(body.job.id);
  });

  it("reuses an already queued pending job instead of creating duplicates", async () => {
    state.authUser = authUser();
    state.upserts.push({
      orgId: "org1",
      projectId: "proj1",
      installationId: "999",
      externalRepoId: "501",
      repositoryOwner: "acme",
      repositoryName: "web",
      defaultBranch: "main",
      detectionEnabled: true,
    });

    await githubPOST(post({ action: "sync" }), projectCtx);
    await githubPOST(post({ action: "sync" }), projectCtx);

    expect(state.jobs).toHaveLength(1);
    // The first manual run claims the job; the second sees it running and does
    // not process it again.
    expect(state.claimedJobIds).toEqual([state.jobs[0].id]);
    expect(state.processedJobIds).toEqual([state.jobs[0].id]);
  });

  it("builds an incremental job from the detected and last-synced commits", async () => {
    state.authUser = authUser();
    state.upserts.push({
      orgId: "org1",
      projectId: "proj1",
      installationId: "999",
      externalRepoId: "501",
      repositoryOwner: "acme",
      repositoryName: "web",
      defaultBranch: "main",
      detectionEnabled: true,
      lastDetectedSha: "new-sha",
      lastSyncedSha: "old-sha",
    });

    const res = await githubPOST(post({ action: "sync" }), projectCtx);

    expect(res.status).toBe(200);
    expect(state.jobs).toHaveLength(1);
    expect(state.jobs[0]).toMatchObject({ beforeSha: "old-sha", afterSha: "new-sha" });
  });
});
