import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ authUser: null as unknown }));

vi.mock("@/lib/auth/session", () => ({
  getAuthUserFromSession: async () => state.authUser,
}));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => undefined, delete: vi.fn() }),
}));
vi.mock("@/config/container", () => ({
  withContainer: async (_getCookie: unknown, _orgId: unknown, fn: (...args: unknown[]) => unknown) => {
    try {
      return await fn({
        repositories: {
          workSessions: {
            getById: async () => ({ personId: "someone-else", orgId: "org1" }),
          },
        },
        applicationService: {},
      });
    } catch {
      return new Response(null, { status: 500 });
    }
  },
}));
vi.mock("@/infrastructure/db/session", () => ({
  withOrgContext: async (_orgId: unknown, fn: (...args: unknown[]) => unknown) => {
    try {
      return await fn();
    } catch {
      return new Response(null, { status: 500 });
    }
  },
}));

import { POST as clientsPost } from "@/app/api/clients/route";
import { POST as projectsPost } from "@/app/api/projects/route";
import { PATCH as projectPatch } from "@/app/api/projects/[projectId]/route";
import { POST as aiSuggestPost } from "@/app/api/ai/suggest-tasks/route";
import { GET as importsGet, POST as importsPost } from "@/app/api/imports/route";
import { POST as resolveWorkSession } from "@/app/api/work-session/resolve/route";

function authUser(role: string) {
  return {
    authUserId: `p-${role}`,
    person: {
      id: `p-${role}`,
      orgId: "org1",
      name: role,
      email: `${role}@x.test`,
      role,
      active: true,
    },
    organization: { id: "org1", name: "Org", timezone: "UTC" },
  };
}

function request(body?: unknown) {
  return new Request("http://localhost:3000/api/x", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function status(p: Promise<{ status: number }>) {
  return (await p).status;
}

describe("API authorization uses the central permission matrix", () => {
  beforeEach(() => {
    state.authUser = null;
  });

  it("clients POST requires client:manage", async () => {
    state.authUser = authUser("owner");
    expect(await status(clientsPost(request({ name: "A", contactName: "B" })))).not.toBe(403);
    state.authUser = authUser("manager");
    expect(await status(clientsPost(request({ name: "A", contactName: "B" })))).not.toBe(403);
    state.authUser = authUser("bd");
    expect(await status(clientsPost(request({ name: "A", contactName: "B" })))).not.toBe(403);
    state.authUser = authUser("team_lead");
    expect(await status(clientsPost(request({ name: "A", contactName: "B" })))).toBe(403);
    state.authUser = authUser("developer");
    expect(await status(clientsPost(request({ name: "A", contactName: "B" })))).toBe(403);
  });

  it("projects POST requires project:create (team_lead denied, bd allowed)", async () => {
    state.authUser = authUser("owner");
    expect(await status(projectsPost(request({ name: "X" })))).not.toBe(403);
    state.authUser = authUser("manager");
    expect(await status(projectsPost(request({ name: "X" })))).not.toBe(403);
    state.authUser = authUser("bd");
    expect(await status(projectsPost(request({ name: "X" })))).not.toBe(403);
    state.authUser = authUser("team_lead");
    expect(await status(projectsPost(request({ name: "X" })))).toBe(403);
    state.authUser = authUser("developer");
    expect(await status(projectsPost(request({ name: "X" })))).toBe(403);
  });

  it("project PATCH requires project:edit (owner/manager allowed, team_lead denied)", async () => {
    const req = request({ name: "X" });
    const ctx = { params: Promise.resolve({ projectId: "proj1" }) };
    state.authUser = authUser("owner");
    expect(await status(projectPatch(req, ctx))).not.toBe(403);
    state.authUser = authUser("manager");
    expect(await status(projectPatch(req, ctx))).not.toBe(403);
    state.authUser = authUser("team_lead");
    expect(await status(projectPatch(req, ctx))).toBe(403);
  });

  it("ai suggest-tasks requires ai:use (all roles allowed)", async () => {
    for (const role of ["owner", "manager", "team_lead", "developer", "qa"]) {
      state.authUser = authUser(role);
      expect(await status(aiSuggestPost(request({ projectId: "p" })))).not.toBe(403);
    }
  });

  it("imports POST requires import:manage (team_lead denied)", async () => {
    state.authUser = authUser("owner");
    expect(await status(importsPost(request({})))).not.toBe(403);
    state.authUser = authUser("manager");
    expect(await status(importsPost(request({})))).not.toBe(403);
    state.authUser = authUser("team_lead");
    expect(await status(importsPost(request({})))).toBe(403);
  });

  it("imports GET requires import:manage (team_lead denied)", async () => {
    state.authUser = authUser("owner");
    expect(await status(importsGet())).not.toBe(403);
    state.authUser = authUser("team_lead");
    expect(await status(importsGet())).toBe(403);
  });

  it("work-session resolve requires organization:manage (team_lead/developer denied)", async () => {
    state.authUser = authUser("owner");
    expect(await status(resolveWorkSession(request({ sessionId: "s1" })))).not.toBe(403);
    state.authUser = authUser("manager");
    expect(await status(resolveWorkSession(request({ sessionId: "s1" })))).not.toBe(403);
    state.authUser = authUser("team_lead");
    expect(await status(resolveWorkSession(request({ sessionId: "s1" })))).toBe(403);
    state.authUser = authUser("developer");
    expect(await status(resolveWorkSession(request({ sessionId: "s1" })))).toBe(403);
  });
});
