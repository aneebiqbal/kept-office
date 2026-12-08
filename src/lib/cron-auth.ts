import { timingSafeEqual } from "node:crypto";

/**
 * Shared authentication for scheduler-triggered endpoints.
 *
 * Vercel Cron invokes the configured path with an `Authorization: Bearer
 * <CRON_SECRET>` header. Verification is constant-time and fails closed when
 * the secret is not configured.
 */
export function cronSecretConfigured(): boolean {
  return (process.env.CRON_SECRET ?? "").length > 0;
}

export function hasValidCronSecret(request: Request): boolean {
  const secret = process.env.CRON_SECRET ?? "";
  if (!secret) return false;
  const header = request.headers.get("authorization") ?? "";
  const expected = Buffer.from(`Bearer ${secret}`);
  const received = Buffer.from(header);
  return expected.length === received.length && timingSafeEqual(expected, received);
}
