import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  captureNeonSessionCookie,
  neonSessionCookie,
} from "@/lib/auth/neon-session-cookie";
import { verifiedSessionIdentity } from "@/lib/auth/verified-session";
import { signMockSession } from "@/lib/auth/mock-session";
import { resetEnvCache } from "@/lib/env";
describe("Neon signed session transport", () => {
  beforeEach(() => {
    vi.stubEnv("AUTH_PROVIDER", "neon");
    vi.stubEnv("BILLING_PROVIDER", "mock");
    vi.stubEnv("NEON_AUTH_BASE_URL", "https://auth.example.test");
    vi.stubEnv("BILLING_BASE_URL", "http://localhost:3000");
    resetEnvCache();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    resetEnvCache();
  });
  it("preserves the secure signed session cookie from sign-in", () => {
    const h = new Headers();
    h.append("set-cookie", "other=value; Path=/");
    h.append(
      "set-cookie",
      "__Secure-neon-auth.session_token=opaque.signature%3D; Path=/; Secure; HttpOnly",
    );
    expect(captureNeonSessionCookie(h)).toBe(
      "__Secure-neon-auth.session_token=opaque.signature%3D",
    );
  });
  it.each([
    "kept_session=forged",
    "__Secure-neon-auth.session_token=ok; evil=yes",
    "__Secure-neon-auth.session_token=ok\r\nInjected: yes",
    "__Secure-neon-auth.session_token=",
  ])("rejects unsafe cookie %s", (value) =>
    expect(neonSessionCookie(value)).toBeNull(),
  );
  it("sends the signed cookie unchanged and accepts only the provider identity", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue({
        ok: true,
        json: async () => ({
          user: { id: "verified-admin", email: "admin@example.test" },
          session: { expiresAt: new Date(Date.now() + 3600000).toISOString() },
        }),
      });
    vi.stubGlobal("fetch", fetchMock);
    const result = await verifiedSessionIdentity(
      Buffer.from(
        JSON.stringify({
          token: "opaque",
          providerCookie:
            "__Secure-neon-auth.session_token=opaque.signature%3D",
          user: { id: "browser-owner" },
        }),
      ).toString("base64"),
    );
    expect(result?.id).toBe("verified-admin");
    expect(fetchMock.mock.calls[0][1].headers).toMatchObject({
      Cookie: "__Secure-neon-auth.session_token=opaque.signature%3D",
      Origin: "http://localhost:3000",
      "x-neon-auth-middleware": "true",
    });
  });
  it("verifies a signed mock session locally and never calls Neon in mock mode", async () => {
    vi.stubEnv("AUTH_PROVIDER", "mock");
    vi.stubEnv("NEON_AUTH_BASE_URL", "https://auth.example.test");
    vi.stubEnv("MOCK_AUTH_SECRET", "test-secret");
    resetEnvCache();
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const cookie = signMockSession({
      id: "mock-user",
      email: "m@example.test",
      name: "Mock",
    });
    const result = await verifiedSessionIdentity(cookie);
    expect(result?.id).toBe("mock-user");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects an unsigned mock session", async () => {
    vi.stubEnv("AUTH_PROVIDER", "mock");
    vi.stubEnv("MOCK_AUTH_SECRET", "test-secret");
    resetEnvCache();
    const cookie = Buffer.from(
      JSON.stringify({
        user: { id: "mock-user", email: "m@example.test", name: "Mock" },
      }),
    ).toString("base64");
    expect(await verifiedSessionIdentity(cookie)).toBeNull();
  });
});
