import { getEnv } from "@/lib/env";
import { GitHubError } from "./errors";

export interface GitHubAppConfig {
  appId: string;
  privateKey: string;
  webhookSecret: string;
}

/**
 * Read and validate the GitHub App platform configuration.
 *
 * These are server-only platform secrets. They are never exposed to the
 * browser and never persisted. A missing private key fails loudly rather than
 * falling back to a personal access token.
 */
export function readGitHubAppConfig(): GitHubAppConfig {
  let appId = process.env.GITHUB_APP_ID ?? "";
  let privateKey = process.env.GITHUB_PRIVATE_KEY ?? "";
  let webhookSecret = process.env.GITHUB_WEBHOOK_SECRET ?? "";

  // getEnv() is the canonical source when the whole environment is valid. Fall
  // back to direct reads so a partially-invalid env cannot mask GitHub config.
  try {
    const env = getEnv();
    appId = env.GITHUB_APP_ID ?? appId;
    privateKey = env.GITHUB_PRIVATE_KEY ?? privateKey;
    webhookSecret = env.GITHUB_WEBHOOK_SECRET ?? webhookSecret;
  } catch {
    // Keep the direct process.env values.
  }

  if (!appId) {
    throw new GitHubError("not_configured", "GITHUB_APP_ID is not configured.");
  }
  if (!privateKey.trim()) {
    throw new GitHubError(
      "not_configured",
      "GITHUB_PRIVATE_KEY is not configured. Paste the GitHub App private key (PEM) without exposing it to the client.",
    );
  }

  return {
    appId: appId.trim(),
    privateKey: normalizePrivateKey(privateKey),
    webhookSecret,
  };
}

/**
 * GitHub App private keys are downloaded as a PEM file. When stored in an
 * environment variable the newlines are frequently escaped as the two
 * characters `\` + `n`. Normalize both `\n` and `\r\n` to real newlines and
 * guarantee the PEM header/footer are present.
 */
export function normalizePrivateKey(key: string): string {
  const normalized = key
    .replace(/\r\n/g, "\n")
    .replace(/\\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  if (!normalized.includes("-----BEGIN")) {
    throw new GitHubError(
      "not_configured",
      "GITHUB_PRIVATE_KEY is not a PEM private key.",
    );
  }
  return `${normalized}\n`;
}

/** Read only the webhook secret (used by the webhook route). */
export function readGitHubWebhookSecret(): string {
  let secret = process.env.GITHUB_WEBHOOK_SECRET ?? "";
  try {
    secret = getEnv().GITHUB_WEBHOOK_SECRET ?? secret;
  } catch {
    // keep direct value
  }
  return secret;
}
