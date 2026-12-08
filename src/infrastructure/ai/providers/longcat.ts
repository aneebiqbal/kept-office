import type {
  AiProvider,
  AiProviderResult,
  AiProviderStructuredResult,
  GenerateStructuredOptions,
  GenerateTextOptions,
} from "../provider";
import { classifyProviderError, parseRetryAfter } from "./errors";

export interface LongCatConfig {
  apiKey: string;
  baseUrl: string;
  model: string;
  timeoutMs: number;
}

/**
 * LongCat OpenAI-compatible chat-completions adapter. LongCat-2.0 is a
 * reasoning model; disabling `thinking` makes it return the JSON directly.
 */
export class LongCatProvider implements AiProvider {
  readonly name = "longcat";
  private config: LongCatConfig;

  constructor(apiKey: string, baseUrl: string, model: string, timeoutMs: number) {
    this.config = {
      apiKey,
      baseUrl: baseUrl.replace(/\/$/, ""),
      model,
      timeoutMs,
    };
  }

  async generateText(prompt: string, options: GenerateTextOptions = {}): Promise<AiProviderResult> {
    return await this.call(prompt, {
      temperature: options.temperature ?? 0.6,
      maxTokens: options.maxTokens ?? 1000,
      timeoutMs: options.timeoutMs ?? this.config.timeoutMs,
      thinking: options.thinking,
    });
  }

  async generateStructured<T>(
    prompt: string,
    options: GenerateStructuredOptions = {},
  ): Promise<AiProviderStructuredResult<T>> {
    const result = await this.call(prompt, {
      temperature: options.temperature ?? 0.3,
      maxTokens: options.maxTokens ?? 1000,
      timeoutMs: options.timeoutMs ?? this.config.timeoutMs,
      json: true,
      thinking: options.thinking,
    });

    const text = result.text.trim();
    if (!text) {
      throw new Error("LongCat returned an empty response");
    }
    const preview = text.slice(0, 160).replace(/\s+/g, " ");
    try {
      return {
        data: JSON.parse(text) as T,
        inputTokens: result.inputTokens,
        outputTokens: result.outputTokens,
        model: result.model,
        provider: result.provider,
      };
    } catch {
      const extracted = text.match(/\{[\s\S]*\}/)?.[0];
      if (!extracted) {
        throw new Error(`LongCat response was not valid JSON: ${preview}`);
      }
      try {
        return {
          data: JSON.parse(extracted) as T,
          inputTokens: result.inputTokens,
          outputTokens: result.outputTokens,
          model: result.model,
          provider: result.provider,
        };
      } catch {
        throw new Error(`LongCat response was not valid JSON: ${preview}`);
      }
    }
  }

  private async call(
    prompt: string,
    options: { temperature: number; maxTokens: number; timeoutMs: number; json?: boolean; thinking?: boolean },
  ): Promise<AiProviderResult> {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), options.timeoutMs);

    try {
      const response = await fetch(`${this.config.baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${this.config.apiKey}`,
        },
        body: JSON.stringify({
          model: this.config.model,
          messages: [{ role: "user", content: prompt }],
          temperature: options.temperature,
          max_tokens: options.maxTokens,
          response_format: options.json ? { type: "json_object" } : undefined,
          chat_template_kwargs: options.thinking === false ? { thinking: false } : undefined,
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        const bodySnippet = (await response.text()).slice(0, 200);
        throw classifyProviderError(
          response.status,
          `LongCat API error ${response.status} ${response.statusText} ${bodySnippet}`.replace(
            /sk-[A-Za-z0-9_\-]+/g,
            "sk-***",
          ),
          undefined,
          parseRetryAfter(response.headers.get("retry-after")),
        );
      }

      const data = await response.json();
      const message = data.choices?.[0]?.message ?? {};
      // `content` is the user-facing reply. `reasoning_content` is the model's
      // internal reasoning and must never be returned as the answer.
      const text = typeof message.content === "string" ? message.content : "";
      return {
        text,
        inputTokens: data.usage?.prompt_tokens ?? 0,
        outputTokens: data.usage?.completion_tokens ?? 0,
        model: this.config.model,
        provider: this.name,
      };
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") {
        throw classifyProviderError(null, "LongCat request aborted", error);
      }
      throw error;
    } finally {
      clearTimeout(timeoutId);
    }
  }
}
