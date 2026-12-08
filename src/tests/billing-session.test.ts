import { beforeEach, afterEach, describe, it, expect, vi } from "vitest";
import { resetEnvCache } from "@/lib/env";
import { verifiedSessionIdentity } from "@/lib/auth/verified-session";
describe("verified billing session", () => {
  beforeEach(() => {
    vi.stubEnv("AUTH_PROVIDER", "neon");
    vi.stubEnv("BILLING_PROVIDER", "mock");
    vi.stubEnv("NEON_AUTH_BASE_URL", "https://auth.example.test");
    resetEnvCache();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    resetEnvCache();
  });
  it("rejects forged mock cookies in real auth mode", async () =>
    expect(await verifiedSessionIdentity("mock-owner")).toBeNull());
  it("rejects unsigned identity without provider token", async () =>
    expect(
      await verifiedSessionIdentity(
        Buffer.from(JSON.stringify({ user: { id: "victim" } })).toString(
          "base64",
        ),
      ),
    ).toBeNull());
  it("uses provider identity instead of browser identity", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          user: { id: "real", email: "real@example.test" },
          session: {
            expiresAt: new Date(Date.now() + 3600000).toISOString(),
          },
        }),
      }),
    );
    const user = await verifiedSessionIdentity(
      Buffer.from(
        JSON.stringify({ token: "valid", user: { id: "victim" } }),
      ).toString("base64"),
    );
    expect(user?.id).toBe("real");
  });
  it("fails closed on expired provider session", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          user: { id: "real" },
          session: { expiresAt: "2020-01-01" },
        }),
      }),
    );
    expect(
      await verifiedSessionIdentity(
        Buffer.from(JSON.stringify({ token: "old" })).toString("base64"),
      ),
    ).toBeNull();
  });
});
