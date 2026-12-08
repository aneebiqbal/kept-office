import { describe, expect, it } from "vitest";
import {
  dedupeFacts,
  dedupeKnowledge,
  factKey,
  knowledgeKey,
  normalizeKnowledgeText,
} from "@/lib/safe-import/dedupe";
import { attachImportToExistingProject } from "@/lib/safe-import/attach-knowledge";
import { buildClientReplyContext } from "@/application/client-reply-context";
import type { Repositories } from "@/application/services";
import type { Tx } from "@/infrastructure/db/transaction";
import { MockProjectRepository } from "@/infrastructure/repositories/mock/project";
import { MockClientRepository } from "@/infrastructure/repositories/mock/client";
import { MockTaskRepository } from "@/infrastructure/repositories/mock/task";
import { MockPersonRepository } from "@/infrastructure/repositories/mock/person";
import { MockCommitmentRepository } from "@/infrastructure/repositories/mock/commitment";
import { MockEventRepository } from "@/infrastructure/repositories/mock/event";
import { MockKnowledgeRepository } from "@/infrastructure/repositories/mock/knowledge";
import { MockOrganizationAiRepository } from "@/infrastructure/repositories/mock/organization-ai";
import { MockGitHubRepository } from "@/infrastructure/repositories/mock/github";
import { MockKnowledgeMaintenanceRepository } from "@/infrastructure/repositories/mock/knowledge-maintenance";
import { MockMessageRepository } from "@/infrastructure/repositories/mock/message";
import { SEED_PROJECT_RELAY, SEED_ORG_ID } from "@/mocks/seeds/seed-ids";

describe("knowledge dedupe helpers", () => {
  it("normalises whitespace and case", () => {
    expect(normalizeKnowledgeText("  Next.js   App ")).toBe("next.js app");
  });

  it("builds stable fact and knowledge keys", () => {
    expect(factKey("  Next.js  App ")).toBe(factKey("next.js app"));
    expect(knowledgeKey("Client", "  Client since 2024 "))
      .toBe(knowledgeKey("client_history", "client since 2024"));
  });

  it("skips facts already on the project and duplicates inside the import", () => {
    const result = dedupeFacts(
      [
        { fact: "Next.js app", type: "stack", confidence: 90 },
        { fact: "next.js   app", type: "stack", confidence: 80 },
        { fact: "Postgres database", type: "stack", confidence: 90 },
        { fact: "   ", type: "stack", confidence: 10 },
      ],
      [{ fact: "NEXT.js app" }],
    );

    expect(result.kept).toEqual([{ fact: "Postgres database", type: "stack", confidence: 90 }]);
    expect(result.skipped).toHaveLength(3);
  });

  it("skips knowledge already on the project, matching canonical topic and content", () => {
    const result = dedupeKnowledge(
      [
        { topic: "architecture", content: "Next.js + FastAPI" },
        { topic: "Architecture", content: "next.js   + fastapi" },
        { topic: "overview", content: "A client project" },
      ],
      [{ topic: "architecture", content: "Next.js + FastAPI" }],
    );

    expect(result.kept).toEqual([{ topic: "overview", content: "A client project" }]);
    expect(result.skipped).toHaveLength(2);
  });
});

function tableName(table: unknown): string {
  for (const key of Object.getOwnPropertySymbols(table as Record<symbol, unknown>)) {
    if (String(key).includes("Name")) return String((table as Record<symbol, unknown>)[key]);
  }
  return "unknown";
}

function createFakeTx(config: {
  existingFacts?: Array<Record<string, unknown>>;
  existingKnowledge?: Array<Record<string, unknown>>;
}) {
  const inserts: Array<{ table: string; values: Record<string, unknown> }> = [];

  const rowsFor = (name: string) => {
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
        const whereResult = {
          limit: async (_count: number) => rows,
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
  } as unknown as Tx;

  return { tx, inserts };
}

describe("attachImportToExistingProject", () => {
  const baseInput = {
    importId: "import-1",
    orgId: "org-1",
    projectId: "project-1",
    ownerId: "person-1",
    facts: [
      { fact: "Next.js app", type: "stack", confidence: 90 },
      { fact: "Postgres database", type: "stack", confidence: 80 },
    ],
    knowledgeEntries: [
      { topic: "architecture", content: "Next.js + FastAPI", source: "docs/arch.md" },
      { topic: "overview", content: "A client project" },
    ],
  };

  it("adds facts and knowledge to the existing project without creating a project", async () => {
    const { tx, inserts } = createFakeTx({});
    const result = await attachImportToExistingProject({ ...baseInput, tx });

    const tables = inserts.map((row) => row.table);
    expect(tables).not.toContain("projects");
    expect(tables).toContain("project_facts");
    expect(tables).toContain("imported_knowledge");

    const factInsert = inserts.find((row) => row.table === "project_facts");
    expect(factInsert?.values).toMatchObject({
      orgId: "org-1",
      projectId: "project-1",
      source: "import",
      addedBy: "person-1",
    });

    const knowledgeInsert = inserts.find((row) => row.table === "imported_knowledge");
    expect(knowledgeInsert?.values).toMatchObject({
      orgId: "org-1",
      projectId: "project-1",
      importId: "import-1",
      topic: "architecture",
      sourceFile: "docs/arch.md",
    });

    expect(result).toEqual({
      factsAdded: 2,
      knowledgeAdded: 2,
      factsSkipped: 0,
      knowledgeSkipped: 0,
    });
  });

  it("skips facts and knowledge already present and reports the counts", async () => {
    const { tx, inserts } = createFakeTx({
      existingFacts: [{ fact: "Next.js app" }],
      existingKnowledge: [{ topic: "architecture", content: "Next.js + FastAPI" }],
    });

    const result = await attachImportToExistingProject({ ...baseInput, tx });

    expect(result).toEqual({
      factsAdded: 1,
      knowledgeAdded: 1,
      factsSkipped: 1,
      knowledgeSkipped: 1,
    });
    expect(inserts.filter((row) => row.table === "project_facts")).toHaveLength(1);
    expect(inserts.filter((row) => row.table === "imported_knowledge")).toHaveLength(1);
  });
});

describe("newly added knowledge is available to the reply context", () => {
  function repos(): Repositories {
    return {
      projects: new MockProjectRepository(),
      clients: new MockClientRepository(),
      tasks: new MockTaskRepository(),
      people: new MockPersonRepository(),
      commitments: new MockCommitmentRepository(),
      events: new MockEventRepository(),
      knowledge: new MockKnowledgeRepository(),

      organizationAi: new MockOrganizationAiRepository(),
      github: new MockGitHubRepository(),
      knowledgeMaintenance: new MockKnowledgeMaintenanceRepository(),
      messages: new MockMessageRepository(),
    } as unknown as Repositories;
  }

  it("retrieves a manually created knowledge entry", async () => {
    const repositories = repos();
    await repositories.knowledge.create({
      orgId: SEED_ORG_ID,
      projectId: SEED_PROJECT_RELAY,
      importId: null,
      topic: "technical_context",
      content: "UniqueZebraKnowledge about the billing exporter",
      sourceFile: null,
      tags: [],
    });

    const context = await buildClientReplyContext(
      repositories,
      SEED_PROJECT_RELAY,
      "Tell me about UniqueZebraKnowledge",
    );

    expect(context.knowledge.some((entry) => entry.includes("UniqueZebraKnowledge"))).toBe(true);
  });

  it("retrieves a newly added fact", async () => {
    const repositories = repos();
    await repositories.projects.addFact({
      orgId: SEED_ORG_ID,
      projectId: SEED_PROJECT_RELAY,
      factType: "stack",
      fact: "UniqueZebraFact uses a custom ledger",
      source: "manual",
      addedBy: null,
    });

    const context = await buildClientReplyContext(
      repositories,
      SEED_PROJECT_RELAY,
      "What do we know about UniqueZebraFact",
    );

    expect(context.facts.some((fact) => fact.includes("UniqueZebraFact"))).toBe(true);
  });
});
