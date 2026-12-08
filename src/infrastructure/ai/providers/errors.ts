/**
 * Consistent AI provider error classification.
 *
 * Fallback/retry decisions are driven by `kind`, not by parsing provider error
 * text. `fallbackEligible` is reserved for transient failures: rate limits,
 * timeouts, network errors and temporary server errors. Invalid credentials,
 * malformed requests and unsupported capabilities never fall back.
 */
export type AiProviderErrorKind =
  | "invalid_credentials"
  | "rate_limit"
  | "timeout"
  | "server_error"
  | "network"
  | "bad_request"
  | "unsupported"
  | "unknown";

export interface AiProviderErrorOptions {
  kind: AiProviderErrorKind;
  status?: number | null;
  fallbackEligible?: boolean;
  retryable?: boolean;
  /** Milliseconds requested by the provider via `Retry-After`. */
  retryAfterMs?: number | null;
  cause?: unknown;
}

export class AiProviderError extends Error {
  readonly kind: AiProviderErrorKind;
  readonly status: number | null;
  readonly fallbackEligible: boolean;
  readonly retryable: boolean;
  readonly retryAfterMs: number | null;

  constructor(message: string, options: AiProviderErrorOptions) {
    super(message, { cause: options.cause });
    this.name = "AiProviderError";
    this.kind = options.kind;
    this.status = options.status ?? null;
    this.fallbackEligible = options.fallbackEligible ?? false;
    this.retryable = options.retryable ?? false;
    this.retryAfterMs = options.retryAfterMs ?? null;
  }
}

/**
 * Redact anything that looks like a credential from provider diagnostics before
 * the message is stored or shown to a user.
 */
export function sanitiseProviderMessage(message: string): string {
  return message
    .replace(/sk-[A-Za-z0-9_\-]+/g, "sk-***")
    .replace(/xai-[A-Za-z0-9_\-]+/g, "xai-***")
    .replace(/Bearer\s+[A-Za-z0-9_\-.]+/g, "Bearer ***")
    .replace(/key=[A-Za-z0-9_\-.]+/g, "key=***")
    .slice(0, 300);
}

/** Parse a `Retry-After` header (seconds or HTTP date) into milliseconds. */
export function parseRetryAfter(header: string | null): number | null {
  if (!header) return null;
  const seconds = Number(header.trim());
  if (Number.isFinite(seconds) && seconds >= 0) return Math.min(seconds * 1000, 60_000);
  const date = Date.parse(header);
  if (!Number.isNaN(date)) return Math.min(Math.max(date - Date.now(), 0), 60_000);
  return null;
}

function isTimeoutError(error: unknown): boolean {
  if (error instanceof DOMException && error.name === "AbortError") return true;
  if (error instanceof Error) {
    return /abort|timeout|timed out|deadline exceeded/i.test(error.message);
  }
  return false;
}

export function classifyProviderError(
  status: number | null | undefined,
  message: string,
  cause?: unknown,
  retryAfterMs?: number | null,
): AiProviderError {
  if (status === 401) {
    return new AiProviderError("Invalid API key (401)", {
      kind: "invalid_credentials",
      status,
      cause,
    });
  }
  if (status === 403) {
    return new AiProviderError("Insufficient permissions or quota (403)", {
      kind: "invalid_credentials",
      status,
      cause,
    });
  }
  if (status === 400 || status === 422) {
    return new AiProviderError(
      `Invalid request (${status}): ${sanitiseProviderMessage(message)}`,
      { kind: "bad_request", status, cause },
    );
  }
  if (status === 404) {
    return new AiProviderError(
      `Model not found or unavailable (404): ${sanitiseProviderMessage(message)}`,
      { kind: "unsupported", status, cause },
    );
  }
  if (status === 408) {
    return new AiProviderError("AI provider request timed out", {
      kind: "timeout",
      status,
      fallbackEligible: true,
      retryable: true,
      retryAfterMs: retryAfterMs ?? null,
      cause,
    });
  }
  if (status === 429) {
    return new AiProviderError("Rate limit exceeded (429)", {
      kind: "rate_limit",
      status,
      fallbackEligible: true,
      retryable: true,
      retryAfterMs: retryAfterMs ?? null,
      cause,
    });
  }
  if (status !== null && status !== undefined && status >= 500) {
    return new AiProviderError(`Provider server error (${status})`, {
      kind: "server_error",
      status,
      fallbackEligible: true,
      retryable: true,
      cause,
    });
  }
  if (status === null || status === undefined) {
    if (isTimeoutError(cause)) {
      return new AiProviderError("AI provider request timed out", {
        kind: "timeout",
        fallbackEligible: true,
        retryable: true,
        cause,
      });
    }
    if (/fetch failed|network|ENOTFOUND|ECONNREFUSED|EAI_AGAIN|socket/i.test(message)) {
      return new AiProviderError(`AI provider network error: ${message}`, {
        kind: "network",
        fallbackEligible: true,
        retryable: true,
        cause,
      });
    }
  }
  return new AiProviderError(message || "AI provider request failed", {
    kind: "unknown",
    status,
    cause,
  });
}

/** Wrap an unknown thrown value as an `AiProviderError`. */
export function toProviderError(error: unknown): AiProviderError {
  if (error instanceof AiProviderError) return error;
  return classifyProviderError(
    null,
    error instanceof Error ? error.message : String(error),
    error,
  );
}
