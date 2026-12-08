import type { EncryptedCredential } from "@/infrastructure/ai/credentials";
import type { OrganizationAiFallback } from "@/infrastructure/db/schema";

export interface OrganizationAiProvider {
  id: string;
  orgId: string;
  provider: string;
  label: string;
  /** Encrypted at rest. Never returned in plaintext by the API. */
  credentialsEncrypted: EncryptedCredential;
  credentialMask: string;
  providerConfig: Record<string, unknown>;
  isActive: boolean;
  lastTestStatus: string | null;
  lastTestMessage: string | null;
  lastTestedAt: Date | null;
  createdBy: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface NewOrganizationAiProvider {
  orgId: string;
  provider: string;
  label: string;
  credentialsEncrypted: EncryptedCredential;
  credentialMask: string;
  providerConfig?: Record<string, unknown>;
  isActive?: boolean;
  createdBy?: string | null;
}

export interface OrganizationAiProviderUpdate {
  label?: string;
  providerConfig?: Record<string, unknown>;
  isActive?: boolean;
  credentialsEncrypted?: EncryptedCredential;
  credentialMask?: string;
  lastTestStatus?: string | null;
  lastTestMessage?: string | null;
  lastTestedAt?: Date | null;
}

export interface OrganizationAiRouting {
  id: string;
  orgId: string;
  primaryProviderId: string;
  primaryModel: string;
  fallbacks: OrganizationAiFallback[];
  enabled: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface OrganizationAiRoutingInput {
  orgId: string;
  primaryProviderId: string;
  primaryModel: string;
  fallbacks?: OrganizationAiFallback[];
  enabled?: boolean;
}
