import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Repositories } from "@/application/services";
import type { AiExecutor, AiTask } from "@/infrastructure/ai/router";
import {
  buildExtractionUnits,
  extractProjectUnderstanding,
  formatExtractionUnit,
  prepareExtractionFiles,
  rankSourcePaths,
  type ExtractionFileInput,
} from "@/application/knowledge/extraction-engine";
import { ProjectKnowledgeService } from "@/application/knowledge/project-knowledge-service";
import { MockGitHubRepository } from "@/infrastructure/repositories/mock/github";
import { MockKnowledgeMaintenanceRepository } from "@/infrastructure/repositories/mock/knowledge-maintenance";

const ORG_ID = "org-1";
const PROJECT_ID = "proj-1";
const originalVitest = process.env.VITEST;

beforeAll(() => {
  // The extractor bypasses the AI call under VITEST; these tests exercise it.
  delete process.env.VITEST;
});

afterAll(() => {
  if (originalVitest === undefined) delete process.env.VITEST;
  else process.env.VITEST = originalVitest;
});

function stubExecutor(handler: (task: AiTask, prompt: string) => unknown): AiExecutor {
  return {
    generateText: async (task: AiTask) => ({
      text: "",
      inputTokens: 0,
      outputTokens: 0,
      model: "mock",
      provider: "mock",
      task,
    }),
    generateStructured: (async <T,>(task: AiTask, prompt: string) => ({
      data: handler(task, prompt) as T,
      inputTokens: 0,
      outputTokens: 0,
      model: "mock",
      provider: "mock",
      task,
    })) as AiExecutor["generateStructured"],
  };
}

function input(path: string, text: string, sourceType: "zip" | "github" = "zip"): ExtractionFileInput {
  return { path, text, sourceType };
}

describe("shared extraction engine", () => {
  it("filters low-value files and prioritises manifests/README/source", () => {
    const { files, ignoredPaths } = prepareExtractionFiles([
      input("src/index.ts", "export const x = 1;"),
      input(".gitignore", "node_modules/"),
      input("package-lock.json", "{}"),
      input("assets/logo.png", "binary"),
      input(".env", "SECRET=1"),
      input("package.json", '{"name":"app"}'),
      input("README.md", "# App"),
    ]);

    expect(files.map((file) => file.path)).toEqual([
      "README.md",
      "package.json",
      "src/index.ts",
    ]);
    expect(new Set(ignoredPaths)).toEqual(
      new Set([".gitignore", "package-lock.json", "assets/logo.png", ".env"]),
    );
  });

  it("ranks repository paths without reading their contents", () => {
    const ranked = rankSourcePaths([
      { path: "src/a.ts" },
      { path: "README.md" },
      { path: "package.json" },
      { path: "docs/guide.md" },
    ]).map((entry) => entry.path);

    expect(ranked).toEqual(["README.md", "package.json", "docs/guide.md", "src/a.ts"]);
  });

  it("groups related files into whole-file units and preserves paths", () => {
    const { files } = prepareExtractionFiles([
      input("src/a.ts", "export const a = 1;"),
      input("src/b.ts", "export const b = 2;"),
      input("docs/guide.md", "# Guide"),
    ]);
    const units = buildExtractionUnits(files);

    expect(units.map((unit) => unit.key)).toEqual(["docs", "src"]);
    const src = units.find((unit) => unit.key === "src")!;
    const rendered = formatExtractionUnit(src);
    expect(rendered).toContain("--- FILE: src/a.ts ---");
    expect(rendered).toContain("--- FILE: src/b.ts ---");
    expect(rendered).toContain("export const b = 2;");
  });

  it("truncates an oversized single file at a line boundary instead of splitting it", () => {
    const big = `const header = "keep";\n${"x".repeat(70_000)}\n`;
    const { files } = prepareExtractionFiles([input("src/big.ts", big)]);
    const units = buildExtractionUnits(files);

    expect(units).toHaveLength(1);
    const rendered = formatExtractionUnit(units[0]);
    expect(rendered.startsWith("--- FILE: src/big.ts ---")).toBe(true);
    expect(rendered).toContain("[file truncated for model context]");
    expect(rendered.length).toBeLessThan(big.length);
  });

  it("extracts structured understanding with accurate attribution and synthesis", async () => {
    const ai = stubExecutor((task, prompt) => {
      if (task === "PROJECT_IMPORT_SYNTHESIS") {
        return {
          overview: "MemeWar is a browser game built with TypeScript.",
          knowledgeEntries: [{ topic: "technical_context", content: "Client/server split." }],
          facts: [{ fact: "Vite", type: "tool", confidence: 90 }],
        };
      }
      const isDocs = prompt.includes("docs/ARCHITECTURE.md");
      const source = isDocs ? "docs/ARCHITECTURE.md" : prompt.includes("src/game.ts") ? "src/game.ts" : "README.md";
      return {
        summary: isDocs ? "Architecture documentation." : "Core application code.",
        modules: [{ name: isDocs ? "docs" : "game", responsibility: "Core behaviour.", files: [source] }],
        knowledgeEntries: [
          {
            topic: "architecture",
            content: isDocs ? "Layered client/server design." : "The game loop is frame-based.",
            source,
            sources: [source],
          },
        ],
        facts: [{ fact: "TypeScript", type: "language", confidence: 95, source, sources: [source] }],
      };
    });

    for (const sourceType of ["zip", "github"] as const) {
      const result = await extractProjectUnderstanding(
        [
          input("README.md", "# MemeWar", sourceType),
          input("docs/ARCHITECTURE.md", "# Architecture", sourceType),
          input("src/game.ts", "export function loop() {}", sourceType),
        ],
        ORG_ID,
        ai,
        { sourceType },
      );

      expect(result.overview).toContain("browser game");
      expect(result.facts.some((fact) => fact.fact === "TypeScript")).toBe(true);
      expect(result.facts.some((fact) => fact.fact === "Vite")).toBe(true);
      expect(result.modules.map((module) => module.name)).toEqual(expect.arrayContaining(["docs", "game"]));

      const docsEntry = result.knowledgeEntries.find((entry) => entry.content.includes("Layered"));
      expect(docsEntry?.sources).toEqual(["docs/ARCHITECTURE.md"]);
      expect(result.processedFiles.map((file) => file.sourceType).every((value) => value === sourceType)).toBe(true);
    }
  });
});

describe("extraction persistence", () => {
  function repos(): Repositories {
    return {
      github: new MockGitHubRepository(),
      knowledgeMaintenance: new MockKnowledgeMaintenanceRepository(),
    } as unknown as Repositories;
  }

  it("links every knowledge record and fact to its real supporting files", async () => {
    const repositories = repos();
    const ai = stubExecutor((task) => {
      if (task === "PROJECT_IMPORT_FILE") {
        return {
          summary: "Two small modules.",
          knowledgeEntries: [{ topic: "architecture", content: "a.ts calls b.ts.", source: "b.ts", sources: ["b.ts"] }],
          facts: [{ fact: "b.ts exports the entry point", type: "context", confidence: 80, source: "a.ts", sources: ["a.ts"] }],
        };
      }
      return { overview: "Small app." };
    });
    const service = new ProjectKnowledgeService(repositories, ai);

    const result = await service.ingestFiles(ORG_ID, PROJECT_ID, [
      { path: "a.ts", text: "import { b } from './b';" },
      { path: "b.ts", text: "export const b = 1;" },
    ], { sourceType: "github" });

    expect(result.knowledgeAdded).toBe(1);
    expect(result.factsAdded).toBe(1);

    const knowledge = await repositories.knowledgeMaintenance.listKnowledge(PROJECT_ID);
    const knowledgeSources = await repositories.knowledgeMaintenance.listKnowledgeSources(knowledge[0].id);
    expect(knowledgeSources.map((row) => row.path)).toEqual(["b.ts"]);

    const facts = await repositories.knowledgeMaintenance.listFacts(PROJECT_ID);
    const factSources = await repositories.knowledgeMaintenance.listFactSources(facts[0].id);
    expect(factSources.map((row) => row.path)).toEqual(["a.ts"]);
  });

  it("never applies an automated update/archive against manually created knowledge", async () => {
    const repositories = repos();
    const service = new ProjectKnowledgeService(repositories, stubExecutor(() => ({ overview: "x" })));

    const manual = await repositories.knowledgeMaintenance.createKnowledge({
      orgId: ORG_ID,
      projectId: PROJECT_ID,
      topic: "client_history",
      content: "Manually recorded client detail.",
      sourceType: "manual",
    });
    const proposal = await repositories.knowledgeMaintenance.createProposal({
      orgId: ORG_ID,
      projectId: PROJECT_ID,
      changeType: "archive",
      kind: "knowledge",
      targetKnowledgeId: manual.id,
      proposedTopic: null,
      proposedContent: null,
      provenance: {
        repositoryId: null,
        repositoryOwner: null,
        repositoryName: null,
        branch: null,
        commitSha: null,
        blobSha: null,
        filePath: "src/a.ts",
        lineStart: null,
        lineEnd: null,
        sourceUrl: null,
        detectedAt: new Date().toISOString(),
      },
    });

    await service.applyProposal(proposal.id, "reviewer");

    const remaining = await repositories.knowledgeMaintenance.listKnowledge(PROJECT_ID);
    expect(remaining.some((row) => row.id === manual.id)).toBe(true);
    expect((await repositories.knowledgeMaintenance.getProposal(proposal.id))?.status).toBe("rejected");
  });

  it("approves a reconciliation proposal and links its source files", async () => {
    const repositories = repos();
    const ai = stubExecutor((task) => {
      if (task === "KNOWLEDGE_SYNC") {
        return {
          changes: [
            {
              op: "add",
              kind: "knowledge",
              topic: "architecture",
              content: "Added workflow from new.ts.",
              sourceFiles: ["src/new.ts"],
            },
          ],
        };
      }
      return {};
    });
    const service = new ProjectKnowledgeService(repositories, ai);

    await service.reconcileFiles(ORG_ID, PROJECT_ID, [
      { path: "src/new.ts", text: "export const added = true;" },
    ], { sourceType: "github", commitSha: "sha-new" });

    const proposals = await repositories.knowledgeMaintenance.listProposals(PROJECT_ID);
    expect(proposals).toHaveLength(1);
    await service.applyProposal(proposals[0].id, "reviewer");

    const knowledge = await repositories.knowledgeMaintenance.listKnowledge(PROJECT_ID);
    expect(knowledge).toHaveLength(1);
    const sources = await repositories.knowledgeMaintenance.listKnowledgeSources(knowledge[0].id);
    expect(sources.map((row) => row.path)).toEqual(["src/new.ts"]);
  });

  it("rejects a proposal without changing stored knowledge", async () => {
    const repositories = repos();
    const service = new ProjectKnowledgeService(repositories, stubExecutor(() => ({})));
    const proposal = await repositories.knowledgeMaintenance.createProposal({
      orgId: ORG_ID,
      projectId: PROJECT_ID,
      changeType: "add",
      kind: "knowledge",
      targetKnowledgeId: null,
      targetFactId: null,
      proposedTopic: "architecture",
      proposedContent: "Should not be applied on rejection.",
      provenance: {
        repositoryId: null,
        repositoryOwner: null,
        repositoryName: null,
        branch: null,
        commitSha: null,
        blobSha: null,
        filePath: "src/new.ts",
        lineStart: null,
        lineEnd: null,
        sourceUrl: null,
        detectedAt: new Date().toISOString(),
      },
    });

    await service.rejectProposal(proposal.id, "reviewer");

    expect(await repositories.knowledgeMaintenance.listKnowledge(PROJECT_ID)).toHaveLength(0);
    expect((await repositories.knowledgeMaintenance.getProposal(proposal.id))?.status).toBe("rejected");
  });

  it("records the actual source file on reconciliation proposals", async () => {
    const repositories = repos();
    const ai = stubExecutor((task) => {
      if (task === "KNOWLEDGE_SYNC") {
        return {
          overview: "Updated overview.",
          changes: [
            {
              op: "add",
              kind: "knowledge",
              topic: "architecture",
              content: "New workflow added.",
              sourceFiles: ["src/new.ts"],
            },
          ],
        };
      }
      return {};
    });
    const service = new ProjectKnowledgeService(repositories, ai);

    const result = await service.reconcileFiles(ORG_ID, PROJECT_ID, [
      { path: "src/new.ts", text: "export const added = true;" },
    ], { sourceType: "github", commitSha: "sha-new" });

    expect(result.proposalsCreated).toBe(1);
    const proposals = await repositories.knowledgeMaintenance.listProposals(PROJECT_ID);
    expect(proposals[0].provenance.filePath).toBe("src/new.ts");
  });
});
