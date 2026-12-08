import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getEnv, resetEnvCache } from "@/lib/env";
beforeEach(() => {
  resetEnvCache();
  vi.stubEnv("AUTH_PROVIDER", "neon");
  vi.stubEnv("EMAIL_PROVIDER", "neon");
});
afterEach(() => {
  vi.unstubAllEnvs();
  resetEnvCache();
});
describe("Neon-only provider configuration", () => {
  it("accepts Neon authentication and invitation delivery", () => {
    expect(getEnv()).toMatchObject({
      AUTH_PROVIDER: "neon",
      EMAIL_PROVIDER: "neon",
    });
  });
  it.each(["resend", "gmail"])(
    "rejects removed email provider %s",
    (provider) => {
      vi.stubEnv("EMAIL_PROVIDER", provider);
      expect(() => getEnv()).toThrow("Invalid environment");
    },
  );
  it("rejects removed BytePlus authentication", () => {
    vi.stubEnv("AUTH_PROVIDER", "byteplus");
    expect(() => getEnv()).toThrow("Invalid environment");
  });
  it("keeps mock authentication for development", () => {
    vi.stubEnv("AUTH_PROVIDER", "mock");
    expect(getEnv().AUTH_PROVIDER).toBe("mock");
  });
});
