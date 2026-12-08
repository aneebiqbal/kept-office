import { createGitHubAppJwt } from "./jwt";
import type { GitHubAppConfig } from "./config";
import { GitHubError, mapStatusToKind, retryAfterFrom } from "./errors";

interface CachedToken {
  token: string;
  /** epoch milliseconds */
  expiresAt: number;
}

/**
 * In-memory installation-token cache.
 *
 * GitHub installation tokens are valid for one hour. They are never written to
 * the database or logs. The cache is process-local, which is acceptable because
 * a token is cheap to mint and the worst case is an extra API call.
 */
export class GitHubInstallationTokenCache {
  private readonly tokens = new Map<string, CachedToken>();

  constructor(
    private readonly config: GitHubAppConfig,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  async getToken(installationId: string | number): Promise<string> {
    const key = String(installationId);
    const cached = this.tokens.get(key);
    const now = Date.now();
    // Refresh 5 minutes early to avoid using a token that expires mid-request.
    if (cached && cached.expiresAt - 5 * 60 * 1000 > now) {
      return cached.token;
    }

    const jwt = createGitHubAppJwt({
      appId: this.config.appId,
      privateKey: this.config.privateKey,
    });

    const response = await this.fetchImpl(
      `https://api.github.com/app/installations/${encodeURIComponent(key)}/access_tokens`,
      {
        method: "POST",
        headers: {
          Accept: "application/vnd.github+json",
          Authorization: `Bearer ${jwt}`,
          "X-GitHub-Api-Version": "2022-11-28",
          "Content-Type": "application/json",
        },
        body: "{}",
      },
    );

    if (!response.ok) {
      throw new GitHubError(
        mapStatusToKind(response.status),
        `GitHub installation token request failed (${response.status}).`,
        { status: response.status, retryAfterMs: retryAfterFrom(response) },
      );
    }

    const data = (await response.json().catch(() => null)) as
      | { token?: string; expires_at?: string }
      | null;
    if (!data?.token || !data.expires_at) {
      throw new GitHubError("invalid_response", "GitHub returned an invalid installation token payload.");
    }

    const expiresAt = new Date(data.expires_at).getTime();
    if (!Number.isFinite(expiresAt)) {
      throw new GitHubError("invalid_response", "GitHub returned an invalid token expiry.");
    }

    this.tokens.set(key, { token: data.token, expiresAt });
    return data.token;
  }

  /** Drop a cached token (e.g. after a 401). */
  invalidate(installationId: string | number): void {
    this.tokens.delete(String(installationId));
  }
}
