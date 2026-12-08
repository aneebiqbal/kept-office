/**
 * GitHub App integration errors.
 *
 * Errors are safe to log: they never include tokens, private keys or raw
 * authorization headers. `retryAfterMs` is populated from GitHub's
 * `Retry-After` / rate-limit reset headers so callers can back off.
 */
export type GitHubErrorKind =
  | "not_configured"
  | "network"
  | "rate_limited"
  | "unauthorized"
  | "not_found"
  | "forbidden"
  | "invalid_response";

export class GitHubError extends Error {
  readonly kind: GitHubErrorKind;
  readonly status: number | null;
  readonly retryAfterMs: number | null;

  constructor(
    kind: GitHubErrorKind,
    message: string,
    options: { status?: number | null; retryAfterMs?: number | null } = {},
  ) {
    super(message);
    this.name = "GitHubError";
    this.kind = kind;
    this.status = options.status ?? null;
    this.retryAfterMs = options.retryAfterMs ?? null;
  }
}

export function isRetryable(error: unknown): boolean {
  if (!(error instanceof GitHubError)) return false;
  return (
    error.kind === "network" ||
    error.kind === "rate_limited" ||
    (error.status !== null && error.status >= 500)
  );
}

export function mapStatusToKind(status: number): GitHubErrorKind {
  if (status === 401) return "unauthorized";
  if (status === 403) return "forbidden";
  if (status === 404) return "not_found";
  if (status === 429) return "rate_limited";
  if (status >= 500) return "network";
  return "invalid_response";
}

/** Parse a `Retry-After` header (seconds or HTTP date) into milliseconds. */
export function retryAfterFrom(response: Response): number | null {
  const header = response.headers.get("retry-after");
  if (!header) return null;
  const seconds = Number(header);
  if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000);
  const date = new Date(header).getTime();
  return Number.isFinite(date) ? Math.max(0, date - Date.now()) : null;
}

/** Milliseconds until the GitHub rate limit resets, when currently exhausted. */
export function rateLimitResetMs(response: Response): number | null {
  const remaining = response.headers.get("x-ratelimit-remaining");
  const reset = response.headers.get("x-ratelimit-reset");
  if (remaining === "0" && reset) {
    const resetMs = Number(reset) * 1000;
    if (Number.isFinite(resetMs)) return Math.max(0, resetMs - Date.now());
  }
  return null;
}
