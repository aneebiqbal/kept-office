import type {
  AiProvider,
  AiProviderResult,
  AiProviderStructuredResult,
  GenerateStructuredOptions,
  GenerateTextOptions,
} from "./provider";
import { classifyProviderError, parseRetryAfter } from "./providers/errors";

export interface OpenAiConfig {
  apiKey: string;
  model: string;
  timeoutMs: number;
  /** Optional OpenAI-compatible base URL (defaults to api.openai.com/v1). */
  baseUrl?: string;
}

export class OpenAiProvider implements AiProvider {
  readonly name: string = "openai";
  /** Human-readable label used in diagnostics; overridable by compatible providers. */
  protected readonly displayName: string = "OpenAI";
  private config: OpenAiConfig;
  private baseUrl: string;

  constructor(config: Partial<OpenAiConfig> = {}) {
    const apiKey = config.apiKey ?? "";
    const model = config.model ?? "gpt-4o-mini";
    const timeoutMs = config.timeoutMs ?? 15000;
    this.baseUrl = (config.baseUrl ?? "https://api.openai.com/v1").replace(/\/$/, "");

    if (!apiKey) {
      throw new Error("An OpenAI API key is required for the OpenAI provider");
    }

    this.config = { apiKey, model, timeoutMs, baseUrl: this.baseUrl };
  }

  async generateText(prompt: string, options: GenerateTextOptions = {}): Promise<AiProviderResult> {
    return this.call(prompt, {
      temperature: options.temperature ?? 0.7,
      maxTokens: options.maxTokens ?? 500,
      timeoutMs: options.timeoutMs ?? this.config.timeoutMs,
    });
  }

  async generateStructured<T>(
    prompt: string,
    options: GenerateStructuredOptions = {},
  ): Promise<AiProviderStructuredResult<T>> {
    const result = await this.call(prompt, {
      temperature: options.temperature ?? 0.3,
      maxTokens: options.maxTokens ?? 800,
      timeoutMs: options.timeoutMs ?? this.config.timeoutMs,
      json: true,
    });

    try {
      return {
        data: JSON.parse(result.text) as T,
        inputTokens: result.inputTokens,
        outputTokens: result.outputTokens,
        model: result.model,
        provider: result.provider,
      };
    } catch {
      const extracted = result.text.match(/\{[\s\S]*\}/)?.[0] ?? "{}";
      return {
        data: JSON.parse(extracted) as T,
        inputTokens: result.inputTokens,
        outputTokens: result.outputTokens,
        model: result.model,
        provider: result.provider,
      };
    }
  }

  private async call(
    prompt: string,
    options: { temperature: number; maxTokens: number; timeoutMs: number; json?: boolean },
  ): Promise<AiProviderResult> {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), options.timeoutMs);

    try {
      const response = await fetch(`${this.baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${this.config.apiKey}`,
        },
        body: JSON.stringify({
          model: this.config.model,
          messages: [
            { role: "user", content: prompt },
          ],
          temperature: options.temperature,
          max_tokens: options.maxTokens,
          response_format: options.json ? { type: "json_object" } : undefined,
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        const body = await response.text().catch(() => "");
        throw classifyProviderError(
          response.status,
          `${this.displayName} API error ${response.status} ${response.statusText}${body ? `: ${body.slice(0, 200)}` : ""}`,
          undefined,
          parseRetryAfter(response.headers.get("retry-after")),
        );
      }

      const data = await response.json();
      const text = data.choices?.[0]?.message?.content ?? "";
      return {
        text,
        inputTokens: data.usage?.prompt_tokens ?? 0,
        outputTokens: data.usage?.completion_tokens ?? 0,
        model: this.config.model,
        provider: this.name,
      };
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") {
        throw classifyProviderError(null, `${this.displayName} request aborted`, error);
      }
      throw error;
    } finally {
      clearTimeout(timeoutId);
    }
  }
}
