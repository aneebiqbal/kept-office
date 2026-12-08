import { OpenAiProvider, type OpenAiConfig } from "../openai-provider";

const DEFAULT_GROQ_BASE_URL = "https://api.groq.com/openai/v1";

/**
 * Groq adapter.
 *
 * Groq exposes an OpenAI-compatible Chat Completions API at
 * `https://api.groq.com/openai/v1/chat/completions`, so this reuses the OpenAI
 * adapter and only overrides the provider identity (used for telemetry and
 * routing) and the default base URL.
 */
export class GroqProvider extends OpenAiProvider {
  readonly name = "groq";
  protected readonly displayName = "Groq";

  constructor(config: Partial<OpenAiConfig> = {}) {
    super({ ...config, baseUrl: config.baseUrl ?? DEFAULT_GROQ_BASE_URL });
  }
}
