import { OpenAiProvider, type OpenAiConfig } from "../openai-provider";

const DEFAULT_XAI_BASE_URL = "https://api.x.ai/v1";

/**
 * xAI Grok adapter.
 *
 * xAI exposes an OpenAI-compatible Chat Completions API at
 * `https://api.x.ai/v1/chat/completions`, so this reuses the OpenAI adapter and
 * only overrides the provider identity (used for telemetry and routing) and the
 * default base URL.
 */
export class GrokProvider extends OpenAiProvider {
  readonly name = "grok";
  protected readonly displayName = "Grok";

  constructor(config: Partial<OpenAiConfig> = {}) {
    super({ ...config, baseUrl: config.baseUrl ?? DEFAULT_XAI_BASE_URL });
  }
}
