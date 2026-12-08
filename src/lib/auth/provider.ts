import { getEnv } from "@/lib/env";

export type AuthProvider = "mock" | "neon";

/**
 * Selected authentication provider.
 *
 * Always read provider settings through getEnv() — never infer the provider
 * from the presence of a provider URL. getEnv() blanks Neon Auth configuration
 * when mock mode is selected, so a stray production URL cannot be used.
 */
export function getAuthProvider(): AuthProvider {
  return getEnv().AUTH_PROVIDER;
}

export function isMockAuth(): boolean {
  return getAuthProvider() === "mock";
}

export function isNeonAuth(): boolean {
  return getAuthProvider() === "neon";
}

/**
 * Mock authentication is a development/QA convenience and must never be
 * honoured in production. QA runs a production build, so it explicitly opts
 * in with the same development-database marker used by the schema scripts.
 */
export function isMockAuthAllowed(): boolean {
  return (
    process.env.NODE_ENV !== "production" ||
    process.env.ALLOW_DEV_DB === "1"
  );
}

/**
 * Base URL for Neon Auth, or null when Neon Auth must not be used.
 *
 * - Mock mode: always null (never falls back to Neon).
 * - Neon mode without configuration: null, so callers fail safely.
 */
export function neonAuthBase(): string | null {
  if (!isNeonAuth()) return null;
  const base = getEnv().NEON_AUTH_BASE_URL;
  if (!base) return null;
  const normalized = base.replace(/\/+$/, "");
  return normalized || null;
}
