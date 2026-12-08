import { createSign } from "node:crypto";
import { GitHubError } from "./errors";

function base64url(value: string | Buffer): string {
  return Buffer.from(value)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

export interface AppJwtOptions {
  appId: string;
  privateKey: string;
  /** Injection point for tests; defaults to `Date.now()`. */
  now?: Date;
}

/**
 * Create a GitHub App JSON Web Token (RS256).
 *
 * GitHub requires `iat` slightly in the past (clock drift) and a short `exp`.
 * The private key never leaves this function and is never logged.
 */
export function createGitHubAppJwt(options: AppJwtOptions): string {
  const now = options.now ?? new Date();
  const issuedAt = Math.floor(now.getTime() / 1000) - 30;
  const expiresAt = issuedAt + 10 * 60;

  const header = { alg: "RS256", typ: "JWT" };
  const payload = { iat: issuedAt, exp: expiresAt, iss: options.appId };
  const unsigned = `${base64url(JSON.stringify(header))}.${base64url(
    JSON.stringify(payload),
  )}`;

  try {
    const signer = createSign("RSA-SHA256");
    signer.update(unsigned);
    signer.end();
    const signature = signer.sign(options.privateKey);
    return `${unsigned}.${base64url(signature)}`;
  } catch (error) {
    throw new GitHubError(
      "not_configured",
      `Unable to sign the GitHub App JWT: ${
        error instanceof Error ? error.message : "unknown error"
      }`,
    );
  }
}
