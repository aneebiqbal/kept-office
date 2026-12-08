import type {
  OrganizationAiProvider,
  OrganizationAiProviderUpdate,
  OrganizationAiRouting,
} from "@/domain/organization/organization-ai";
import type { OrganizationAiFallback } from "@/infrastructure/db/schema";
import type { OrganizationAiRepository } from "@/infrastructure/repositories/contracts/organization-ai";
import { getProviderDescriptor, isSupportedProvider } from "@/infrastructure/ai/providers/registry";
import type { ProviderConfig, SupportedProviderId } from "@/infrastructure/ai/providers/types";
import { decryptCredential, encryptCredential, maskCredential } from "@/infrastructure/ai/credentials";

export interface ProviderConnectionSummary {
  id: string;
  orgId: string;
  provider: SupportedProviderId;
  label: string;
  credentialMask: string;
  providerConfig: Record<string, unknown>;
  isActive: boolean;
  lastTestStatus: string | null;
  lastTestMessage: string | null;
  lastTestedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ProviderTestResultDto {
  ok: boolean;
  status: "ok" | "error";
  message: string;
  model?: string;
  latencyMs?: number;
}

export interface ProviderConnectionInput {
  provider: string;
  label: string;
  config: Record<string, unknown>;
  isActive?: boolean;
}

export interface UpdateProviderConnectionInput {
  label?: string;
  isActive?: boolean;
  config?: Record<string, unknown>;
}

export interface UpdateRoutingInput {
  primaryProviderId: string;
  primaryModel: string;
  fallbacks?: OrganizationAiFallback[];
  enabled?: boolean;
}

export interface OrganizationAiRoutingDto {
  primaryProviderId: string;
  primaryModel: string;
  fallbacks: OrganizationAiFallback[];
  enabled: boolean;
}

function sanitiseMessage(message: string): string {
  return message
    .replace(/sk-[A-Za-z0-9_\-]+/g, "sk-***")
    .replace(/Bearer\s+[A-Za-z0-9_\-.]+/g, "Bearer ***")
    .replace(/key=[A-Za-z0-9_\-.]+/g, "key=***")
    .slice(0, 500);
}

function toSummary(provider: OrganizationAiProvider): ProviderConnectionSummary {
  return {
    id: provider.id,
    orgId: provider.orgId,
    provider: provider.provider as SupportedProviderId,
    label: provider.label,
    credentialMask: provider.credentialMask,
    providerConfig: provider.providerConfig,
    isActive: provider.isActive,
    lastTestStatus: provider.lastTestStatus,
    lastTestMessage: provider.lastTestMessage ? sanitiseMessage(provider.lastTestMessage) : null,
    lastTestedAt: provider.lastTestedAt ? provider.lastTestedAt.toISOString() : null,
    createdAt: provider.createdAt.toISOString(),
    updatedAt: provider.updatedAt.toISOString(),
  };
}

function splitConfig(
  descriptor: NonNullable<ReturnType<typeof getProviderDescriptor>>,
  raw: Record<string, unknown>,
): { secrets: Record<string, string>; providerConfig: Record<string, unknown> } {
  const secrets: Record<string, string> = {};
  const providerConfig: Record<string, unknown> = {};

  for (const field of descriptor.configFields) {
    const value = raw[field.key];
    if (field.type === "api_key") {
      if (typeof value !== "string" || !value.trim()) {
        if (field.required) throw new Error(`${field.label} is required`);
      } else {
        secrets[field.key] = value.trim();
      }
    } else if (value !== undefined && value !== null && value !== "") {
      providerConfig[field.key] = value;
    }
  }

  return { secrets, providerConfig };
}

function buildRegistryConfig(
  descriptor: NonNullable<ReturnType<typeof getProviderDescriptor>>,
  secrets: Record<string, string>,
  providerConfig: Record<string, unknown>,
  modelOverride?: string,
): ProviderConfig {
  return {
    apiKey: secrets.apiKey ?? "",
    baseUrl: typeof providerConfig.baseUrl === "string" ? providerConfig.baseUrl : undefined,
    model: modelOverride
      ?? (typeof providerConfig.model === "string" ? providerConfig.model : descriptor.defaultModel),
    region: typeof providerConfig.region === "string" ? providerConfig.region : undefined,
    projectId: typeof providerConfig.projectId === "string" ? providerConfig.projectId : undefined,
    timeoutMs: typeof providerConfig.timeoutMs === "number" ? providerConfig.timeoutMs : undefined,
  };
}

function decryptSecrets(provider: OrganizationAiProvider): Record<string, string> {
  const plaintext = decryptCredential(provider.credentialsEncrypted, {
    orgId: provider.orgId,
    provider: provider.provider,
  });
  try {
    return JSON.parse(plaintext) as Record<string, string>;
  } catch {
    return {};
  }
}

async function runTest(
  descriptor: NonNullable<ReturnType<typeof getProviderDescriptor>>,
  config: ProviderConfig,
): Promise<ProviderTestResultDto> {
  try {
    const result = await descriptor.testConnection(config);
    return {
      ok: result.ok,
      status: result.ok ? "ok" : "error",
      message: sanitiseMessage(result.message),
      model: result.model,
      latencyMs: result.latencyMs,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Connection failed";
    return { ok: false, status: "error", message: sanitiseMessage(message) };
  }
}

export async function listProviderConnections(
  repo: OrganizationAiRepository,
  orgId: string,
): Promise<ProviderConnectionSummary[]> {
  const rows = await repo.listProvidersByOrg(orgId);
  return rows.map(toSummary);
}

export async function getProviderConnection(
  repo: OrganizationAiRepository,
  orgId: string,
  id: string,
): Promise<ProviderConnectionSummary> {
  const provider = await repo.getProviderById(id);
  if (!provider || provider.orgId !== orgId) throw new Error("Provider not found");
  return toSummary(provider);
}

export async function createProviderConnection(
  repo: OrganizationAiRepository,
  orgId: string,
  actorId: string,
  input: ProviderConnectionInput,
): Promise<ProviderConnectionSummary> {
  const descriptor = getProviderDescriptor(input.provider);
  if (!descriptor) throw new Error(`Unsupported AI provider "${input.provider}"`);
  if (!input.label.trim()) throw new Error("Label is required");

  const { secrets, providerConfig } = splitConfig(descriptor, input.config);
  if (!secrets.apiKey) throw new Error("API key is required");

  const model = typeof providerConfig.model === "string" ? providerConfig.model : descriptor.defaultModel;
  if (!descriptor.supportsModel(model)) {
    throw new Error(`Model "${model}" is not supported for ${descriptor.name}`);
  }

  const credentialsEncrypted = encryptCredential(JSON.stringify(secrets), {
    orgId,
    provider: descriptor.id,
  });

  const created = await repo.createProvider({
    orgId,
    provider: descriptor.id,
    label: input.label.trim(),
    credentialsEncrypted,
    credentialMask: maskCredential(secrets.apiKey),
    providerConfig,
    isActive: input.isActive ?? true,
    createdBy: actorId,
  });

  return toSummary(created);
}

export async function updateProviderConnection(
  repo: OrganizationAiRepository,
  orgId: string,
  id: string,
  input: UpdateProviderConnectionInput,
): Promise<ProviderConnectionSummary> {
  const existing = await repo.getProviderById(id);
  if (!existing || existing.orgId !== orgId) throw new Error("Provider not found");

  const descriptor = getProviderDescriptor(existing.provider);
  if (!descriptor) throw new Error(`Unsupported AI provider "${existing.provider}"`);

  const patch: OrganizationAiProviderUpdate = {};
  let providerConfig = existing.providerConfig;

  if (input.label !== undefined) {
    if (!input.label.trim()) throw new Error("Label is required");
    patch.label = input.label.trim();
  }
  if (input.isActive !== undefined) patch.isActive = input.isActive;

  if (input.config) {
    const { secrets, providerConfig: nextConfig } = splitConfig(descriptor, input.config);
    providerConfig = { ...existing.providerConfig, ...nextConfig };

    const model = typeof providerConfig.model === "string" ? providerConfig.model : descriptor.defaultModel;
    if (!descriptor.supportsModel(model)) {
      throw new Error(`Model "${model}" is not supported for ${descriptor.name}`);
    }

    // Rotate credentials only when a new API key is supplied.
    if (secrets.apiKey) {
      const merged = { ...decryptSecrets(existing), ...secrets };
      patch.credentialsEncrypted = encryptCredential(JSON.stringify(merged), {
        orgId,
        provider: existing.provider,
      });
      patch.credentialMask = maskCredential(secrets.apiKey);
    }
  }

  patch.providerConfig = providerConfig;
  const updated = await repo.updateProvider(id, patch);
  return toSummary(updated);
}

export async function deleteProviderConnection(
  repo: OrganizationAiRepository,
  orgId: string,
  id: string,
): Promise<void> {
  const existing = await repo.getProviderById(id);
  if (!existing || existing.orgId !== orgId) throw new Error("Provider not found");
  await repo.deleteProvider(id);
}

export async function testProviderConnection(
  repo: OrganizationAiRepository,
  orgId: string,
  id: string,
  modelOverride?: string,
): Promise<ProviderTestResultDto> {
  const existing = await repo.getProviderById(id);
  if (!existing || existing.orgId !== orgId) throw new Error("Provider not found");

  const descriptor = getProviderDescriptor(existing.provider);
  if (!descriptor) throw new Error(`Unsupported AI provider "${existing.provider}"`);

  const model = modelOverride
    ?? (typeof existing.providerConfig.model === "string" ? existing.providerConfig.model : descriptor.defaultModel);
  if (!descriptor.supportsModel(model)) {
    return { ok: false, status: "error", message: `Model "${model}" is not supported for ${descriptor.name}` };
  }

  const result = await runTest(descriptor, buildRegistryConfig(descriptor, decryptSecrets(existing), existing.providerConfig, model));
  await repo.updateProvider(id, {
    lastTestStatus: result.status,
    lastTestMessage: result.message,
    lastTestedAt: new Date(),
  });
  return result;
}

export async function testUnsavedProviderConnection(
  orgId: string,
  input: ProviderConnectionInput,
): Promise<ProviderTestResultDto> {
  const descriptor = getProviderDescriptor(input.provider);
  if (!descriptor) throw new Error(`Unsupported AI provider "${input.provider}"`);

  const { secrets, providerConfig } = splitConfig(descriptor, input.config);
  if (!secrets.apiKey) throw new Error("API key is required");

  const model = typeof providerConfig.model === "string" ? providerConfig.model : descriptor.defaultModel;
  if (!descriptor.supportsModel(model)) {
    return { ok: false, status: "error", message: `Model "${model}" is not supported for ${descriptor.name}` };
  }

  return runTest(descriptor, buildRegistryConfig(descriptor, secrets, providerConfig, model));
}

export async function getOrganizationAiRouting(
  repo: OrganizationAiRepository,
  orgId: string,
): Promise<OrganizationAiRoutingDto | null> {
  const row: OrganizationAiRouting | null = await repo.getRouting(orgId);
  if (!row) return null;
  return {
    primaryProviderId: row.primaryProviderId,
    primaryModel: row.primaryModel,
    fallbacks: row.fallbacks,
    enabled: row.enabled,
  };
}

export async function updateOrganizationAiRouting(
  repo: OrganizationAiRepository,
  orgId: string,
  input: UpdateRoutingInput,
): Promise<OrganizationAiRoutingDto> {
  const primary = await repo.getProviderById(input.primaryProviderId);
  if (!primary || primary.orgId !== orgId) throw new Error("Primary provider not found");
  if (!primary.isActive) throw new Error("Primary provider is not active");
  const primaryDescriptor = getProviderDescriptor(primary.provider);
  if (!primaryDescriptor) throw new Error(`Unsupported AI provider "${primary.provider}"`);
  if (!primaryDescriptor.supportsModel(input.primaryModel)) {
    throw new Error(`Model "${input.primaryModel}" is not supported for ${primaryDescriptor.name}`);
  }

  const fallbacks = input.fallbacks ?? [];
  for (const fallback of fallbacks) {
    const provider = await repo.getProviderById(fallback.providerId);
    if (!provider || provider.orgId !== orgId) throw new Error("Fallback provider not found");
    if (!provider.isActive) throw new Error("Fallback provider is not active");
    const descriptor = getProviderDescriptor(provider.provider);
    if (!descriptor) throw new Error(`Unsupported AI provider "${provider.provider}"`);
    if (!descriptor.supportsModel(fallback.model)) {
      throw new Error(`Model "${fallback.model}" is not supported for ${descriptor.name}`);
    }
  }

  const row = await repo.upsertRouting({
    orgId,
    primaryProviderId: input.primaryProviderId,
    primaryModel: input.primaryModel,
    fallbacks,
    enabled: input.enabled ?? true,
  });

  return {
    primaryProviderId: row.primaryProviderId,
    primaryModel: row.primaryModel,
    fallbacks: row.fallbacks,
    enabled: row.enabled,
  };
}

export { isSupportedProvider };
