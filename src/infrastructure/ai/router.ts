import type {
  AiProvider,
  AiProviderResult,
  AiProviderStructuredResult,
} from "./provider";
import type { OpenAiProvider } from "./openai-provider";
import type { SupportedProviderId } from "./providers/types";
import type { LongCatProvider } from "./providers/longcat";

export { LongCatProvider } from "./providers/longcat";

export type AiTask =
  | "CLIENT_REPLY"
  | "CLIENT_REPLY_REWRITE"
  | "CLAIM_SAFETY"
  | "COMMITMENT_EXTRACT"
  | "TASK_SUGGEST"
  | "TASK_DEDUPE"
  | "TASK_IMPROVE"
  | "PROJECT_IMPORT_FILE"
  | "PROJECT_IMPORT_SYNTHESIS"
  | "PROJECT_BRIEF"
  | "WEEKLY_PLAN_ASSIST"
  | "DAY_CLOSE_ASSIST"
  | "ADMIN_DAILY_BRIEF"
  | "QA_CHECKLIST"
  | "ESCALATION_REMINDER"
  | "ESCALATION_BRIEF"
  | "TASK_RESCUE"
  | "KNOWLEDGE_SYNC";

export interface TaskRoute {
  provider: SupportedProviderId;
  model: string;
  timeoutMs: number;
  maxTokens: number;
  temperature: number;
  fallback?: SupportedProviderId;
  /** Provider-specific: disable the model's internal reasoning trace. */
  thinking?: boolean;
}

/**
 * Minimal execution surface used by `RouterAiService`. Implemented by the
 * environment-based `AiRouter` and by the organisation-aware runtime.
 */
export interface AiExecutor {
  generateText(task: AiTask, prompt: string): Promise<AiProviderResult & { task: AiTask }>;
  generateStructured<T>(
    task: AiTask,
    prompt: string,
  ): Promise<AiProviderStructuredResult<T> & { task: AiTask }>;
}

export function getAiTaskRoute(task: AiTask): TaskRoute {
  return ROUTING_TABLE[task];
}

const ROUTING_TABLE: Record<AiTask, TaskRoute> = {
  // LongCat-2.0 is a reasoning model: with reasoning enabled it can consume
  // the entire token budget on `reasoning_content` and return empty `content`.
  // Disabling thinking makes it return the JSON directly (~70-200 completion
  // tokens, seconds instead of tens of seconds). OpenAI is currently
  // unavailable (exhausted quota), so LongCat is the primary provider.
  CLIENT_REPLY: { provider: "longcat", model: "LongCat-2.0", timeoutMs: 60000, maxTokens: 800, temperature: 0.7, thinking: false },
  CLIENT_REPLY_REWRITE: { provider: "longcat", model: "LongCat-2.0", timeoutMs: 30000, maxTokens: 600, temperature: 0.5, thinking: false },
  CLAIM_SAFETY: { provider: "openai", model: "gpt-4o-mini", timeoutMs: 10000, maxTokens: 800, temperature: 0.2 },
  COMMITMENT_EXTRACT: { provider: "openai", model: "gpt-4o-mini", timeoutMs: 8000, maxTokens: 600, temperature: 0.2 },
  TASK_SUGGEST: { provider: "longcat", model: "LongCat-2.0", timeoutMs: 30000, maxTokens: 2000, temperature: 0.6, fallback: "openai" },
  TASK_DEDUPE: { provider: "longcat", model: "LongCat-2.0", timeoutMs: 20000, maxTokens: 1500, temperature: 0.3, fallback: "openai" },
  TASK_IMPROVE: { provider: "longcat", model: "LongCat-2.0", timeoutMs: 20000, maxTokens: 1200, temperature: 0.5, fallback: "openai" },
  PROJECT_IMPORT_FILE: { provider: "longcat", model: "LongCat-2.0", timeoutMs: 60000, maxTokens: 3000, temperature: 0.4 },
  PROJECT_IMPORT_SYNTHESIS: { provider: "longcat", model: "LongCat-2.0", timeoutMs: 120000, maxTokens: 4000, temperature: 0.5, fallback: "openai" },
  PROJECT_BRIEF: { provider: "longcat", model: "LongCat-2.0", timeoutMs: 30000, maxTokens: 2500, temperature: 0.5, fallback: "openai" },
  WEEKLY_PLAN_ASSIST: { provider: "longcat", model: "LongCat-2.0", timeoutMs: 60000, maxTokens: 3000, temperature: 0.6, fallback: "openai" },
  DAY_CLOSE_ASSIST: { provider: "longcat", model: "LongCat-2.0", timeoutMs: 20000, maxTokens: 1000, temperature: 0.5, fallback: "openai" },
  ADMIN_DAILY_BRIEF: { provider: "longcat", model: "LongCat-2.0", timeoutMs: 20000, maxTokens: 1500, temperature: 0.4, fallback: "openai" },
  QA_CHECKLIST: { provider: "longcat", model: "LongCat-2.0", timeoutMs: 30000, maxTokens: 1500, temperature: 0.4, fallback: "openai" },
  ESCALATION_REMINDER: { provider: "longcat", model: "LongCat-2.0", timeoutMs: 10000, maxTokens: 200, temperature: 0.5, fallback: "openai" },
  ESCALATION_BRIEF: { provider: "longcat", model: "LongCat-2.0", timeoutMs: 15000, maxTokens: 400, temperature: 0.4, fallback: "openai" },
  TASK_RESCUE: { provider: "longcat", model: "LongCat-2.0", timeoutMs: 15000, maxTokens: 500, temperature: 0.5, fallback: "openai" },
  KNOWLEDGE_SYNC: { provider: "longcat", model: "LongCat-2.0", timeoutMs: 90000, maxTokens: 3000, temperature: 0.3, thinking: false, fallback: "openai" },
};

interface AiRouterConfig {
  openai?: OpenAiProvider;
  longcat?: LongCatProvider;
  google?: AiProvider;
  grok?: AiProvider;
  groq?: AiProvider;
  onFallback?: (task: AiTask, from: string, to: string, reason: string) => void;
}

export class AiRouter implements AiExecutor {
  private openai?: AiProvider;
  private longcat?: AiProvider;
  private google?: AiProvider;
  private grok?: AiProvider;
  private groq?: AiProvider;
  private onFallback?: (task: AiTask, from: string, to: string, reason: string) => void;

  constructor(config: AiRouterConfig) {
    this.openai = config.openai;
    this.longcat = config.longcat;
    this.google = config.google;
    this.grok = config.grok;
    this.groq = config.groq;
    this.onFallback = config.onFallback;
  }

  getTaskRoute(task: AiTask): TaskRoute {
    return ROUTING_TABLE[task];
  }

  async generateText(task: AiTask, prompt: string): Promise<AiProviderResult & { task: AiTask }> {
    const route = ROUTING_TABLE[task];

    try {
      // Resolve the primary inside the try so an unregistered primary can fall
      // back instead of failing before fallback handling.
      const provider = this.getProvider(route.provider);
      const result = await provider.generateText(prompt, {
        temperature: route.temperature,
        maxTokens: route.maxTokens,
        timeoutMs: route.timeoutMs,
        thinking: route.thinking,
      });
      return { ...result, task };
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      if (route.fallback && this.hasProvider(route.fallback)) {
        const fallbackProvider = this.getProvider(route.fallback);
        this.onFallback?.(task, route.provider, route.fallback, reason);
        const result = await fallbackProvider.generateText(prompt, {
          temperature: route.temperature,
          maxTokens: route.maxTokens,
          timeoutMs: route.timeoutMs * 1.5,
          thinking: route.thinking,
        });
        return { ...result, task };
      }
      throw error;
    }
  }

  async generateStructured<T>(
    task: AiTask,
    prompt: string,
  ): Promise<AiProviderStructuredResult<T> & { task: AiTask }> {
    const route = ROUTING_TABLE[task];

    try {
      const provider = this.getProvider(route.provider);
      const result = await provider.generateStructured<T>(prompt, {
        temperature: route.temperature,
        maxTokens: route.maxTokens,
        timeoutMs: route.timeoutMs,
        thinking: route.thinking,
      });
      return { ...result, task };
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      if (route.fallback && this.hasProvider(route.fallback)) {
        const fallbackProvider = this.getProvider(route.fallback);
        this.onFallback?.(task, route.provider, route.fallback, reason);
        const result = await fallbackProvider.generateStructured<T>(prompt, {
          temperature: route.temperature,
          maxTokens: route.maxTokens,
          timeoutMs: route.timeoutMs * 1.5,
          thinking: route.thinking,
        });
        return { ...result, task };
      }
      throw error;
    }
  }

  private hasProvider(name: SupportedProviderId): boolean {
    if (name === "openai") return Boolean(this.openai);
    if (name === "longcat") return Boolean(this.longcat);
    if (name === "google") return Boolean(this.google);
    if (name === "grok") return Boolean(this.grok);
    return Boolean(this.groq);
  }

  private getProvider(name: SupportedProviderId): AiProvider {
    if (name === "openai" && this.openai) return this.openai;
    if (name === "longcat" && this.longcat) return this.longcat;
    if (name === "google" && this.google) return this.google;
    if (name === "grok" && this.grok) return this.grok;
    if (name === "groq" && this.groq) return this.groq;
    throw new Error(`AI provider "${name}" is not configured`);
  }
}
