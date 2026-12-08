import { beforeEach, describe, expect, it, vi } from "vitest";
import { MockGitHubRepository } from "@/infrastructure/repositories/mock/github";

const state = vi.hoisted(() => ({
  secret: "" as string,
  recovered: [] as string[],
  integrations: [] as Array<Record<string, unknown>>,
  jobs: [] as Array<Record<string, unknown>>,
  claimOrder: [] as string[],
  processedJobIds: [] as string[],
  committed: [] as string[],
  released: [] as string[],
  orgIds: ["org-1", "org-2"] as string[],
  orgs: new Map<string, Record<string, unknown>>( [
    ["org-1", { id: "org-1", timezone: "Asia/Karachi" }],
    ["org-2", { id: "org-2", timezone: "America/New_York" }],
  ]),
  evaluateCalls: [] as Array<{ orgId: string; timezone: string }>,
  escalations: new Map<string, Record<string, unknown>>(),
  lastEvents: [] as Array<Record<string, unknown>>,
  notificationsCreated: 0,
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => undefined }),
}));
vi.mock("@/lib/auth/session", () => ({
  getAuthUserFromSession: async () => null,
}));
vi.mock("@/application/github/sync-service", () => ({
  GitHubSyncService: class {
    async processJob(id: string) {
      state.processedJobIds.push(id);
    }
  },
}));
vi.mock("@/application/execution-escalation-service", () => ({
  ExecutionEscalationService: class {
    async evaluateOrg(orgId: string, timezone: string) {
      state.evaluateCalls.push({ orgId, timezone });
      return state.escalations;
    }
  },
}));
vi.mock("@/config/container", () => ({
  withContainer: async (
    _getCookie: unknown,
    _orgId: string,
    fn: (container: unknown) => unknown,
  ) =>
    fn({
      aiExecutor: {},
      repositories: {
        github: {
          recoverStaleSyncJobs: async () => state.recovered,
          listActiveIntegrations: async () => state.integrations,
          listSyncJobs: async (projectId: string) =>
            state.jobs.filter((row) => row.projectId === projectId),
          createSyncJob: async (data: Record<string, unknown>) => {
            const created = { id: `job-${state.jobs.length + 1}`, status: "pending", ...data };
            state.jobs.push(created);
            return created;
          },
          claimNextSyncJobSystem: async (worker: string) => {
            const pending = state.jobs.find((row) => row.status === "pending");
            if (!pending) return null;
            pending.status = "running";
            state.claimOrder.push(worker);
            const id = String(pending.id);
            return {
              job: { ...pending, status: "running" },
              commit: async () => {
                state.committed.push(id);
              },
              release: async () => {
                state.released.push(id);
              },
            };
          },
        },
        organizations: {
          listOrganisationIds: async () => state.orgIds,
          getById: async (id: string) => state.orgs.get(id) ?? null,
        },
        events: {
          getByTaskAndType: async () => state.lastEvents,
          create: async () => ({}),
        },
        tasks: {
          getById: async (id: string) => ({ id, assignedTo: "person-1", title: "Task" }),
        },
        notifications: {
          create: async () => {
            state.notificationsCreated += 1;
          },
        },
        teams: { getByOrgId: async () => [] },
        teamMembers: { getByTeamId: async () => [] },
      },
    }),
}));

import { GET as githubGET, POST as githubPOST } from "@/app/api/cron/github-sync/route";
import { GET as escalationGET, POST as escalationPOST } from "@/app/api/execution/escalation-evaluate/route";

function request(url: string, method: string, body?: unknown, authorization?: string) {
  const headers: Record<string, string> = {};
  if (body) headers["content-type"] = "application/json";
  if (authorization) headers.authorization = authorization;
  return new Request(url, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
}

beforeEach(() => {
  state.secret = "";
  state.recovered = [];
  state.integrations = [];
  state.jobs = [];
  state.claimOrder = [];
  state.processedJobIds = [];
  state.committed = [];
  state.released = [];
  state.orgIds = ["org-1", "org-2"];
  state.evaluateCalls = [];
  state.escalations = new Map();
  state.lastEvents = [];
  state.notificationsCreated = 0;
  delete process.env.CRON_SECRET;
});

describe("GitHub sync cron endpoint", () => {
  it("accepts GET with a valid secret, recovers stale claims, discovers checks and drains jobs", async () => {
    process.env.CRON_SECRET = "test-secret";
    state.recovered = ["stale-job"];
    state.integrations = [
      {
        orgId: "org-1",
        projectId: "proj-1",
        installationId: "999",
        externalRepoId: "501",
        repositoryOwner: "acme",
        repositoryName: "web",
        defaultBranch: "main",
        lastSyncedSha: "old-sha",
      },
    ];
    state.jobs.push({ id: "job-existing", projectId: "proj-2", status: "pending" });

    const res = await githubGET(
      request("http://localhost/api/cron/github-sync", "GET", undefined, "Bearer test-secret"),
    );

    expect(res.status).toBe(200);
    const body = await res.json() as { recovered: number; queued: number; processed: number };
    expect(body.recovered).toBe(1);
    // A check job was queued only for proj-1; proj-2 already had a pending job.
    expect(body.queued).toBe(1);
    expect(state.jobs[1]).toMatchObject({
      projectId: "proj-1",
      beforeSha: "old-sha",
      afterSha: "HEAD",
      branch: "main",
    });
    // Two pending jobs (existing + newly queued) were drained through the claim path.
    expect(body.processed).toBe(2);
    expect(state.processedJobIds.sort()).toEqual(["job-2", "job-existing"]);
    expect(state.committed.sort()).toEqual(["job-2", "job-existing"]);
  });

  it("also accepts POST with the same contract", async () => {
    process.env.CRON_SECRET = "test-secret";
    const res = await githubPOST(
      request("http://localhost/api/cron/github-sync", "POST", undefined, "Bearer test-secret"),
    );
    expect(res.status).toBe(200);
  });

  it("fails closed when the secret is missing or invalid", async () => {
    const missing = await githubGET(request("http://localhost/api/cron/github-sync", "GET"));
    expect(missing.status).toBe(503);

    process.env.CRON_SECRET = "expected";
    const wrong = new Request("http://localhost/api/cron/github-sync", {
      method: "GET",
      headers: { authorization: "Bearer wrong" },
    });
    expect((await githubGET(wrong)).status).toBe(401);

    const absent = new Request("http://localhost/api/cron/github-sync", { method: "GET" });
    expect((await githubGET(absent)).status).toBe(401);
  });
});

describe("escalation cron endpoint", () => {
  it("evaluates every organisation with its configured timezone on GET", async () => {
    process.env.CRON_SECRET = "test-secret";
    state.escalations = new Map();

    const res = await escalationGET(
      request("http://localhost/api/execution/escalation-evaluate", "GET", undefined, "Bearer test-secret"),
    );

    expect(res.status).toBe(200);
    const body = await res.json() as { organisations: number; totalEvaluated: number };
    expect(body.organisations).toBe(2);
    expect(state.evaluateCalls).toEqual([
      { orgId: "org-1", timezone: "Asia/Karachi" },
      { orgId: "org-2", timezone: "America/New_York" },
    ]);
  });

  it("does not duplicate notifications when the level has not changed", async () => {
    process.env.CRON_SECRET = "test-secret";
    state.escalations = new Map([
      ["task-1", {
        level: "CRITICAL",
        reason: "OVERDUE",
        detail: "Overdue",
        notifyAssignee: true,
        notifyLead: false,
      }],
    ]);

    await escalationGET(
      request("http://localhost/api/execution/escalation-evaluate", "GET", undefined, "Bearer test-secret"),
    );
    expect(state.notificationsCreated).toBe(2); // one per org on first sight

    state.lastEvents = [{ payload: { level: "CRITICAL" } }];
    await escalationGET(
      request("http://localhost/api/execution/escalation-evaluate", "GET", undefined, "Bearer test-secret"),
    );
    expect(state.notificationsCreated).toBe(2);
  });

  it("rejects a missing or invalid secret", async () => {
    expect((await escalationGET(request("http://localhost/x", "GET"))).status).toBe(503);
    process.env.CRON_SECRET = "expected";
    const wrong = new Request("http://localhost/x", {
      method: "GET",
      headers: { authorization: "Bearer nope" },
    });
    expect((await escalationGET(wrong)).status).toBe(401);
  });

  it("still supports a specific-org POST for the bearer path", async () => {
    process.env.CRON_SECRET = "test-secret";
    const res = await escalationPOST(
      request("http://localhost/api/execution/escalation-evaluate", "POST", { orgId: "org-1" }, "Bearer test-secret"),
    );
    expect(res.status).toBe(200);
    expect(state.evaluateCalls).toContainEqual({ orgId: "org-1", timezone: "Asia/Karachi" });
  });
});

describe("queue ownership and stale claim recovery", () => {
  it("never lets two workers claim the same project job", async () => {
    const repositories = new MockGitHubRepository();
    const job = await repositories.createSyncJob({
      orgId: "org-1",
      projectId: "proj-1",
      installationId: "999",
      repositoryId: "501",
      repositoryOwner: "acme",
      repositoryName: "web",
      branch: "main",
      beforeSha: null,
      afterSha: "HEAD",
    });

    const [first, second] = await Promise.all([
      repositories.claimProjectSyncJob("proj-1", "worker-a"),
      repositories.claimProjectSyncJob("proj-1", "worker-b"),
    ]);
    expect([first?.id ?? null, second?.id ?? null].filter(Boolean)).toEqual([job.id]);
    expect(await repositories.claimProjectSyncJob("proj-1", "worker-c")).toBeNull();
  });

  it("recovers only stale running claims and preserves retry state", async () => {
    const repositories = new MockGitHubRepository();
    const job = await repositories.createSyncJob({
      orgId: "org-1",
      projectId: "proj-1",
      installationId: "999",
      repositoryId: "501",
      repositoryOwner: "acme",
      repositoryName: "web",
      branch: "main",
      beforeSha: null,
      afterSha: "HEAD",
    });
    await repositories.claimNextSyncJob("worker-a");

    // Fresh claim: nothing is reclaimed.
    expect(await repositories.recoverStaleSyncJobs(60_000)).toEqual([]);

    const stored = await repositories.getSyncJob(job.id);
    stored!.claimedAt = new Date(Date.now() - 10 * 60 * 1000);
    expect(await repositories.recoverStaleSyncJobs(5 * 60 * 1000)).toEqual([job.id]);

    const recovered = await repositories.getSyncJob(job.id);
    expect(recovered?.status).toBe("pending");
    expect(recovered?.claimedAt).toBeNull();
    expect(recovered?.attempts).toBe(0);

    await repositories.failSyncJob(job.id, "boom", 60_000);
    let afterFailure = await repositories.getSyncJob(job.id);
    expect(afterFailure?.status).toBe("pending");
    expect(afterFailure?.attempts).toBe(1);

    for (let index = 0; index < 4; index += 1) {
      await repositories.failSyncJob(job.id, "boom", 60_000);
    }
    afterFailure = await repositories.getSyncJob(job.id);
    expect(afterFailure?.status).toBe("failed");
    expect(afterFailure?.attempts).toBe(5);
  });
});
