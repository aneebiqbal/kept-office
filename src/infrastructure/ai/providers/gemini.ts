import type {
  AiProvider,
  AiProviderResult,
  AiProviderStructuredResult,
  GenerateStructuredOptions,
  GenerateTextOptions,
} from "../provider";
import { classifyProviderError, parseRetryAfter } from "./errors";

export interface GeminiConfig {
  apiKey: string;
  baseUrl: string;
  model: string;
  timeoutMs: number;
}

const DEFAULT_BASE_URL = "https://generativelanguage.googleapis.com/v1beta";

/**
 * Google Gemini adapter using the native Generative Language API
 * (`:generateContent`). Gemini returns JSON when `responseMimeType` is set.
 */
export class GeminiProvider implements AiProvider {
  readonly name = "google";
  private config: GeminiConfig;

  constructor(config: Partial<GeminiConfig> = {}) {
    this.config = {
      apiKey: config.apiKey ?? "",
      baseUrl: (config.baseUrl ?? DEFAULT_BASE_URL).replace(/\/$/, ""),
      model: config.model ?? "gemini-2.0-flash",
      timeoutMs: config.timeoutMs ?? 30000,
    };

    if (!this.config.apiKey) {
      throw new Error("A Google Gemini API key is required for the Gemini provider");
    }
  }

  async generateText(prompt: string, options: GenerateTextOptions = {}): Promise<AiProviderResult> {
    return await this.call(prompt, {
      temperature: options.temperature ?? 0.7,
      maxTokens: options.maxTokens ?? 1000,
      timeoutMs: options.timeoutMs ?? this.config.timeoutMs,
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
    });

    const text = result.text.trim();
    if (!text) {
      throw new Error("Gemini returned an empty response");
    }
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
        throw new Error(`Gemini response was not valid JSON: ${text.slice(0, 160)}`);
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
        throw new Error(`Gemini response was not valid JSON: ${text.slice(0, 160)}`);
      }
    }
  }

  private async call(
    prompt: string,
    options: { temperature: number; maxTokens: number; timeoutMs: number; json?: boolean },
  ): Promise<AiProviderResult> {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), options.timeoutMs);
    const url = `${this.config.baseUrl}/models/${encodeURIComponent(this.config.model)}:generateContent?key=${encodeURIComponent(this.config.apiKey)}`;

    try {
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: options.temperature,
            maxOutputTokens: options.maxTokens,
            responseMimeType: options.json ? "application/json" : undefined,
          },
        }),
        signal: controller.signal,
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        const status = typeof data?.error?.status === "string" ? data.error.status : undefined;
        const message = data?.error?.message ?? response.statusText;
        const retryAfterMs = parseRetryAfter(response.headers.get("retry-after"));
        throw classifyGeminiError(response.status, status, message, retryAfterMs);
      }

      const candidate = data.candidates?.[0];
      // Skip model "thought" parts; only visible answer parts are user-facing.
      const parts = (candidate?.content?.parts ?? []) as Array<{ text?: string; thought?: boolean }>;
      const text = parts.filter((part) => !part.thought).map((part) => part.text ?? "").join("");
      return {
        text,
        inputTokens: data.usageMetadata?.promptTokenCount ?? 0,
        outputTokens: data.usageMetadata?.candidatesTokenCount ?? 0,
        model: this.config.model,
        provider: this.name,
      };
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") {
        throw classifyProviderError(null, "Gemini request aborted", error);
      }
      throw error;
    } finally {
      clearTimeout(timeoutId);
    }
  }
}

function classifyGeminiError(
  httpStatus: number,
  status: string | undefined,
  message: string,
  retryAfterMs?: number | null,
): Error {
  switch (status) {
    case "UNAUTHENTICATED":
    case "PERMISSION_DENIED":
      return classifyProviderError(httpStatus, message);
    case "INVALID_ARGUMENT":
      return classifyProviderError(400, message);
    case "NOT_FOUND":
      return classifyProviderError(404, message);
    case "RESOURCE_EXHAUSTED":
      return classifyProviderError(429, message, undefined, retryAfterMs);
    case "UNAVAILABLE":
      return classifyProviderError(503, message);
    case "DEADLINE_EXCEEDED":
      return classifyProviderError(408, message, undefined, retryAfterMs);
    case "INTERNAL":
      return classifyProviderError(500, message);
    default:
      return classifyProviderError(httpStatus, message);
  }
}
