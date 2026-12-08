import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  authUser: null as unknown,
  project: null as unknown,
  created: null as Record<string, unknown> | null,
}));

vi.mock("@/lib/auth/session", () => ({
  getAuthUserFromSession: async () => state.authUser,
}));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => undefined }),
}));
vi.mock("@/config/container", () => ({
  withContainer: async (
    _getCookie: unknown,
    _orgId: unknown,
    fn: (container: unknown) => unknown,
  ) => fn({
    repositories: {
      projects: { getById: async () => state.project },
      knowledge: {
        create: async (data: Record<string, unknown>) => {
          state.created = data;
          return { id: "knowledge-1", ...data, createdAt: new Date("2026-01-01T00:00:00Z") };
        },
      },
    },
  }),
}));
vi.mock("@/infrastructure/db/transaction", () => ({
  runInTransaction: async (fn: (tx: unknown) => unknown) => fn({ execute: async () => ({}) }),
}));

import { POST } from "@/app/api/projects/[projectId]/knowledge/route";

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

function request(body: unknown) {
  return new Request("http://localhost/api/projects/proj1/knowledge", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

const ctx = { params: Promise.resolve({ projectId: "proj1" }) };

describe("POST /api/projects/[projectId]/knowledge", () => {
  beforeEach(() => {
    state.authUser = null;
    state.project = project;
    state.created = null;
  });

  it("rejects unauthenticated requests", async () => {
    const res = await POST(request({ topic: "overview", content: "Hello" }), ctx);
    expect(res.status).toBe(401);
  });

  it("rejects roles without project:edit", async () => {
    state.authUser = authUser("team_lead");
    const res = await POST(request({ topic: "overview", content: "Hello" }), ctx);
    expect(res.status).toBe(403);
  });

  it("returns 404 when the project does not belong to the organisation", async () => {
    state.authUser = authUser("owner");
    state.project = { ...project, orgId: "org2" };
    const res = await POST(request({ topic: "overview", content: "Hello" }), ctx);
    expect(res.status).toBe(404);
  });

  it("validates that content is present", async () => {
    state.authUser = authUser("owner");
    const res = await POST(request({ topic: "overview", content: "   " }), ctx);
    expect(res.status).toBe(400);
  });

  it("validates the content length", async () => {
    state.authUser = authUser("owner");
    const res = await POST(request({ topic: "overview", content: "x".repeat(20001) }), ctx);
    expect(res.status).toBe(400);
  });

  it("creates a knowledge entry scoped to the project and normalises the topic", async () => {
    state.authUser = authUser("owner");
    const res = await POST(request({
      topic: "Client",
      content: "  Client since 2024.  ",
      tags: [" Billing ", "", "billing", 42],
    }), ctx);

    expect(res.status).toBe(201);
    expect(state.created).toMatchObject({
      orgId: "org1",
      projectId: "proj1",
      importId: null,
      topic: "client_history",
      content: "Client since 2024.",
      sourceFile: null,
      tags: ["Billing", "billing"],
    });

    const data = await res.json() as { entry: { id: string; topic: string } };
    expect(data.entry.id).toBe("knowledge-1");
    expect(data.entry.topic).toBe("client_history");
  });
});
