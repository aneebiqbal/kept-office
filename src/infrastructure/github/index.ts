import { readGitHubAppConfig } from "./config";
import { GitHubInstallationTokenCache } from "./token-cache";
import { GitHubAppClient } from "./client";

let cachedClient: GitHubAppClient | null = null;

/**
 * Process-wide GitHub App client. Built lazily so the webhook route (which does
 * not need the private key) can operate even when installation tokens are not
 * configured. Methods that call GitHub throw a clear configuration error when
 * GITHUB_PRIVATE_KEY is missing.
 */
export function getGitHubClient(): GitHubAppClient {
  if (!cachedClient) {
    const config = readGitHubAppConfig();
    const tokens = new GitHubInstallationTokenCache(config);
    cachedClient = new GitHubAppClient((installationId) => tokens.getToken(installationId));
  }
  return cachedClient;
}

export { GitHubAppClient } from "./client";
export { GitHubError } from "./errors";
