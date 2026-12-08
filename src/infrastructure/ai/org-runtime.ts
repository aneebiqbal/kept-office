import type {
  AiProvider,
  AiProviderResult,
  AiProviderStructuredResult,
  GenerateTextOptions,
} from "./provider";
import type { AiExecutor, AiTask, TaskRoute } from "./router";
import { getAiTaskRoute } from "./router";
import { getProviderDescriptor } from "./providers/registry";
import type { ProviderConfig, SupportedProviderId } from "./providers/types";
import { toProviderError } from "./providers/errors";
import { decryptCredential } from "./credentials";
import type { OrganizationAiRepository } from "@/infrastructure/repositories/contracts/organization-ai";
import type { OrganizationAiProvider } from "@/domain/organization/organization-ai";
import type { EventRepository } from "@/infrastructure/repositories/contracts/event";

interface ResolvedProvider {
  providerId: SupportedProviderId;
  model: string;
  provider: AiProvider;
  config: ProviderConfig;
}

interface ResolvedOrgChain {
  primary: ResolvedProvider;
  fallbacks: ResolvedProvider[];
}

export interface OrganizationAiRuntimeOptions {
  orgId: string;
  repository: OrganizationAiRepository;
  /** Optional telemetry sink. */
  events?: EventRepository;
}

/**
 * Raised when an organisation has no usable AI configuration. The message is
 * safe to show to users and tells them what an administrator must do.
 */
export class AiConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AiConfigurationError";
  }
}

const NOT_CONFIGURED_MESSAGE =
  "AI is not configured for this organisation. Ask an organisation administrator to connect an AI provider in Settings → AI providers.";

const MAX_ATTEMPTS_PER_PROVIDER = 2;
const BASE_BACKOFF_MS = 150;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Organisation-aware AI executor. This is the single AI execution path in Kept:
 * every feature resolves its provider and model through the organisation's saved
 * routing, decrypting credentials only for the duration of the request.
 *
 * There is no environment fallback. An organisation without a usable routing
 * configuration raises {@link AiConfigurationError} instead of silently using
 * platform credentials or mock output.
 *
 * Fallback is limited to transient failures (network, timeout, 408, 429, 5xx).
 * Invalid credentials, malformed requests and unsupported models/capabilities
 * fail fast and are never used to mutate the saved configuration.
 */
export class OrganizationAiRuntime implements AiExecutor {
  private chain: ResolvedOrgChain | undefined;

  constructor(private options: OrganizationAiRuntimeOptions) {}

  async generateText(task: AiTask, prompt: string): Promise<AiProviderResult & { task: AiTask }> {
    return this.runWithFallback(
      task,
      (provider, options) => provider.generateText(prompt, options),
    );
  }

  async generateStructured<T>(
    task: AiTask,
    prompt: string,
  ): Promise<AiProviderStructuredResult<T> & { task: AiTask }> {
    return this.runWithFallback(
      task,
      (provider, options) => provider.generateStructured<T>(prompt, options),
    );
  }

  private async runWithFallback<T extends { inputTokens: number; outputTokens: number }>(
    task: AiTask,
    call: (provider: AiProvider, options: GenerateTextOptions) => Promise<T>,
  ): Promise<T & { task: AiTask }> {
    const route = getAiTaskRoute(task);
    const chain = await this.resolveChain();
    const attempts = [chain.primary, ...chain.fallbacks];
    let lastError: unknown;

    for (let index = 0; index < attempts.length; index += 1) {
      const attempt = attempts[index];
      const outcome = await this.tryAttemptWithRetry(attempt, route, call);

      if (outcome.ok) {
        await this.record(task, attempt, outcome.value, "ok", null, index === 0 ? null : chain.primary.providerId);
        return { ...outcome.value, task };
      }

      lastError = outcome.error;
      const error = toProviderError(outcome.error);
      await this.record(task, attempt, null, "error", error.kind, index === 0 ? null : attempts[index - 1].providerId);
      if (!error.fallbackEligible) break;
    }

    throw toProviderError(lastError);
  }

  private async tryAttemptWithRetry<T>(
    attempt: ResolvedProvider,
    route: TaskRoute,
    call: (provider: AiProvider, options: GenerateTextOptions) => Promise<T>,
  ): Promise<{ ok: true; value: T; latencyMs: number } | { ok: false; error: unknown }> {
    let lastError: unknown;
    const started = Date.now();

    for (let attemptNumber = 0; attemptNumber < MAX_ATTEMPTS_PER_PROVIDER; attemptNumber += 1) {
      try {
        const value = await call(attempt.provider, {
          temperature: route.temperature,
          maxTokens: route.maxTokens,
          timeoutMs: route.timeoutMs,
          thinking: route.thinking,
        });
        return { ok: true, value, latencyMs: Date.now() - started };
      } catch (error) {
        lastError = error;
        const classified = toProviderError(error);
        if (!classified.retryable || attemptNumber === MAX_ATTEMPTS_PER_PROVIDER - 1) break;
        await sleep(classified.retryAfterMs ?? BASE_BACKOFF_MS * Math.pow(2, attemptNumber));
      }
    }

    return { ok: false, error: lastError };
  }

  private async resolveChain(): Promise<ResolvedOrgChain> {
    if (this.chain !== undefined) return this.chain;

    const routing = await this.options.repository.getRouting(this.options.orgId);
    if (!routing || !routing.enabled) {
      throw new AiConfigurationError(NOT_CONFIGURED_MESSAGE);
    }

    const primary = await this.options.repository.getProviderById(routing.primaryProviderId);
    if (!primary || primary.orgId !== this.options.orgId || !primary.isActive) {
      throw new AiConfigurationError(
        "The organisation's primary AI provider is not connected. Ask an administrator to review Settings → AI providers.",
      );
    }
    const primaryResolved = this.toResolved(primary, routing.primaryModel);
    if (!primaryResolved) {
      throw new AiConfigurationError(
        "The organisation's primary AI provider is invalid or its credentials could not be read. Ask an administrator to reconnect it in Settings → AI providers.",
      );
    }

    const fallbacks: ResolvedProvider[] = [];
    for (const fallback of routing.fallbacks) {
      const provider = await this.options.repository.getProviderById(fallback.providerId);
      if (!provider || provider.orgId !== this.options.orgId || !provider.isActive) {
        throw new AiConfigurationError(
          "A configured fallback AI provider is not connected. Ask an administrator to review Settings → AI providers.",
        );
      }
      const resolved = this.toResolved(provider, fallback.model);
      if (!resolved) {
        throw new AiConfigurationError(
          "A configured fallback AI provider is invalid or its credentials could not be read. Ask an administrator to reconnect it in Settings → AI providers.",
        );
      }
      fallbacks.push(resolved);
    }

    this.chain = { primary: primaryResolved, fallbacks };
    return this.chain;
  }

  private toResolved(provider: OrganizationAiProvider, model: string): ResolvedProvider | null {
    const descriptor = getProviderDescriptor(provider.provider);
    if (!descriptor) return null;
    try {
      const secrets = JSON.parse(
        decryptCredential(provider.credentialsEncrypted, {
          orgId: provider.orgId,
          provider: provider.provider,
        }),
      ) as Record<string, string>;

      const config: ProviderConfig = {
        apiKey: secrets.apiKey ?? "",
        baseUrl: typeof provider.providerConfig.baseUrl === "string" ? provider.providerConfig.baseUrl : undefined,
        model,
        region: typeof provider.providerConfig.region === "string" ? provider.providerConfig.region : undefined,
        projectId: typeof provider.providerConfig.projectId === "string" ? provider.providerConfig.projectId : undefined,
      };

      return { providerId: descriptor.id, model, provider: descriptor.create(config), config };
    } catch {
      // A connection with missing/invalid credentials is skipped, never fatal.
      return null;
    }
  }

  private async record(
    task: AiTask,
    attempt: ResolvedProvider,
    value: { inputTokens?: number; outputTokens?: number; text?: unknown; data?: unknown } | null,
    status: "ok" | "error",
    errorType: string | null,
    fallbackFrom: string | null,
  ): Promise<void> {
    if (!this.options.events) return;
    try {
      await this.options.events.createAiRun({
        orgId: this.options.orgId,
        runType: "ai-provider-call",
        projectId: null,
        promptVersion: task,
        model: `${attempt.providerId}:${attempt.model}`,
        contextSources: [],
        output: value ? (typeof value.text === "string" ? value.text : JSON.stringify(value.data ?? "")) : "",
        tokensIn: value?.inputTokens ?? null,
        tokensOut: value?.outputTokens ?? null,
        provider: attempt.providerId,
        fallbackFrom,
        status,
        errorType,
      });
    } catch {
      // Telemetry must never break an AI call.
    }
  }
}
