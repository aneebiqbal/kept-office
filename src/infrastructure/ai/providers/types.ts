import type { AiProvider } from "../provider";

/**
 * Central provider registry types.
 *
 * A provider descriptor owns everything provider-specific: which config fields
 * it needs, which models it offers, how to build an `AiProvider`, and how to
 * test a connection. Application code should never branch on a provider id.
 */
export type SupportedProviderId = "openai" | "longcat" | "google" | "grok" | "groq";

/**
 * Provider credentials/configuration. Not every provider uses every field:
 * `apiKey` is always required; `baseUrl`, `region` and `projectId` are
 * provider-specific. Secrets must never leave the server in plaintext.
 */
export interface ProviderConfig {
  apiKey: string;
  baseUrl?: string;
  model?: string;
  region?: string;
  projectId?: string;
  timeoutMs?: number;
}

export interface ProviderConfigField {
  key: keyof ProviderConfig;
  label: string;
  /** `api_key` fields are write-only and masked in the UI/API. */
  type: "api_key" | "text" | "url" | "select";
  required: boolean;
  secret: boolean;
  placeholder?: string;
  helpText?: string;
  options?: Array<{ value: string; label: string }>;
}

export interface ModelCapability {
  chat: boolean;
  structuredOutput: boolean;
  vision: boolean;
  tools: boolean;
  embedding: boolean;
}

export interface ProviderModel {
  id: string;
  label: string;
  maxInputTokens: number;
  maxOutputTokens: number;
  capabilities: ModelCapability;
}

export interface ConnectionTestResult {
  ok: boolean;
  message: string;
  model?: string;
  latencyMs?: number;
}

export interface AiProviderDescriptor {
  id: SupportedProviderId;
  name: string;
  docsUrl?: string;
  configFields: ProviderConfigField[];
  models: ProviderModel[];
  defaultModel: string;
  /** Return true when the model id is one Kept supports for this provider. */
  supportsModel: (model: string | undefined) => boolean;
  /** Validate provider-specific config. Return an error message or null. */
  validateConfig: (config: ProviderConfig) => string | null;
  create: (config: ProviderConfig) => AiProvider;
  testConnection: (config: ProviderConfig) => Promise<ConnectionTestResult>;
}
