import { describe, expect, it } from "vitest";
import type { Repositories } from "@/application/services";
import type { AiExecutor, AiTask } from "@/infrastructure/ai/router";
import { ProjectKnowledgeService } from "@/application/knowledge/project-knowledge-service";
import { MockProjectRepository } from "@/infrastructure/repositories/mock/project";
import { MockKnowledgeRepository } from "@/infrastructure/repositories/mock/knowledge";
import { MockKnowledgeMaintenanceRepository } from "@/infrastructure/repositories/mock/knowledge-maintenance";
import { SEED_ORG_ID, SEED_PROJECT_RELAY } from "@/mocks/seeds/seed-ids";

function repos(): Repositories {
  return {
    projects: new MockProjectRepository(),
    knowledge: new MockKnowledgeRepository(),
    knowledgeMaintenance: new MockKnowledgeMaintenanceRepository(),
  } as unknown as Repositories;
}

function executorReturning(data: unknown): AiExecutor {
  return {
    generateText: async (task: AiTask) => ({
      text: "",
      inputTokens: 0,
      outputTokens: 0,
      model: "mock",
      provider: "mock",
      task,
    }),
    generateStructured: (async <T,>(_task: AiTask) => ({
      data: data as T,
      inputTokens: 0,
      outputTokens: 0,
      model: "mock",
      provider: "mock",
      task: _task,
    })) as AiExecutor["generateStructured"],
  };
}

describe("ProjectKnowledgeService", () => {
  it("returns no overview before one is written", async () => {
    const service = new ProjectKnowledgeService(repos(), executorReturning({}));
    await expect(service.getProjectOverview(SEED_PROJECT_RELAY)).resolves.toBeNull();
  });

  it("updates and reads back the project overview", async () => {
    const service = new ProjectKnowledgeService(repos(), executorReturning({}));
    await service.updateProjectOverview(SEED_ORG_ID, SEED_PROJECT_RELAY, "Kept is an execution OS.", "mock", "v1", []);
    await expect(service.getProjectOverview(SEED_PROJECT_RELAY)).resolves.toBe("Kept is an execution OS.");
  });

  it("ranks relevant knowledge for a query", async () => {
    const repositories = repos();
    const service = new ProjectKnowledgeService(repositories, executorReturning({}));
    await repositories.knowledgeMaintenance.createKnowledge({
      orgId: SEED_ORG_ID,
      projectId: SEED_PROJECT_RELAY,
      topic: "payments",
      content: "Stripe handles recurring payments and invoices.",
      sourceType: "manual",
    });
    await repositories.knowledgeMaintenance.createKnowledge({
      orgId: SEED_ORG_ID,
      projectId: SEED_PROJECT_RELAY,
      topic: "architecture",
      content: "The app uses Next.js server components.",
      sourceType: "manual",
    });

    const results = await service.searchProjectKnowledge(SEED_PROJECT_RELAY, "payments stripe", 5);
    expect(results[0]?.topic).toBe("payments");
  });

  it("adds, updates and archives facts", async () => {
    const repositories = repos();
    const service = new ProjectKnowledgeService(repositories, executorReturning({}));

    await service.updateProjectFacts(SEED_ORG_ID, SEED_PROJECT_RELAY, [
      { op: "add", kind: "fact", factType: "stack", fact: "Framework: Next.js", provenance: provenance() },
    ]);
    let facts = await service.getProjectFacts(SEED_PROJECT_RELAY);
    let mine = facts.filter((fact) => fact.fact.startsWith("Framework:"));
    expect(mine).toHaveLength(1);

    const factId = mine[0].id;
    await service.updateProjectFacts(SEED_ORG_ID, SEED_PROJECT_RELAY, [
      { op: "update", kind: "fact", targetId: factId, fact: "Framework: Next.js 16", provenance: provenance() },
      { op: "add", kind: "fact", factType: "database", fact: "Database: PostgreSQL", provenance: provenance() },
    ]);
    facts = await service.getProjectFacts(SEED_PROJECT_RELAY);
    expect(facts.map((fact) => fact.fact)).toEqual(
      expect.arrayContaining(["Framework: Next.js 16", "Database: PostgreSQL"]),
    );

    await service.updateProjectFacts(SEED_ORG_ID, SEED_PROJECT_RELAY, [
      { op: "archive", kind: "fact", targetId: factId, provenance: provenance() },
    ]);
    facts = await service.getProjectFacts(SEED_PROJECT_RELAY);
    expect(facts.map((fact) => fact.fact)).not.toContain("Framework: Next.js 16");
    expect(facts.map((fact) => fact.fact)).toContain("Database: PostgreSQL");
  });

  it("adds, updates and archives knowledge records", async () => {
    const repositories = repos();
    const service = new ProjectKnowledgeService(repositories, executorReturning({}));

    await service.updateProjectKnowledge(SEED_ORG_ID, SEED_PROJECT_RELAY, [
      { op: "add", kind: "knowledge", topic: "deployment", content: "Deploys to Vercel.", provenance: provenance() },
    ]);
    let knowledge = await repositories.knowledgeMaintenance.listKnowledge(SEED_PROJECT_RELAY);
    expect(knowledge).toHaveLength(1);

    const knowledgeId = knowledge[0].id;
    await service.updateProjectKnowledge(SEED_ORG_ID, SEED_PROJECT_RELAY, [
      { op: "update", kind: "knowledge", targetId: knowledgeId, content: "Deploys to Vercel and Neon.", provenance: provenance() },
    ]);
    knowledge = await repositories.knowledgeMaintenance.listKnowledge(SEED_PROJECT_RELAY);
    expect(knowledge[0].content).toContain("Neon");

    await service.updateProjectKnowledge(SEED_ORG_ID, SEED_PROJECT_RELAY, [
      { op: "archive", kind: "knowledge", targetId: knowledgeId, provenance: provenance() },
    ]);
    expect(await repositories.knowledgeMaintenance.listKnowledge(SEED_PROJECT_RELAY)).toHaveLength(0);
  });

  it("ingests files, records source files and extracts deterministic knowledge", async () => {
    const repositories = repos();
    const service = new ProjectKnowledgeService(repositories, executorReturning({}));

    const result = await service.ingestFiles(SEED_ORG_ID, SEED_PROJECT_RELAY, [
      {
        path: "docs/architecture.md",
        text: "# Architecture\n\nThe service uses a layered architecture.\n",
      },
    ], { sourceType: "zip" });

    expect(result.sourceFiles).toBe(1);
    const sources = await repositories.knowledgeMaintenance.listSourceFiles(SEED_PROJECT_RELAY);
    expect(sources[0]).toMatchObject({ path: "docs/architecture.md", sourceType: "zip", status: "processed" });
  });

  it("applies reconciliation changes without replacing the whole knowledge base", async () => {
    const repositories = repos();
    const service = new ProjectKnowledgeService(repositories, executorReturning({}));

    await service.updateProjectKnowledge(SEED_ORG_ID, SEED_PROJECT_RELAY, [
      { op: "add", kind: "knowledge", topic: "auth", content: "Authentication uses Neon Auth.", provenance: provenance() },
      { op: "add", kind: "knowledge", topic: "payments", content: "Payments use Stripe.", provenance: provenance() },
    ]);

    const existing = await repositories.knowledgeMaintenance.listKnowledge(SEED_PROJECT_RELAY);
    const auth = existing.find((row) => row.topic === "auth")!;
    const payments = existing.find((row) => row.topic === "payments")!;

    const executor = executorReturning({
      overview: "Kept is an execution OS with Neon Auth and Stripe payments.",
      changes: [
        { op: "update", kind: "knowledge", targetId: auth.id, content: "Authentication uses Neon Auth with GitHub OAuth." },
        { op: "archive", kind: "knowledge", targetId: payments.id },
        { op: "add", kind: "knowledge", topic: "database", content: "PostgreSQL is the primary database." },
      ],
    });
    const reconciled = new ProjectKnowledgeService(repositories, executor);

    const outcome = await reconciled.reconcileFiles(SEED_ORG_ID, SEED_PROJECT_RELAY, [
      { path: "src/auth/auth.ts", text: "export const provider = 'neon';" },
    ], { sourceType: "github", commitSha: "abc123" });

    expect(outcome.proposalsCreated).toBeGreaterThan(0);

    // Nothing is applied until a person approves a proposal.
    let knowledge = await repositories.knowledgeMaintenance.listKnowledge(SEED_PROJECT_RELAY);
    expect(knowledge.map((row) => row.topic)).toEqual(["auth", "payments"]);

    const proposals = await service.listProposals(SEED_PROJECT_RELAY, "pending");
    const authProposal = proposals.find(
      (proposal) => proposal.changeType === "update" && proposal.targetKnowledgeId === auth.id,
    );
    expect(authProposal).toBeTruthy();
    await service.applyProposal(authProposal!.id, "reviewer");

    knowledge = await repositories.knowledgeMaintenance.listKnowledge(SEED_PROJECT_RELAY);
    expect(knowledge.find((row) => row.topic === "auth")?.content).toContain("GitHub OAuth");

    // The payments archive proposal stays pending until it is reviewed.
    const paymentsProposal = proposals.find((proposal) => proposal.targetKnowledgeId === payments.id);
    expect(paymentsProposal?.status).toBe("pending");
  });
});

function provenance() {
  return {
    repositoryId: null,
    repositoryOwner: null,
    repositoryName: null,
    branch: null,
    commitSha: null,
    blobSha: null,
    filePath: "test/file.ts",
    lineStart: null,
    lineEnd: null,
    sourceUrl: null,
    detectedAt: new Date().toISOString(),
  };
}
