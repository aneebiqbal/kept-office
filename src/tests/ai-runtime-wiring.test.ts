import { afterEach, describe, expect, it, vi } from "vitest";
import { createAiRuntime } from "@/config/container";
import { getEnv, resetEnvCache } from "@/lib/env";
import { MockOrganizationAiRepository } from "@/infrastructure/repositories/mock/organization-ai";
import { extractStructuredData } from "@/lib/safe-import/extract-data";
import type { AiExecutor } from "@/infrastructure/ai/router";

const originalVitest = process.env.VITEST;

afterEach(() => {
  if (originalVitest === undefined) delete process.env.VITEST;
  else process.env.VITEST = originalVitest;
  resetEnvCache();
  delete process.env.AI_MOCK_MODE;
  delete process.env.AI_CREDENTIAL_ENCRYPTION_KEY;
});

describe("createAiRuntime", () => {
  it("returns MockAiService in explicit mock mode", () => {
    process.env.AI_MOCK_MODE = "true";
    resetEnvCache();
    const { service } = createAiRuntime(
      getEnv(),
      { organizationAi: new MockOrganizationAiRepository() } as never,
      "org-1",
    );
    expect(service.constructor.name).toBe("MockAiService");
  });

  it("uses the organisation runtime when mock mode is off", () => {
    process.env.AI_MOCK_MODE = "false";
    resetEnvCache();
    const { service, executor } = createAiRuntime(
      getEnv(),
      { organizationAi: new MockOrganizationAiRepository() } as never,
      "org-1",
    );
    expect(service.constructor.name).toBe("RouterAiService");
    expect(executor.constructor.name).toBe("OrganizationAiRuntime");
  });

  it("does not fall back to mock when an organisation has no routing", () => {
    process.env.AI_MOCK_MODE = "false";
    resetEnvCache();
    const { service } = createAiRuntime(
      getEnv(),
      { organizationAi: new MockOrganizationAiRepository() } as never,
      "org-1",
    );
    expect(service.constructor.name).toBe("RouterAiService");
  });
});

describe("import extraction through the runtime", () => {
  it("uses the provided executor instead of a direct provider call", async () => {
    delete process.env.VITEST;
    const executor = {
      generateText: vi.fn(),
      generateStructured: vi.fn(async () => ({
        data: {
          facts: [{ fact: "Next.js app", type: "stack", confidence: 90 }],
          knowledgeEntries: [{ topic: "architecture", content: "Next.js frontend" }],
        },
        inputTokens: 10,
        outputTokens: 5,
        model: "gpt-4o-mini",
        provider: "openai",
      })),
    };

    const result = await extractStructuredData(
      { text: "A sufficiently long document body for extraction to run.".repeat(2), files: [] },
      "org-1",
      executor as unknown as AiExecutor,
    );

    expect(executor.generateStructured).toHaveBeenCalledTimes(1);
    expect(result.facts?.some((fact) => fact.fact.includes("Next.js"))).toBe(true);
    expect(result.knowledgeEntries?.some((entry) => entry.topic === "architecture")).toBe(true);
  });
});
