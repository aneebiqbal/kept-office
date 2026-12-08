import type {
  NewOrganizationAiProvider,
  OrganizationAiProvider,
  OrganizationAiProviderUpdate,
  OrganizationAiRouting,
  OrganizationAiRoutingInput,
} from "@/domain/organization/organization-ai";
import type { OrganizationAiRepository } from "@/infrastructure/repositories/contracts/organization-ai";
import { generateId } from "@/lib/utils";

export class MockOrganizationAiRepository implements OrganizationAiRepository {
  private providers: Map<string, OrganizationAiProvider> = new Map();
  private routing: Map<string, OrganizationAiRouting> = new Map();

  async createProvider(data: NewOrganizationAiProvider): Promise<OrganizationAiProvider> {
    const now = new Date();
    const provider: OrganizationAiProvider = {
      id: generateId(),
      orgId: data.orgId,
      provider: data.provider,
      label: data.label,
      credentialsEncrypted: data.credentialsEncrypted,
      credentialMask: data.credentialMask,
      providerConfig: data.providerConfig ?? {},
      isActive: data.isActive ?? true,
      lastTestStatus: null,
      lastTestMessage: null,
      lastTestedAt: null,
      createdBy: data.createdBy ?? null,
      createdAt: now,
      updatedAt: now,
    };
    this.providers.set(provider.id, provider);
    return { ...provider };
  }

  async listProvidersByOrg(orgId: string): Promise<OrganizationAiProvider[]> {
    return Array.from(this.providers.values())
      .filter((provider) => provider.orgId === orgId)
      .map((provider) => ({ ...provider }));
  }

  async getProviderById(id: string): Promise<OrganizationAiProvider | null> {
    const provider = this.providers.get(id);
    return provider ? { ...provider } : null;
  }

  async updateProvider(
    id: string,
    data: OrganizationAiProviderUpdate,
  ): Promise<OrganizationAiProvider> {
    const provider = this.providers.get(id);
    if (!provider) throw new Error(`AI provider ${id} not found`);
    const updated: OrganizationAiProvider = {
      ...provider,
      label: data.label ?? provider.label,
      providerConfig: data.providerConfig ?? provider.providerConfig,
      isActive: data.isActive ?? provider.isActive,
      credentialsEncrypted: data.credentialsEncrypted ?? provider.credentialsEncrypted,
      credentialMask: data.credentialMask ?? provider.credentialMask,
      lastTestStatus: data.lastTestStatus !== undefined ? data.lastTestStatus : provider.lastTestStatus,
      lastTestMessage: data.lastTestMessage !== undefined ? data.lastTestMessage : provider.lastTestMessage,
      lastTestedAt: data.lastTestedAt !== undefined ? data.lastTestedAt : provider.lastTestedAt,
      updatedAt: new Date(),
    };
    this.providers.set(id, updated);
    return { ...updated };
  }

  async deleteProvider(id: string): Promise<void> {
    const inUse = Array.from(this.routing.values()).some(
      (row) => row.primaryProviderId === id || row.fallbacks.some((fallback) => fallback.providerId === id),
    );
    if (inUse) throw new Error("AI provider is in use by organisation routing");
    this.providers.delete(id);
  }

  async getRouting(orgId: string): Promise<OrganizationAiRouting | null> {
    const row = this.routing.get(orgId);
    return row ? { ...row, fallbacks: row.fallbacks.map((fallback) => ({ ...fallback })) } : null;
  }

  async upsertRouting(data: OrganizationAiRoutingInput): Promise<OrganizationAiRouting> {
    const now = new Date();
    const existing = this.routing.get(data.orgId);
    const row: OrganizationAiRouting = {
      id: existing?.id ?? generateId(),
      orgId: data.orgId,
      primaryProviderId: data.primaryProviderId,
      primaryModel: data.primaryModel,
      fallbacks: data.fallbacks ?? [],
      enabled: data.enabled ?? true,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    this.routing.set(data.orgId, row);
    return { ...row, fallbacks: row.fallbacks.map((fallback) => ({ ...fallback })) };
  }
}
