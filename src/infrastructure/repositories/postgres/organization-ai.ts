import { eq } from "drizzle-orm";
import type {
  NewOrganizationAiProvider,
  OrganizationAiProvider,
  OrganizationAiProviderUpdate,
  OrganizationAiRouting,
  OrganizationAiRoutingInput,
} from "@/domain/organization/organization-ai";
import type { OrganizationAiRepository } from "@/infrastructure/repositories/contracts/organization-ai";
import { getDb } from "@/infrastructure/db";
import type { DbRunner } from "@/infrastructure/db/transaction";
import { organizationAiProviders, organizationAiRouting } from "@/infrastructure/db/schema";

function rowToProvider(row: typeof organizationAiProviders.$inferSelect): OrganizationAiProvider {
  return {
    id: row.id,
    orgId: row.orgId,
    provider: row.provider,
    label: row.label,
    credentialsEncrypted: row.credentialsEncrypted,
    credentialMask: row.credentialMask,
    providerConfig: row.providerConfig,
    isActive: row.isActive,
    lastTestStatus: row.lastTestStatus,
    lastTestMessage: row.lastTestMessage,
    lastTestedAt: row.lastTestedAt,
    createdBy: row.createdBy,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function rowToRouting(row: typeof organizationAiRouting.$inferSelect): OrganizationAiRouting {
  return {
    id: row.id,
    orgId: row.orgId,
    primaryProviderId: row.primaryProviderId,
    primaryModel: row.primaryModel,
    fallbacks: row.fallbacks,
    enabled: row.enabled,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export class PostgresOrganizationAiRepository implements OrganizationAiRepository {
  private db = getDb();

  async createProvider(data: NewOrganizationAiProvider, db?: DbRunner): Promise<OrganizationAiProvider> {
    const runner = db ?? this.db;
    const rows = await runner.insert(organizationAiProviders).values({
      orgId: data.orgId,
      provider: data.provider,
      label: data.label,
      credentialsEncrypted: data.credentialsEncrypted,
      credentialMask: data.credentialMask,
      providerConfig: data.providerConfig ?? {},
      isActive: data.isActive ?? true,
      createdBy: data.createdBy ?? null,
    }).returning();
    return rowToProvider(rows[0]);
  }

  async listProvidersByOrg(orgId: string, db?: DbRunner): Promise<OrganizationAiProvider[]> {
    const runner = db ?? this.db;
    const rows = await runner.select().from(organizationAiProviders)
      .where(eq(organizationAiProviders.orgId, orgId));
    return rows.map(rowToProvider);
  }

  async getProviderById(id: string, db?: DbRunner): Promise<OrganizationAiProvider | null> {
    const runner = db ?? this.db;
    const rows = await runner.select().from(organizationAiProviders)
      .where(eq(organizationAiProviders.id, id))
      .limit(1);
    return rows[0] ? rowToProvider(rows[0]) : null;
  }

  async updateProvider(
    id: string,
    data: OrganizationAiProviderUpdate,
    db?: DbRunner,
  ): Promise<OrganizationAiProvider> {
    const runner = db ?? this.db;
    const patch: Record<string, unknown> = { updatedAt: new Date() };
    if (data.label !== undefined) patch.label = data.label;
    if (data.providerConfig !== undefined) patch.providerConfig = data.providerConfig;
    if (data.isActive !== undefined) patch.isActive = data.isActive;
    if (data.credentialsEncrypted !== undefined) patch.credentialsEncrypted = data.credentialsEncrypted;
    if (data.credentialMask !== undefined) patch.credentialMask = data.credentialMask;
    if (data.lastTestStatus !== undefined) patch.lastTestStatus = data.lastTestStatus;
    if (data.lastTestMessage !== undefined) patch.lastTestMessage = data.lastTestMessage;
    if (data.lastTestedAt !== undefined) patch.lastTestedAt = data.lastTestedAt;

    const rows = await runner.update(organizationAiProviders)
      .set(patch)
      .where(eq(organizationAiProviders.id, id))
      .returning();
    if (!rows[0]) throw new Error(`AI provider ${id} not found`);
    return rowToProvider(rows[0]);
  }

  async deleteProvider(id: string, db?: DbRunner): Promise<void> {
    const runner = db ?? this.db;
    const routing = await runner.select().from(organizationAiRouting);
    const inUse = routing.some(
      (row) => row.primaryProviderId === id || row.fallbacks.some((fallback) => fallback.providerId === id),
    );
    if (inUse) {
      throw new Error("AI provider is in use by organisation routing");
    }
    await runner.delete(organizationAiProviders).where(eq(organizationAiProviders.id, id));
  }

  async getRouting(orgId: string, db?: DbRunner): Promise<OrganizationAiRouting | null> {
    const runner = db ?? this.db;
    const rows = await runner.select().from(organizationAiRouting)
      .where(eq(organizationAiRouting.orgId, orgId))
      .limit(1);
    return rows[0] ? rowToRouting(rows[0]) : null;
  }

  async upsertRouting(data: OrganizationAiRoutingInput, db?: DbRunner): Promise<OrganizationAiRouting> {
    const runner = db ?? this.db;
    const rows = await runner.insert(organizationAiRouting).values({
      orgId: data.orgId,
      primaryProviderId: data.primaryProviderId,
      primaryModel: data.primaryModel,
      fallbacks: data.fallbacks ?? [],
      enabled: data.enabled ?? true,
    }).onConflictDoUpdate({
      target: organizationAiRouting.orgId,
      set: {
        primaryProviderId: data.primaryProviderId,
        primaryModel: data.primaryModel,
        fallbacks: data.fallbacks ?? [],
        enabled: data.enabled ?? true,
        updatedAt: new Date(),
      },
    }).returning();
    return rowToRouting(rows[0]);
  }
}
