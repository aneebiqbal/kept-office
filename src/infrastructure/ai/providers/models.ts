import type { ProviderModel } from "./types";

/**
 * Curated model catalogues. Kept controls which providers and models are
 * supported; adding a model here is the only change required to expose it.
 */
export const OPENAI_MODELS: ProviderModel[] = [
  {
    id: "gpt-4o",
    label: "GPT-4o",
    maxInputTokens: 128_000,
    maxOutputTokens: 16_384,
    capabilities: { chat: true, structuredOutput: true, vision: true, tools: true, embedding: false },
  },
  {
    id: "gpt-4o-mini",
    label: "GPT-4o mini",
    maxInputTokens: 128_000,
    maxOutputTokens: 16_384,
    capabilities: { chat: true, structuredOutput: true, vision: true, tools: true, embedding: false },
  },
  {
    id: "gpt-4.1",
    label: "GPT-4.1",
    maxInputTokens: 1_047_576,
    maxOutputTokens: 32_768,
    capabilities: { chat: true, structuredOutput: true, vision: true, tools: true, embedding: false },
  },
  {
    id: "gpt-4.1-mini",
    label: "GPT-4.1 mini",
    maxInputTokens: 1_047_576,
    maxOutputTokens: 32_768,
    capabilities: { chat: true, structuredOutput: true, vision: true, tools: true, embedding: false },
  },
  {
    id: "gpt-4.1-nano",
    label: "GPT-4.1 nano",
    maxInputTokens: 1_047_576,
    maxOutputTokens: 32_768,
    capabilities: { chat: true, structuredOutput: true, vision: true, tools: true, embedding: false },
  },
];

export const LONGCAT_MODELS: ProviderModel[] = [
  {
    id: "LongCat-2.0",
    label: "LongCat-2.0",
    maxInputTokens: 128_000,
    maxOutputTokens: 8_192,
    capabilities: { chat: true, structuredOutput: true, vision: false, tools: false, embedding: false },
  },
  {
    // Official model id per LongCat API documentation (1M context, 256K output).
    id: "LongCat-2.5",
    label: "LongCat-2.5",
    maxInputTokens: 1_000_000,
    maxOutputTokens: 256_000,
    capabilities: { chat: true, structuredOutput: true, vision: false, tools: true, embedding: false },
  },
];

/**
 * xAI Grok text models. Model ids and context windows are taken from the
 * official xAI model/pricing documentation.
 */
export const XAI_MODELS: ProviderModel[] = [
  {
    id: "grok-4.7",
    label: "Grok 4.7",
    maxInputTokens: 500_000,
    maxOutputTokens: 128_000,
    capabilities: { chat: true, structuredOutput: true, vision: true, tools: true, embedding: false },
  },
  {
    id: "grok-4.6",
    label: "Grok 4.6",
    maxInputTokens: 500_000,
    maxOutputTokens: 128_000,
    capabilities: { chat: true, structuredOutput: true, vision: true, tools: true, embedding: false },
  },
  {
    id: "grok-4.5",
    label: "Grok 4.5",
    maxInputTokens: 500_000,
    maxOutputTokens: 128_000,
    capabilities: { chat: true, structuredOutput: true, vision: true, tools: true, embedding: false },
  },
  {
    id: "grok-4.3",
    label: "Grok 4.3",
    maxInputTokens: 1_000_000,
    maxOutputTokens: 128_000,
    capabilities: { chat: true, structuredOutput: true, vision: true, tools: true, embedding: false },
  },
];

/**
 * Groq text models. Model ids and context windows are taken from Groq's
 * official `/v1/models` endpoint.
 */
export const GROQ_MODELS: ProviderModel[] = [
  {
    id: "openai/gpt-oss-120b",
    label: "Groq GPT-OSS 120B",
    maxInputTokens: 131_072,
    maxOutputTokens: 32_768,
    capabilities: { chat: true, structuredOutput: true, vision: false, tools: true, embedding: false },
  },
  {
    id: "openai/gpt-oss-20b",
    label: "Groq GPT-OSS 20B",
    maxInputTokens: 131_072,
    maxOutputTokens: 32_768,
    capabilities: { chat: true, structuredOutput: true, vision: false, tools: true, embedding: false },
  },
  {
    id: "qwen/qwen3.8-27b",
    label: "Groq Qwen3.8 27B",
    maxInputTokens: 131_072,
    maxOutputTokens: 32_768,
    capabilities: { chat: true, structuredOutput: true, vision: false, tools: true, embedding: false },
  },
  {
    id: "allam-2-7b",
    label: "Groq Allam 2 7B",
    maxInputTokens: 4_096,
    maxOutputTokens: 4_096,
    capabilities: { chat: true, structuredOutput: true, vision: false, tools: false, embedding: false },
  },
];

export const GOOGLE_MODELS: ProviderModel[] = [
  {
    id: "gemini-2.5-pro",
    label: "Gemini 2.5 Pro",
    maxInputTokens: 1_000_000,
    maxOutputTokens: 65_536,
    capabilities: { chat: true, structuredOutput: true, vision: true, tools: true, embedding: false },
  },
  {
    id: "gemini-2.5-flash",
    label: "Gemini 2.5 Flash",
    maxInputTokens: 1_000_000,
    maxOutputTokens: 65_536,
    capabilities: { chat: true, structuredOutput: true, vision: true, tools: true, embedding: false },
  },
  {
    id: "gemini-2.0-flash",
    label: "Gemini 2.0 Flash",
    maxInputTokens: 1_000_000,
    maxOutputTokens: 8_192,
    capabilities: { chat: true, structuredOutput: true, vision: true, tools: true, embedding: false },
  },
  {
    id: "gemini-2.0-flash-lite",
    label: "Gemini 2.0 Flash-Lite",
    maxInputTokens: 1_000_000,
    maxOutputTokens: 8_192,
    capabilities: { chat: true, structuredOutput: true, vision: true, tools: true, embedding: false },
  },
  {
    id: "gemini-1.5-pro",
    label: "Gemini 1.5 Pro",
    maxInputTokens: 2_000_000,
    maxOutputTokens: 8_192,
    capabilities: { chat: true, structuredOutput: true, vision: true, tools: true, embedding: false },
  },
  {
    id: "gemini-1.5-flash",
    label: "Gemini 1.5 Flash",
    maxInputTokens: 1_000_000,
    maxOutputTokens: 8_192,
    capabilities: { chat: true, structuredOutput: true, vision: true, tools: true, embedding: false },
  },
];
