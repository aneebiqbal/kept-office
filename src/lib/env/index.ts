import { z } from "zod";

const envSchema = z.object({
  APP_DATA_MODE: z.enum(["mock", "postgres"]).default("mock"),
  AUTH_PROVIDER: z.enum(["mock", "neon"]).default("mock"),
  /**
   * Explicit development/test-only AI mode. When "true", AI features return
   * deterministic mock responses without reading organisation configuration.
   * It is never a production fallback: with the default ("false"), AI requests
   * only run through organisation-managed providers.
   */
  AI_MOCK_MODE: z.enum(["true", "false"]).default("false"),
  BILLING_PROVIDER: z.enum(["mock", "stripe"]).default("mock"),
  BILLING_BASE_URL: z.string().url().optional().or(z.literal("")),
  STRIPE_SECRET_KEY: z.string().optional(),
  STRIPE_WEBHOOK_SECRET: z.string().optional(),
  STRIPE_PRICE_STARTER: z.string().optional(),
  STRIPE_PRICE_GROWTH: z.string().optional(),
  STRIPE_PRICE_SCALE: z.string().optional(),
  STRIPE_PORTAL_CONFIGURATION: z.string().optional(),
  DATABASE_URL: z.string().optional(),
  DATABASE_URL_UNPOOLED: z.string().optional(),
  NEON_AUTH_BASE_URL: z.string().optional(),
  NEON_AUTH_JWKS_URL: z.string().optional(),
  // Platform master key (base64, 32 bytes) for encrypting org AI credentials.
  // This is infrastructure, not provider configuration.
  AI_CREDENTIAL_ENCRYPTION_KEY: z.string().optional(),
  GITHUB_APP_ID: z.string().optional(),
  GITHUB_APP_SLUG: z.string().optional(),
  GITHUB_PRIVATE_KEY: z.string().optional(),
  GITHUB_WEBHOOK_SECRET: z.string().optional(),
  NEON_STORAGE_URL: z.string().optional(),
  NEXT_PUBLIC_SITE_URL: z.string().optional(),
  NEXT_PUBLIC_AUTH_PROVIDER: z.string().optional(),
  NEXT_PUBLIC_NEON_AUTH_BASE_URL: z.string().optional(),
  EMAIL_PROVIDER: z.literal("neon").default("neon"),
  NEON_INVITATION_EMAILS_ENABLED: z.enum(["true", "false"]).optional(),
});

export type AppEnv = z.infer<typeof envSchema>;

let cached: AppEnv | null = null;

export function getEnv(): AppEnv {
  if (cached) return cached;
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    throw new Error(`Invalid environment: ${parsed.error.message}`);
  }
  if (parsed.data.BILLING_PROVIDER === "stripe") {
    const e = parsed.data;
    if (e.APP_DATA_MODE !== "postgres" || e.AUTH_PROVIDER === "mock")
      throw new Error(
        "Stripe requires postgres data and verified authentication",
      );
    if (!/^(sk|rk)_(test|live)_[A-Za-z0-9]+$/.test(e.STRIPE_SECRET_KEY ?? ""))
      throw new Error("Invalid billing configuration: STRIPE_SECRET_KEY");
    for (const [key, prefix] of Object.entries({
      STRIPE_WEBHOOK_SECRET: "whsec_",
      STRIPE_PRICE_STARTER: "price_",
      STRIPE_PRICE_GROWTH: "price_",
      STRIPE_PRICE_SCALE: "price_",
      STRIPE_PORTAL_CONFIGURATION: "bpc_",
    })) {
      if (!String(e[key as keyof typeof e] ?? "").startsWith(prefix))
        throw new Error(`Invalid billing configuration: ${key}`);
    }
    if (
      !e.BILLING_BASE_URL ||
      (process.env.NODE_ENV === "production" &&
        !e.BILLING_BASE_URL.startsWith("https://"))
    )
      throw new Error("BILLING_BASE_URL is required (HTTPS in production)");
    if (
      e.BILLING_BASE_URL &&
      ["localhost", "127.0.0.1", "[::1]"].includes(
        new URL(e.BILLING_BASE_URL).hostname,
      ) &&
      !/^(sk|rk)_test_/.test(e.STRIPE_SECRET_KEY ?? "")
    )
      throw new Error("Use a Stripe test key in the local environment");
    if (
      new Set([
        e.STRIPE_PRICE_STARTER,
        e.STRIPE_PRICE_GROWTH,
        e.STRIPE_PRICE_SCALE,
      ]).size !== 3
    )
      throw new Error("Billing Price IDs must be distinct");
  }

  // Provider isolation: mock mode must never expose Neon Auth configuration.
  // Routes read provider settings through getEnv(), so a stray production
  // NEON_AUTH_* value in an env file cannot be used while AUTH_PROVIDER=mock.
  // There is no fallback to Neon — mock means mock only.
  if (parsed.data.AUTH_PROVIDER !== "neon") {
    parsed.data.NEON_AUTH_BASE_URL = undefined;
    parsed.data.NEON_AUTH_JWKS_URL = undefined;
    parsed.data.NEXT_PUBLIC_NEON_AUTH_BASE_URL = undefined;
  }

  cached = parsed.data;
  return cached;
}

export function isMockMode(): boolean {
  return getEnv().APP_DATA_MODE === "mock";
}

export function isProduction(): boolean {
  return process.env.NODE_ENV === "production";
}

export function resetEnvCache(): void {
  cached = null;
}
