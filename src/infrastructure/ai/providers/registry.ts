import { OpenAiProvider } from "../openai-provider";
import { GeminiProvider } from "./gemini";
import { GrokProvider } from "./grok";
import { GroqProvider } from "./groq";
import { LongCatProvider } from "./longcat";
import { GOOGLE_MODELS, GROQ_MODELS, LONGCAT_MODELS, OPENAI_MODELS, XAI_MODELS } from "./models";
import { sanitiseProviderMessage } from "./errors";
import type {
  AiProviderDescriptor,
  ConnectionTestResult,
  ProviderConfig,
  ProviderModel,
  SupportedProviderId,
} from "./types";
import type { AiProvider } from "../provider";

const DEFAULT_LONGCAT_BASE_URL = "https://api.longcat.chat/openai/v1";
const DEFAULT_XAI_BASE_URL = "https://api.x.ai/v1";
const DEFAULT_GROQ_BASE_URL = "https://api.groq.com/openai/v1";

async function testAdapterConnection(
  descriptor: AiProviderDescriptor,
  config: ProviderConfig,
  create: (config: ProviderConfig) => AiProvider,
): Promise<ConnectionTestResult> {
  const validationError = descriptor.validateConfig(config);
  if (validationError) {
    return { ok: false, message: validationError };
  }

  const model = config.model ?? descriptor.defaultModel;
  if (!descriptor.supportsModel(model)) {
    return { ok: false, message: `Model "${model}" is not supported for ${descriptor.name}` };
  }

  const provider = create({ ...config, model });
  const started = Date.now();
  try {
    // A minimal real generation, not just an HTTP round-trip. `thinking: false`
    // stops reasoning models (LongCat) from spending the whole budget on
    // `reasoning_content`; 256 tokens leaves room for reasoning (Groq) plus a
    // short usable reply.
    const result = await provider.generateText("Reply with exactly: ok", {
      maxTokens: 256,
      timeoutMs: config.timeoutMs ?? 15000,
      thinking: false,
    });
    const latencyMs = Date.now() - started;
    if (!result.text.trim()) {
      return { ok: false, message: "Provider returned an empty response", model, latencyMs };
    }
    return { ok: true, message: "Connected", model, latencyMs };
  } catch (error) {
    const message = sanitiseProviderMessage(
      error instanceof Error ? error.message : String(error),
    );
    return { ok: false, message, model, latencyMs: Date.now() - started };
  }
}

const openAiDescriptor: AiProviderDescriptor = {
  id: "openai",
  name: "OpenAI",
  docsUrl: "https://platform.openai.com/docs",
  defaultModel: "gpt-4o-mini",
  models: OPENAI_MODELS,
  configFields: [
    { key: "apiKey", label: "API key", type: "api_key", required: true, secret: true, placeholder: "sk-…" },
    {
      key: "model",
      label: "Model",
      type: "select",
      required: true,
      secret: false,
      options: OPENAI_MODELS.map((model) => ({ value: model.id, label: model.label })),
    },
    {
      key: "baseUrl",
      label: "Base URL (optional)",
      type: "url",
      required: false,
      secret: false,
      placeholder: "https://api.openai.com/v1",
      helpText: "Override for OpenAI-compatible endpoints.",
    },
  ],
  supportsModel: (model) => !model || OPENAI_MODELS.some((entry) => entry.id === model),
  validateConfig: (config) => {
    if (!config.apiKey.trim()) return "OpenAI API key is required.";
    if (config.model && !OPENAI_MODELS.some((entry) => entry.id === config.model)) {
      return `Model "${config.model}" is not supported for OpenAI.`;
    }
    return null;
  },
  create: (config) => new OpenAiProvider({
    apiKey: config.apiKey,
    model: config.model ?? "gpt-4o-mini",
    baseUrl: config.baseUrl,
    timeoutMs: config.timeoutMs,
  }),
  testConnection: (config) => testAdapterConnection(openAiDescriptor, config, openAiDescriptor.create),
};

const longcatDescriptor: AiProviderDescriptor = {
  id: "longcat",
  name: "LongCat",
  docsUrl: "https://longcat.chat",
  defaultModel: "LongCat-2.0",
  models: LONGCAT_MODELS,
  configFields: [
    { key: "apiKey", label: "API key", type: "api_key", required: true, secret: true, placeholder: "LongCat API key" },
    {
      key: "model",
      label: "Model",
      type: "select",
      required: true,
      secret: false,
      options: LONGCAT_MODELS.map((model) => ({ value: model.id, label: model.label })),
    },
    {
      key: "baseUrl",
      label: "Base URL (optional)",
      type: "url",
      required: false,
      secret: false,
      placeholder: DEFAULT_LONGCAT_BASE_URL,
    },
  ],
  supportsModel: (model) => !model || LONGCAT_MODELS.some((entry) => entry.id === model),
  validateConfig: (config) => {
    if (!config.apiKey.trim()) return "LongCat API key is required.";
    if (config.model && !LONGCAT_MODELS.some((entry) => entry.id === config.model)) {
      return `Model "${config.model}" is not supported for LongCat.`;
    }
    return null;
  },
  create: (config) => new LongCatProvider(
    config.apiKey,
    config.baseUrl ?? DEFAULT_LONGCAT_BASE_URL,
    config.model ?? "LongCat-2.0",
    config.timeoutMs ?? 30000,
  ),
  testConnection: (config) => testAdapterConnection(longcatDescriptor, config, longcatDescriptor.create),
};

const googleDescriptor: AiProviderDescriptor = {
  id: "google",
  name: "Google Gemini",
  docsUrl: "https://ai.google.dev/gemini-api/docs",
  defaultModel: "gemini-2.0-flash",
  models: GOOGLE_MODELS,
  configFields: [
    { key: "apiKey", label: "API key", type: "api_key", required: true, secret: true, placeholder: "Google AI API key" },
    {
      key: "model",
      label: "Model",
      type: "select",
      required: true,
      secret: false,
      options: GOOGLE_MODELS.map((model) => ({ value: model.id, label: model.label })),
    },
    {
      key: "baseUrl",
      label: "Base URL (optional)",
      type: "url",
      required: false,
      secret: false,
      placeholder: "https://generativelanguage.googleapis.com/v1beta",
    },
    {
      key: "region",
      label: "Region (optional)",
      type: "text",
      required: false,
      secret: false,
      helpText: "Reserved for Vertex AI; leave blank for the Gemini API.",
    },
  ],
  supportsModel: (model) => !model || GOOGLE_MODELS.some((entry) => entry.id === model),
  validateConfig: (config) => {
    if (!config.apiKey.trim()) return "Google AI API key is required.";
    if (config.model && !GOOGLE_MODELS.some((entry) => entry.id === config.model)) {
      return `Model "${config.model}" is not supported for Google Gemini.`;
    }
    return null;
  },
  create: (config) => new GeminiProvider({
    apiKey: config.apiKey,
    baseUrl: config.baseUrl,
    model: config.model ?? "gemini-2.0-flash",
    timeoutMs: config.timeoutMs,
  }),
  testConnection: (config) => testAdapterConnection(googleDescriptor, config, googleDescriptor.create),
};

const grokDescriptor: AiProviderDescriptor = {
  id: "grok",
  name: "Grok (xAI)",
  docsUrl: "https://docs.x.ai/",
  defaultModel: "grok-4.7",
  models: XAI_MODELS,
  configFields: [
    { key: "apiKey", label: "API key", type: "api_key", required: true, secret: true, placeholder: "xai-…" },
    {
      key: "model",
      label: "Model",
      type: "select",
      required: true,
      secret: false,
      options: XAI_MODELS.map((model) => ({ value: model.id, label: model.label })),
    },
    {
      key: "baseUrl",
      label: "Base URL (optional)",
      type: "url",
      required: false,
      secret: false,
      placeholder: DEFAULT_XAI_BASE_URL,
      helpText: "Override for OpenAI-compatible endpoints.",
    },
  ],
  supportsModel: (model) => !model || XAI_MODELS.some((entry) => entry.id === model),
  validateConfig: (config) => {
    if (!config.apiKey.trim()) return "Grok API key is required.";
    if (config.model && !XAI_MODELS.some((entry) => entry.id === config.model)) {
      return `Model "${config.model}" is not supported for Grok.`;
    }
    return null;
  },
  create: (config) => new GrokProvider({
    apiKey: config.apiKey,
    model: config.model ?? "grok-4.7",
    baseUrl: config.baseUrl ?? DEFAULT_XAI_BASE_URL,
    timeoutMs: config.timeoutMs,
  }),
  testConnection: (config) => testAdapterConnection(grokDescriptor, config, grokDescriptor.create),
};

const groqDescriptor: AiProviderDescriptor = {
  id: "groq",
  name: "Groq",
  docsUrl: "https://console.groq.com/docs",
  defaultModel: "openai/gpt-oss-120b",
  models: GROQ_MODELS,
  configFields: [
    { key: "apiKey", label: "API key", type: "api_key", required: true, secret: true, placeholder: "gsk_…" },
    {
      key: "model",
      label: "Model",
      type: "select",
      required: true,
      secret: false,
      options: GROQ_MODELS.map((model) => ({ value: model.id, label: model.label })),
    },
    {
      key: "baseUrl",
      label: "Base URL (optional)",
      type: "url",
      required: false,
      secret: false,
      placeholder: DEFAULT_GROQ_BASE_URL,
      helpText: "Override for OpenAI-compatible endpoints.",
    },
  ],
  supportsModel: (model) => !model || GROQ_MODELS.some((entry) => entry.id === model),
  validateConfig: (config) => {
    if (!config.apiKey.trim()) return "Groq API key is required.";
    if (config.model && !GROQ_MODELS.some((entry) => entry.id === config.model)) {
      return `Model "${config.model}" is not supported for Groq.`;
    }
    return null;
  },
  create: (config) => new GroqProvider({
    apiKey: config.apiKey,
    model: config.model ?? "openai/gpt-oss-120b",
    baseUrl: config.baseUrl ?? DEFAULT_GROQ_BASE_URL,
    timeoutMs: config.timeoutMs,
  }),
  testConnection: (config) => testAdapterConnection(groqDescriptor, config, groqDescriptor.create),
};

export const PROVIDER_REGISTRY: Record<SupportedProviderId, AiProviderDescriptor> = {
  openai: openAiDescriptor,
  longcat: longcatDescriptor,
  google: googleDescriptor,
  grok: grokDescriptor,
  groq: groqDescriptor,
};

export const SUPPORTED_PROVIDERS: SupportedProviderId[] = ["openai", "longcat", "google", "grok", "groq"];

export function isSupportedProvider(id: string): id is SupportedProviderId {
  return Object.prototype.hasOwnProperty.call(PROVIDER_REGISTRY, id);
}

export function getProviderDescriptor(id: string): AiProviderDescriptor | null {
  return isSupportedProvider(id) ? PROVIDER_REGISTRY[id] : null;
}

export function listProviderDescriptors(): AiProviderDescriptor[] {
  return SUPPORTED_PROVIDERS.map((id) => PROVIDER_REGISTRY[id]);
}

export function listProviderModels(id: string): ProviderModel[] {
  return getProviderDescriptor(id)?.models ?? [];
}

export function createProvider(id: string, config: ProviderConfig): AiProvider {
  const descriptor = getProviderDescriptor(id);
  if (!descriptor) throw new Error(`Unsupported AI provider "${id}"`);
  const validationError = descriptor.validateConfig(config);
  if (validationError) throw new Error(validationError);
  return descriptor.create(config);
}

export async function testProviderConnection(
  id: string,
  config: ProviderConfig,
): Promise<ConnectionTestResult> {
  const descriptor = getProviderDescriptor(id);
  if (!descriptor) return { ok: false, message: `Unsupported AI provider "${id}"` };
  return descriptor.testConnection(config);
}
