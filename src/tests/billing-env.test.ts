import { afterEach, describe, it, expect, vi } from "vitest";
import { getEnv, resetEnvCache } from "@/lib/env";
describe("billing environment validation", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    resetEnvCache();
  });
  it("allows mock billing without Stripe secrets", () => {
    vi.stubEnv("BILLING_PROVIDER", "mock");
    resetEnvCache();
    expect(getEnv().BILLING_PROVIDER).toBe("mock");
  });
  it("rejects real Stripe with mock data", () => {
    vi.stubEnv("BILLING_PROVIDER", "stripe");
    vi.stubEnv("APP_DATA_MODE", "mock");
    resetEnvCache();
    expect(() => getEnv()).toThrow("postgres");
  });
  it("rejects real Stripe with mock auth", () => {
    vi.stubEnv("BILLING_PROVIDER", "stripe");
    vi.stubEnv("APP_DATA_MODE", "postgres");
    vi.stubEnv("AUTH_PROVIDER", "mock");
    resetEnvCache();
    expect(() => getEnv()).toThrow("verified");
  });
  it.each(["rk_test_example", "sk_test_example"])(
    "accepts sandbox server key %s",
    (key) => {
      for (const [name, value] of Object.entries({
        BILLING_PROVIDER: "stripe",
        APP_DATA_MODE: "postgres",
        AUTH_PROVIDER: "neon",
        BILLING_BASE_URL: "http://localhost:3000",
        STRIPE_SECRET_KEY: key,
        STRIPE_WEBHOOK_SECRET: "whsec_example",
        STRIPE_PRICE_STARTER: "price_starter",
        STRIPE_PRICE_GROWTH: "price_growth",
        STRIPE_PRICE_SCALE: "price_scale",
        STRIPE_PORTAL_CONFIGURATION: "bpc_example",
      }))
        vi.stubEnv(name, value);
      resetEnvCache();
      expect(getEnv().STRIPE_SECRET_KEY).toBe(key);
    },
  );
  it.each(["rk_live_example", "sk_live_example"])(
    "rejects live key on localhost %s",
    (key) => {
      for (const [name, value] of Object.entries({
        BILLING_PROVIDER: "stripe",
        APP_DATA_MODE: "postgres",
        AUTH_PROVIDER: "neon",
        BILLING_BASE_URL: "http://localhost:3000",
        STRIPE_SECRET_KEY: key,
        STRIPE_WEBHOOK_SECRET: "whsec_example",
        STRIPE_PRICE_STARTER: "price_starter",
        STRIPE_PRICE_GROWTH: "price_growth",
        STRIPE_PRICE_SCALE: "price_scale",
        STRIPE_PORTAL_CONFIGURATION: "bpc_example",
      }))
        vi.stubEnv(name, value);
      resetEnvCache();
      expect(() => getEnv()).toThrow("test key");
    },
  );
  it("rejects missing Price IDs and credentials", () => {
    vi.stubEnv("BILLING_PROVIDER", "stripe");
    vi.stubEnv("APP_DATA_MODE", "postgres");
    vi.stubEnv("AUTH_PROVIDER", "neon");
    vi.stubEnv("STRIPE_SECRET_KEY", "");
    resetEnvCache();
    expect(() => getEnv()).toThrow("STRIPE_SECRET_KEY");
  });
});
