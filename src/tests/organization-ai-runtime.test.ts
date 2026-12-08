import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MockOrganizationAiRepository } from "@/infrastructure/repositories/mock/organization-ai";
import { MockEventRepository } from "@/infrastructure/repositories/mock/event";
import { AiConfigurationError, OrganizationAiRuntime } from "@/infrastructure/ai/org-runtime";
import { encryptCredential, maskCredential } from "@/infrastructure/ai/credentials";
import { AiProviderError } from "@/infrastructure/ai/providers/errors";

const ORG = "org-1";
const OTHER_ORG = "org-2";

async function seedProvider(
  repo: MockOrganizationAiRepository,
  orgId: string,
  providerId: string,
  overrides: Record<string, unknown> = {},
) {
  return repo.createProvider({
    orgId,
    provider: "openai",
    label: providerId,
    credentialsEncrypted: encryptCredential(JSON.stringify({ apiKey: `sk-${providerId}` }), {
      orgId,
      provider: "openai",
    }),
    credentialMask: maskCredential(`sk-${providerId}`),
    providerConfig: { baseUrl: `https://${providerId}.test/v1`, model: "gpt-4o-mini" },
    isActive: true,
    createdBy: "person-1",
    ...overrides,
  });
}

function openAiResponse(text: string, status = 200) {
  return new Response(
    JSON.stringify({
      choices: [{ message: { content: text } }],
      usage: { prompt_tokens: 10, completion_tokens: 5 },
    }),
    { status, headers: { "content-type": "application/json" } },
  );
}

describe("OrganizationAiRuntime", () => {
  let repo: MockOrganizationAiRepository;
  let events: MockEventRepository;

  beforeEach(() => {
    process.env.AI_CREDENTIAL_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString("base64");
    repo = new MockOrganizationAiRepository();
    events = new MockEventRepository();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    delete process.env.AI_CREDENTIAL_ENCRYPTION_KEY;
  });

  it("uses the organisation primary provider when routing is enabled", async () => {
    const provider = await seedProvider(repo, ORG, "primary");
    await repo.upsertRouting({
      orgId: ORG,
      primaryProviderId: provider.id,
      primaryModel: "gpt-4o-mini",
      fallbacks: [],
      enabled: true,
    });
    const runtime = new OrganizationAiRuntime({
      orgId: ORG,
      repository: repo,
      events,
    });

    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      expect(String(input)).toContain("https://primary.test/v1");
      return openAiResponse("org reply");
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await runtime.generateText("TASK_SUGGEST", "prompt");
    expect(result.text).toBe("org reply");
    expect(result.provider).toBe("openai");
  });

  it("falls back only on transient failures and records the fallback", async () => {
    const primary = await seedProvider(repo, ORG, "primary");
    const fallback = await seedProvider(repo, ORG, "fallback");
    await repo.upsertRouting({
      orgId: ORG,
      primaryProviderId: primary.id,
      primaryModel: "gpt-4o-mini",
      fallbacks: [{ providerId: fallback.id, model: "gpt-4o" }],
      enabled: true,
    });
    const runtime = new OrganizationAiRuntime({
      orgId: ORG,
      repository: repo,
      events,
    });

    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => {
      if (String(input).includes("primary.test")) return new Response("boom", { status: 503 });
      return openAiResponse("fallback reply");
    }));

    const result = await runtime.generateText("TASK_SUGGEST", "prompt");
    expect(result.text).toBe("fallback reply");

    const runs = await events.listAiRunsByOrg(ORG);
    const fallbackRun = runs.find((run) => run.fallbackFrom === "openai");
    expect(fallbackRun?.status).toBe("ok");
    expect(fallbackRun?.model).toBe("openai:gpt-4o");
  });

  it("does not fall back on invalid credentials", async () => {
    const primary = await seedProvider(repo, ORG, "primary");
    const fallback = await seedProvider(repo, ORG, "fallback");
    await repo.upsertRouting({
      orgId: ORG,
      primaryProviderId: primary.id,
      primaryModel: "gpt-4o-mini",
      fallbacks: [{ providerId: fallback.id, model: "gpt-4o" }],
      enabled: true,
    });
    const runtime = new OrganizationAiRuntime({
      orgId: ORG,
      repository: repo,
      events,
    });

    vi.stubGlobal("fetch", vi.fn(async () => new Response("unauthorized", { status: 401 })));

    await expect(runtime.generateText("TASK_SUGGEST", "prompt")).rejects.toBeInstanceOf(AiProviderError);
    await expect(runtime.generateText("TASK_SUGGEST", "prompt")).rejects.toMatchObject({
      kind: "invalid_credentials",
    });
  });

  it("throws when the fallback chain is exhausted", async () => {
    const primary = await seedProvider(repo, ORG, "primary");
    const fallback = await seedProvider(repo, ORG, "fallback");
    await repo.upsertRouting({
      orgId: ORG,
      primaryProviderId: primary.id,
      primaryModel: "gpt-4o-mini",
      fallbacks: [{ providerId: fallback.id, model: "gpt-4o" }],
      enabled: true,
    });
    const runtime = new OrganizationAiRuntime({
      orgId: ORG,
      repository: repo,
      events,
    });

    vi.stubGlobal("fetch", vi.fn(async () => new Response("down", { status: 500 })));

    await expect(runtime.generateText("TASK_SUGGEST", "prompt")).rejects.toBeInstanceOf(AiProviderError);
  });

  it("raises a configuration error when the organisation has no routing", async () => {
    const runtime = new OrganizationAiRuntime({
      orgId: ORG,
      repository: repo,
      events,
    });

    await expect(runtime.generateText("TASK_SUGGEST", "prompt")).rejects.toBeInstanceOf(AiConfigurationError);
  });

  it("refuses another organisation's provider connection", async () => {
    const foreign = await seedProvider(repo, OTHER_ORG, "foreign");
    // A routing row in ORG pointing at another organisation's connection.
    await repo.upsertRouting({
      orgId: ORG,
      primaryProviderId: foreign.id,
      primaryModel: "gpt-4o-mini",
      fallbacks: [],
      enabled: true,
    });
    const runtime = new OrganizationAiRuntime({
      orgId: ORG,
      repository: repo,
      events,
    });

    await expect(runtime.generateText("TASK_SUGGEST", "prompt")).rejects.toBeInstanceOf(AiConfigurationError);
  });

  it("raises a configuration error for an invalid fallback connection", async () => {
    const primary = await seedProvider(repo, ORG, "primary");
    const foreign = await seedProvider(repo, OTHER_ORG, "foreign-fallback");
    await repo.upsertRouting({
      orgId: ORG,
      primaryProviderId: primary.id,
      primaryModel: "gpt-4o-mini",
      fallbacks: [{ providerId: foreign.id, model: "gpt-4o" }],
      enabled: true,
    });
    const runtime = new OrganizationAiRuntime({
      orgId: ORG,
      repository: repo,
      events,
    });

    await expect(runtime.generateText("TASK_SUGGEST", "prompt")).rejects.toBeInstanceOf(AiConfigurationError);
  });

  it("records provider, model, tokens and latency", async () => {
    const provider = await seedProvider(repo, ORG, "primary");
    await repo.upsertRouting({
      orgId: ORG,
      primaryProviderId: provider.id,
      primaryModel: "gpt-4o-mini",
      fallbacks: [],
      enabled: true,
    });
    const runtime = new OrganizationAiRuntime({
      orgId: ORG,
      repository: repo,
      events,
    });
    vi.stubGlobal("fetch", vi.fn(async () => openAiResponse("ok")));

    await runtime.generateStructured<{ reply: string }>("TASK_SUGGEST", "prompt");

    const runs = await events.listAiRunsByOrg(ORG);
    expect(runs).toHaveLength(1);
    expect(runs[0]).toMatchObject({
      provider: "openai",
      model: "openai:gpt-4o-mini",
      status: "ok",
      fallbackFrom: null,
    });
    expect(runs[0].tokensIn).toBe(10);
    expect(runs[0].tokensOut).toBe(5);
  });

  it("aggregates usage per organisation", async () => {
    await events.createAiRun({
      orgId: ORG,
      runType: "ai-provider-call",
      output: "x",
      tokensIn: 10,
      tokensOut: 5,
      provider: "openai",
      status: "ok",
    });
    await events.createAiRun({
      orgId: ORG,
      runType: "ai-provider-call",
      output: "y",
      tokensIn: 3,
      tokensOut: 2,
      provider: "google",
      status: "error",
      errorType: "rate_limit",
    });
    await events.createAiRun({
      orgId: OTHER_ORG,
      runType: "ai-provider-call",
      output: "z",
      tokensIn: 99,
      tokensOut: 99,
      provider: "openai",
      status: "ok",
    });

    const usage = await events.getAiUsageByOrg(ORG);
    expect(usage.totalCalls).toBe(2);
    expect(usage.totalTokensIn).toBe(13);
    expect(usage.totalTokensOut).toBe(7);
    expect(usage.byProvider).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ provider: "openai", calls: 1 }),
        expect.objectContaining({ provider: "google", calls: 1 }),
      ]),
    );
  });
});
