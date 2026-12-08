import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  authUser: null as unknown,
  repo: null as unknown,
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
  ) => fn({ repositories: { organizationAi: state.repo } }),
}));

import { MockOrganizationAiRepository } from "@/infrastructure/repositories/mock/organization-ai";
import { GET as listProviders, POST as createProvider } from "@/app/api/organizations/[orgId]/ai-providers/route";
import { DELETE as deleteProvider, GET as getProvider, PATCH as updateProvider } from "@/app/api/organizations/[orgId]/ai-providers/[providerId]/route";
import { POST as testSavedProvider } from "@/app/api/organizations/[orgId]/ai-providers/[providerId]/test/route";
import { POST as testUnsavedProvider } from "@/app/api/organizations/[orgId]/ai-providers/test/route";
import { GET as getRouting, PUT as putRouting } from "@/app/api/organizations/[orgId]/ai-routing/route";

function authUser(role: string, orgId = "org1") {
  return {
    authUserId: `p-${role}`,
    person: { id: `p-${role}`, orgId, name: role, email: `${role}@x.test`, role, active: true },
    organization: { id: orgId, name: "Org", timezone: "UTC" },
  };
}

function jsonRequest(body?: unknown) {
  return new Request("http://localhost/api", {
    method: body === undefined ? "GET" : "POST",
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

function params(orgId = "org1", providerId?: string) {
  return { params: Promise.resolve(providerId ? { orgId, providerId } : { orgId }) } as never;
}

async function json(response: Response): Promise<Record<string, unknown>> {
  return await response.json() as Record<string, unknown>;
}

describe("organisation AI provider APIs", () => {
  beforeEach(() => {
    process.env.AI_CREDENTIAL_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString("base64");
    state.authUser = authUser("owner");
    state.repo = new MockOrganizationAiRepository();
    vi.stubGlobal("fetch", vi.fn(async () => new Response(
      JSON.stringify({ choices: [{ message: { content: "ok" } }], usage: { prompt_tokens: 1, completion_tokens: 1 } }),
      { status: 200, headers: { "content-type": "application/json" } },
    )));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    delete process.env.AI_CREDENTIAL_ENCRYPTION_KEY;
  });

  it("rejects unauthenticated requests", async () => {
    state.authUser = null;
    expect((await listProviders(jsonRequest(), params())).status).toBe(401);
  });

  it("rejects roles without ai:manage", async () => {
    state.authUser = authUser("team_lead");
    expect((await listProviders(jsonRequest(), params())).status).toBe(403);
    state.authUser = authUser("developer");
    expect((await createProvider(jsonRequest({}), params())).status).toBe(403);
  });

  it("rejects a URL organisation that does not match the session", async () => {
    state.authUser = authUser("owner", "org1");
    const res = await listProviders(jsonRequest(), params("org2"));
    expect(res.status).toBe(404);
  });

  it("creates a provider, returns a masked credential and never plaintext", async () => {
    const res = await createProvider(jsonRequest({
      provider: "openai",
      label: "Primary",
      config: { apiKey: "sk-secret-value", model: "gpt-4o-mini" },
    }), params());
    expect(res.status).toBe(201);
    const body = await json(res);
    const provider = body.provider as Record<string, unknown>;
    expect(provider.credentialMask).toBeTruthy();
    expect(JSON.stringify(provider)).not.toContain("sk-secret-value");
    expect(provider.providerConfig).toEqual({ model: "gpt-4o-mini" });
  });

  it("rejects unsupported providers, unsupported models and missing credentials", async () => {
    const unsupported = await createProvider(jsonRequest({
      provider: "anthropic", label: "X", config: { apiKey: "sk-x" },
    }), params());
    expect(unsupported.status).toBe(400);

    const badModel = await createProvider(jsonRequest({
      provider: "openai", label: "X", config: { apiKey: "sk-x", model: "not-a-model" },
    }), params());
    expect(badModel.status).toBe(400);

    const missingKey = await createProvider(jsonRequest({
      provider: "openai", label: "X", config: {},
    }), params());
    expect(missingKey.status).toBe(400);
  });

  it("tests unsaved credentials without persisting them", async () => {
    const res = await testUnsavedProvider(jsonRequest({
      provider: "openai",
      config: { apiKey: "sk-unsaved", model: "gpt-4o-mini" },
    }), params());
    expect(res.status).toBe(200);
    const body = await json(res);
    expect(body.ok).toBe(true);

    const list = await json(await listProviders(jsonRequest(), params()));
    expect((list.providers as unknown[]).length).toBe(0);
  });

  it("tests a saved connection and records the result", async () => {
    const created = await json(await createProvider(jsonRequest({
      provider: "openai", label: "Primary", config: { apiKey: "sk-saved", model: "gpt-4o-mini" },
    }), params()));
    const id = (created.provider as Record<string, unknown>).id as string;

    const res = await testSavedProvider(jsonRequest({}), params("org1", id));
    expect(res.status).toBe(200);
    expect((await json(res)).ok).toBe(true);

    const fetched = await json(await getProvider(jsonRequest(), params("org1", id)));
    const provider = fetched.provider as Record<string, unknown>;
    expect(provider.lastTestStatus).toBe("ok");
  });

  it("rotates credentials on PATCH without exposing the old key", async () => {
    const created = await json(await createProvider(jsonRequest({
      provider: "openai", label: "Primary", config: { apiKey: "sk-old", model: "gpt-4o-mini" },
    }), params()));
    const id = (created.provider as Record<string, unknown>).id as string;

    const res = await updateProvider(jsonRequest({
      config: { apiKey: "sk-new-secret" },
    }), params("org1", id));
    expect(res.status).toBe(200);
    const provider = (await json(res)).provider as Record<string, unknown>;
    expect(provider.credentialMask).not.toBe("sk-••••");
    expect(JSON.stringify(provider)).not.toContain("sk-new-secret");
    expect(JSON.stringify(provider)).not.toContain("sk-old");
  });

  it("blocks deletion of a provider used by routing and allows unused deletion", async () => {
    const created = await json(await createProvider(jsonRequest({
      provider: "openai", label: "Primary", config: { apiKey: "sk-x", model: "gpt-4o-mini" },
    }), params()));
    const id = (created.provider as Record<string, unknown>).id as string;

    const routingRes = await putRouting(jsonRequest({
      primaryProviderId: id,
      primaryModel: "gpt-4o-mini",
      fallbacks: [],
      enabled: true,
    }), params());
    expect(routingRes.status).toBe(200);

    const blocked = await deleteProvider(jsonRequest(), params("org1", id));
    expect(blocked.status).toBe(409);

    const spare = await json(await createProvider(jsonRequest({
      provider: "google", label: "Spare", config: { apiKey: "gai-x", model: "gemini-2.0-flash" },
    }), params()));
    const spareId = (spare.provider as Record<string, unknown>).id as string;
    const removed = await deleteProvider(jsonRequest(), params("org1", spareId));
    expect(removed.status).toBe(200);
  });

  it("validates routing models and organisation membership", async () => {
    const created = await json(await createProvider(jsonRequest({
      provider: "openai", label: "Primary", config: { apiKey: "sk-x", model: "gpt-4o-mini" },
    }), params()));
    const id = (created.provider as Record<string, unknown>).id as string;

    const badModel = await putRouting(jsonRequest({
      primaryProviderId: id, primaryModel: "bad-model", fallbacks: [], enabled: true,
    }), params());
    expect(badModel.status).toBe(400);

    const missing = await putRouting(jsonRequest({
      primaryProviderId: "does-not-exist", primaryModel: "gpt-4o-mini", fallbacks: [], enabled: true,
    }), params());
    expect(missing.status).toBe(404);

    const routing = await json(await getRouting(jsonRequest(), params()));
    expect(routing.routing).toBeNull();
  });
});
