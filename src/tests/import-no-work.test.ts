import { describe, it, expect } from "vitest";
import { createProjectFromImport } from "@/lib/safe-import/create-project";
import { extractStructuredData } from "@/lib/safe-import/extract-data";
import type { Tx } from "@/infrastructure/db/transaction";

/**
 * Records every insert so we can prove exactly which canonical entities
 * an import approval creates — and which it must never create.
 */
function createRecordingTx() {
  const inserts: Array<{ table: string; values: Record<string, unknown> }> = [];

  const tx = {
    execute: async () => ({}),
    insert: (table: unknown) => {
      const name = getTableName(table as Record<symbol, unknown>);
      const record = () => {
        const values = pendingValues;
        if (values) inserts.push({ table: name, values });
      };
      let pendingValues: Record<string, unknown> | null = null;
      const builder = {
        values: (values: Record<string, unknown>) => {
          pendingValues = values;
          return {
            // thenable for `await tx.insert(t).values({...})`
            then: async (resolve: (v: unknown) => unknown) => {
              record();
              resolve(undefined);
            },
            returning: async () => {
              record();
              return [{ id: `row-${inserts.length}` }];
            },
          };
        },
      };
      return builder;
    },
  } as unknown as Tx;
  return { tx, inserts };
}

function getTableName(table: Record<symbol, unknown>): string {
  for (const key of Object.getOwnPropertySymbols(table)) {
    if (String(key).includes("Name")) {
      return String(table[key]);
    }
  }
  return "unknown";
}

const importInput = {
  importId: "import-1",
  orgId: "org-1",
  clientId: "client-1",
  ownerId: "person-1",
  name: "Mythos",
  slug: "mythos",
  description: "Imported project",
  facts: [{ fact: "Next.js app", type: "stack", confidence: 90 }],
  knowledgeEntries: [
    { topic: "pending_work", content: "Pending work mentioned:\n- Finish authentication\n- Complete 30-question form\n- Deploy staging" },
    { topic: "architecture", content: "Next.js + FastAPI" },
  ],
};

describe("import approval — knowledge only, never work", () => {
  it("creates the project, facts, and knowledge", async () => {
    const { tx, inserts } = createRecordingTx();
    const projectId = await createProjectFromImport({ ...importInput, tx });

    expect(projectId).toBeTruthy();
    const tables = inserts.map((i) => i.table);
    expect(tables).toContain("projects");
    expect(tables).toContain("project_facts");
    expect(tables).toContain("imported_knowledge");
  });

  it("creates ZERO tasks", async () => {
    const { tx, inserts } = createRecordingTx();
    await createProjectFromImport({ ...importInput, tx });
    const taskInserts = inserts.filter((i) => i.table === "tasks" || i.table === "task_state" || i.table === "responsibilities" || i.table === "responsibility_state");
    expect(taskInserts).toHaveLength(0);
  });

  it("creates ZERO active blockers", async () => {
    const { tx, inserts } = createRecordingTx();
    await createProjectFromImport({ ...importInput, tx });
    expect(inserts.filter((i) => i.table === "blockers")).toHaveLength(0);
  });

  it("creates ZERO commitments", async () => {
    const { tx, inserts } = createRecordingTx();
    await createProjectFromImport({ ...importInput, tx });
    expect(inserts.filter((i) => i.table === "commitments")).toHaveLength(0);
  });
});

describe("import extraction — pending work stays knowledge", () => {
  it("keeps pending work as knowledge + suggestions, not canonical work", async () => {
    const data = await extractStructuredData({
      text: [
        "--- FILE: handover.md ---",
        "# Pending",
        "- Finish authentication",
        "- Complete 30-question form",
        "- Deploy staging",
        "",
        "# Architecture",
        "Next.js frontend with a FastAPI backend.",
      ].join("\n"),
      files: [{
        path: "handover.md",
        size: 200,
        type: "md",
        extracted: true,
        text: "# Pending\n- Finish authentication\n- Complete 30-question form\n- Deploy staging\n\n# Architecture\nNext.js frontend with a FastAPI backend.",
      }],
    }, "org");

    // Pending work remains knowledge
    const pending = data.knowledgeEntries?.find((e) => e.topic === "pending_work");
    expect(pending).toBeTruthy();
    expect(pending?.content).toContain("Finish authentication");
    expect(pending?.content).toContain("Deploy staging");

    // And is surfaced as suggestions for the admin — never auto-created
    expect(data.suggestedWork?.some((s) => /authentication/i.test(s.title))).toBe(true);
    expect(data.suggestedWork?.some((s) => /30-question/i.test(s.title))).toBe(true);

    // The extraction result has no canonical work fields at all
    expect("responsibilities" in data).toBe(false);
    expect("blockers" in data).toBe(false);
    expect("commitments" in data).toBe(false);
  });

  it("normalizes knowledge topics to canonical categories", async () => {
    const data = await extractStructuredData({
      text: "--- FILE: docs.md ---\n# Client History\nThey have been a client since 2024.",
      files: [{
        path: "docs.md",
        size: 60,
        type: "md",
        extracted: true,
        text: "# Client History\nThey have been a client since 2024.",
      }],
    }, "org");

    expect(data.knowledgeEntries?.some((e) => e.topic === "client_history")).toBe(true);
  });

  it("does not create 30 micro-tasks from 30 questions", async () => {
    const questions = Array.from({ length: 30 }, (_, i) => `- Question ${i + 1}`).join("\n");
    const data = await extractStructuredData({
      text: `--- FILE: form.md ---\n# Requirements\n${questions}`,
      files: [{
        path: "form.md",
        size: 400,
        type: "md",
        extracted: true,
        text: `# Requirements\n${questions}`,
      }],
    }, "org");

    // A 30-item list is knowledge, not 30 tasks
    expect((data.suggestedWork?.length ?? 0)).toBeLessThanOrEqual(12);
    const requirements = data.knowledgeEntries?.find((e) => e.topic === "requirements");
    expect(requirements).toBeTruthy();
  });
});
