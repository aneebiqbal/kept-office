import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { MockOrganizationAiRepository } from "@/infrastructure/repositories/mock/organization-ai";
import { encryptCredential, maskCredential } from "@/infrastructure/ai/credentials";

const ORG = "org-1";
const OTHER_ORG = "org-2";
const PLAINTEXT_KEY = "sk-super-secret-do-not-leak";

function providerInput(orgId: string, label = "Primary") {
  return {
    orgId,
    provider: "openai",
    label,
    credentialsEncrypted: encryptCredential(PLAINTEXT_KEY, { orgId, provider: "openai" }),
    credentialMask: maskCredential(PLAINTEXT_KEY),
    providerConfig: { baseUrl: "https://api.openai.com/v1" },
    isActive: true,
    createdBy: "person-1",
  };
}

describe("MockOrganizationAiRepository", () => {
  let repo: MockOrganizationAiRepository;

  beforeEach(() => {
    process.env.AI_CREDENTIAL_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString("base64");
    repo = new MockOrganizationAiRepository();
  });

  afterEach(() => {
    delete process.env.AI_CREDENTIAL_ENCRYPTION_KEY;
  });

  it("creates and lists provider connections for an organisation", async () => {
    await repo.createProvider(providerInput(ORG, "A"));
    await repo.createProvider(providerInput(ORG, "B"));
    await repo.createProvider(providerInput(OTHER_ORG, "Other"));

    const list = await repo.listProvidersByOrg(ORG);
    expect(list.map((entry) => entry.label).sort()).toEqual(["A", "B"]);
    expect(list.every((entry) => entry.orgId === ORG)).toBe(true);
  });

  it("gets a provider by id and updates configuration and credentials", async () => {
    const created = await repo.createProvider(providerInput(ORG));
    const fetched = await repo.getProviderById(created.id);
    expect(fetched?.label).toBe("Primary");

    const rotated = await repo.updateProvider(created.id, {
      label: "Renamed",
      providerConfig: { baseUrl: "https://compatible.example/v1" },
      credentialsEncrypted: encryptCredential("sk-rotated", { orgId: ORG, provider: "openai" }),
      credentialMask: maskCredential("sk-rotated"),
      isActive: false,
      lastTestStatus: "ok",
      lastTestMessage: "Connected",
      lastTestedAt: new Date("2026-01-01T00:00:00Z"),
    });

    expect(rotated.label).toBe("Renamed");
    expect(rotated.providerConfig).toEqual({ baseUrl: "https://compatible.example/v1" });
    expect(rotated.credentialMask).toBe(maskCredential("sk-rotated"));
    expect(rotated.isActive).toBe(false);
    expect(rotated.lastTestStatus).toBe("ok");
  });

  it("removes an unused provider", async () => {
    const created = await repo.createProvider(providerInput(ORG));
    await repo.deleteProvider(created.id);
    expect(await repo.getProviderById(created.id)).toBeNull();
  });

  it("refuses to remove a provider referenced by routing", async () => {
    const primary = await repo.createProvider(providerInput(ORG, "Primary"));
    const fallback = await repo.createProvider(providerInput(ORG, "Fallback"));
    await repo.upsertRouting({
      orgId: ORG,
      primaryProviderId: primary.id,
      primaryModel: "gpt-4o-mini",
      fallbacks: [{ providerId: fallback.id, model: "gpt-4o" }],
    });

    await expect(repo.deleteProvider(primary.id)).rejects.toThrow(/in use/i);
    await expect(repo.deleteProvider(fallback.id)).rejects.toThrow(/in use/i);
  });

  it("reads and upserts routing without duplicating credentials", async () => {
    const primary = await repo.createProvider(providerInput(ORG, "Primary"));
    const fallback = await repo.createProvider(providerInput(ORG, "Fallback"));

    await repo.upsertRouting({
      orgId: ORG,
      primaryProviderId: primary.id,
      primaryModel: "gpt-4o-mini",
      fallbacks: [{ providerId: fallback.id, model: "gpt-4o" }],
      enabled: true,
    });

    const routing = await repo.getRouting(ORG);
    expect(routing).not.toBeNull();
    expect(routing?.primaryProviderId).toBe(primary.id);
    expect(routing?.primaryModel).toBe("gpt-4o-mini");
    expect(routing?.fallbacks).toEqual([{ providerId: fallback.id, model: "gpt-4o" }]);
    expect(JSON.stringify(routing)).not.toContain(PLAINTEXT_KEY);

    await repo.upsertRouting({
      orgId: ORG,
      primaryProviderId: fallback.id,
      primaryModel: "gpt-4o",
      fallbacks: [],
      enabled: false,
    });
    const updated = await repo.getRouting(ORG);
    expect(updated?.primaryProviderId).toBe(fallback.id);
    expect(updated?.fallbacks).toEqual([]);
    expect(updated?.enabled).toBe(false);
  });

  it("never exposes plaintext credentials in repository results", async () => {
    const created = await repo.createProvider(providerInput(ORG));
    const serialized = JSON.stringify(created);
    expect(serialized).not.toContain(PLAINTEXT_KEY);
    expect(created.credentialsEncrypted.ciphertext).not.toContain(PLAINTEXT_KEY);
  });
});
