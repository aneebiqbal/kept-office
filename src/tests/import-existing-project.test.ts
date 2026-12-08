import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  authUser: null as unknown,
  tx: null as unknown,
}));

vi.mock("@/lib/auth/session", () => ({
  getAuthUserFromSession: async () => state.authUser,
}));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => undefined }),
}));
vi.mock("@/infrastructure/db/session", () => ({
  withOrgContext: async (_orgId: unknown, fn: () => unknown) => fn(),
}));
vi.mock("@/infrastructure/db/transaction", () => ({
  runInTransaction: async (fn: (tx: unknown) => unknown) => fn(state.tx),
}));

import { PATCH } from "@/app/api/imports/[importId]/route";

function authUser(role: string) {
  return {
    authUserId: `p-${role}`,
    person: { id: `p-${role}`, orgId: "org1", name: role, email: `${role}@x.test`, role, active: true },
    organization: { id: "org1", name: "Org", timezone: "UTC" },
  };
}

function tableName(table: unknown): string {
  for (const key of Object.getOwnPropertySymbols(table as Record<symbol, unknown>)) {
    if (String(key).includes("Name")) return String((table as Record<symbol, unknown>)[key]);
  }
  return "unknown";
}

function createFakeTx(config: {
  importRow?: Record<string, unknown> | null;
  projectRow?: Record<string, unknown> | null;
  clientRows?: Array<Record<string, unknown>>;
  existingFacts?: Array<Record<string, unknown>>;
  existingKnowledge?: Array<Record<string, unknown>>;
}) {
  const inserts: Array<{ table: string; values: Record<string, unknown> }> = [];
  const updates: Array<{ table: string; values: Record<string, unknown> }> = [];

  const rowsFor = (name: string) => {
    if (name === "project_imports") return config.importRow ? [config.importRow] : [];
    if (name === "projects") return config.projectRow ? [config.projectRow] : [];
    if (name === "clients") return config.clientRows ?? [];
    if (name === "project_facts") return config.existingFacts ?? [];
    if (name === "imported_knowledge") return config.existingKnowledge ?? [];
    return [];
  };

  const tx = {
    execute: async () => ({}),
    select: () => ({
      from: (table: unknown) => {
        const name = tableName(table);
        const rows = rowsFor(name);
        const limitResult = {
          for: async () => rows,
          then: async (resolve: (value: unknown) => unknown) => resolve(rows),
        };
        const whereResult = {
          limit: (_count: number) => limitResult,
          then: async (resolve: (value: unknown) => unknown) => resolve(rows),
        };
        return { where: () => whereResult };
      },
    }),
    insert: (table: unknown) => {
      const name = tableName(table);
      return {
        values: (values: Record<string, unknown>) => ({
          then: async (resolve: (value: unknown) => unknown) => {
            inserts.push({ table: name, values });
            resolve(undefined);
          },
          returning: async () => {
            inserts.push({ table: name, values });
            return [{ id: "new-row" }];
          },
        }),
      };
    },
    update: (table: unknown) => {
      const name = tableName(table);
      return {
        set: (values: Record<string, unknown>) => ({
          where: async () => {
            updates.push({ table: name, values });
            return [];
          },
        }),
      };
    },
  };

  return { tx, inserts, updates };
}

const importRow = {
  id: "imp1",
  orgId: "org1",
  clientId: null,
  uploadedBy: "p-owner",
  status: "ready_for_review",
  targetProjectId: "proj1",
  originalFilename: "handover.zip",
  extractedText: "Some handover text",
  extractedData: {
    facts: [{ fact: "Next.js app", type: "stack", confidence: 90 }],
    knowledgeEntries: [{ topic: "architecture", content: "Next.js + FastAPI", source: "docs/arch.md" }],
    suggestedWork: [],
    clientContext: {},
  },
  fileManifest: [],
  fileSizeBytes: 100,
  resultingProjectId: null,
};

const projectRow = {
  id: "proj1",
  orgId: "org1",
  clientId: "client1",
  name: "Relay",
  slug: "relay",
  status: "active",
};

function patch(body: unknown) {
  return new Request("http://localhost/api/imports/imp1", {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

const ctx = { params: Promise.resolve({ importId: "imp1" }) };

describe("import approval into an existing project", () => {
  beforeEach(() => {
    state.authUser = authUser("owner");
  });

  it("attaches facts and knowledge to the existing project without creating a project", async () => {
    const { tx, inserts, updates } = createFakeTx({ importRow, projectRow });
    state.tx = tx;

    const res = await PATCH(patch({ action: "approve" }), ctx);
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ status: "approved", projectId: "proj1" });

    const tables = inserts.map((row) => row.table);
    expect(tables).not.toContain("projects");
    expect(tables).toContain("project_facts");
    expect(tables).toContain("imported_knowledge");

    const fact = inserts.find((row) => row.table === "project_facts");
    expect(fact?.values).toMatchObject({ orgId: "org1", projectId: "proj1", source: "import" });
    const knowledge = inserts.find((row) => row.table === "imported_knowledge");
    expect(knowledge?.values).toMatchObject({
      orgId: "org1",
      projectId: "proj1",
      importId: "imp1",
      topic: "architecture",
    });

    const importUpdate = updates.find((row) => row.table === "project_imports");
    expect(importUpdate?.values).toMatchObject({ status: "approved", resultingProjectId: "proj1" });
  });

  it("skips facts and knowledge already present on the project", async () => {
    const { tx, inserts } = createFakeTx({
      importRow,
      projectRow,
      existingFacts: [{ fact: "Next.js app" }],
      existingKnowledge: [{ topic: "architecture", content: "Next.js + FastAPI" }],
    });
    state.tx = tx;

    const res = await PATCH(patch({ action: "approve" }), ctx);
    expect(res.status).toBe(200);
    expect(inserts.filter((row) => row.table === "project_facts")).toHaveLength(0);
    expect(inserts.filter((row) => row.table === "imported_knowledge")).toHaveLength(0);
  });

  it("prevents approving the same import twice", async () => {
    const { tx, inserts } = createFakeTx({
      importRow: { ...importRow, status: "approved" },
      projectRow,
    });
    state.tx = tx;

    const res = await PATCH(patch({ action: "approve" }), ctx);
    expect(res.status).toBe(400);
    expect(inserts).toHaveLength(0);
  });

  it("rejects a PATCH with a missing or invalid action", async () => {
    const { tx, inserts } = createFakeTx({ importRow, projectRow });
    state.tx = tx;

    expect((await PATCH(patch({}), ctx)).status).toBe(400);
    expect((await PATCH(patch({ action: "maybe" }), ctx)).status).toBe(400);
    expect(inserts).toHaveLength(0);
  });

  it("rejects a target project outside the authenticated organisation", async () => {
    const { tx, inserts } = createFakeTx({
      importRow,
      projectRow: { ...projectRow, orgId: "org2" },
    });
    state.tx = tx;

    const res = await PATCH(patch({ action: "approve" }), ctx);
    expect(res.status).toBe(404);
    expect(inserts).toHaveLength(0);
  });

  it("rejects an import without touching project knowledge", async () => {
    const { tx, inserts, updates } = createFakeTx({ importRow, projectRow });
    state.tx = tx;

    const res = await PATCH(patch({ action: "reject" }), ctx);
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ status: "rejected" });
    expect(inserts).toHaveLength(0);
    expect(updates.find((row) => row.table === "project_imports")?.values).toMatchObject({
      status: "rejected",
    });
  });
});

describe("import approval still creates a new project", () => {
  beforeEach(() => {
    state.authUser = authUser("owner");
  });

  it("creates the project, client, facts and knowledge when no target project is set", async () => {
    const { tx, inserts, updates } = createFakeTx({
      importRow: { ...importRow, targetProjectId: null },
      clientRows: [],
    });
    state.tx = tx;

    const res = await PATCH(patch({ action: "approve", name: "Mythos", slug: "mythos" }), ctx);
    expect(res.status).toBe(200);

    const tables = inserts.map((row) => row.table);
    expect(tables).toContain("projects");
    expect(tables).toContain("clients");
    expect(tables).toContain("project_facts");
    expect(tables).toContain("imported_knowledge");

    const importUpdate = updates.find((row) => row.table === "project_imports");
    expect(importUpdate?.values).toMatchObject({ status: "approved" });
  });

  it("rejects a client that does not belong to the organisation", async () => {
    const { tx, inserts } = createFakeTx({
      importRow: { ...importRow, targetProjectId: null },
      clientRows: [],
    });
    state.tx = tx;

    const res = await PATCH(patch({
      action: "approve",
      name: "Mythos",
      slug: "mythos",
      clientId: "client-x",
    }), ctx);

    expect(res.status).toBe(400);
    expect(inserts).toHaveLength(0);
  });
});
