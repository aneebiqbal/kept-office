import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  provision: vi.fn(),
  capture: vi.fn(),
  fetch: vi.fn(),
}));

vi.mock("@/infrastructure/auth/neon/provision-person", () => ({
  provisionPerson: mocks.provision,
}));
vi.mock("@/lib/auth/neon-session-cookie", () => ({
  captureNeonSessionCookie: mocks.capture,
}));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: () => ({ value: "session-cookie" }),
    delete: vi.fn(),
  }),
}));

import { POST as signup } from "@/app/api/auth/signup/route";
import { POST as signin } from "@/app/api/auth/signin/route";
import { POST as forgotPassword } from "@/app/api/auth/forgot-password/route";
import { POST as resetPassword } from "@/app/api/auth/reset-password/route";
import { POST as signout } from "@/app/api/auth/signout/route";
import { getEnv, resetEnvCache } from "@/lib/env";
import { neonAuthBase } from "@/lib/auth/provider";

const ORIGIN = "http://localhost:3000";

function jsonRequest(path: string, body: unknown) {
  return new Request(`${ORIGIN}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: ORIGIN },
    body: JSON.stringify(body),
  });
}

function stubEnv(provider: "mock" | "neon", withNeon: boolean) {
  vi.stubEnv("AUTH_PROVIDER", provider);
  vi.stubEnv("BILLING_PROVIDER", "mock");
  vi.stubEnv("BILLING_BASE_URL", ORIGIN);
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", ORIGIN);
  const neonUrl = withNeon ? "https://auth.example.test/neondb/auth" : "";
  vi.stubEnv("NEON_AUTH_BASE_URL", neonUrl);
  vi.stubEnv("NEON_AUTH_JWKS_URL", withNeon ? "https://auth.example.test/.well-known/jwks.json" : "");
  vi.stubEnv("NEXT_PUBLIC_NEON_AUTH_BASE_URL", neonUrl);
  resetEnvCache();
}

function providerResponse() {
  return Response.json(
    { token: "provider-token", user: { id: "provider-user", email: "a@b.test", name: "A" } },
    {
      headers: {
        "set-cookie":
          "__Secure-neon-auth.session_token=signed; Path=/; HttpOnly; Secure",
      },
    },
  );
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.capture.mockReturnValue("session-cookie");
  vi.stubGlobal("fetch", mocks.fetch);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  resetEnvCache();
});

describe("BUG-012 auth provider isolation", () => {
  describe("mock mode with production Neon Auth URLs present", () => {
    beforeEach(() => stubEnv("mock", true));

    it("does not expose Neon Auth configuration through getEnv()", () => {
      expect(getEnv().AUTH_PROVIDER).toBe("mock");
      expect(getEnv().NEON_AUTH_BASE_URL).toBeUndefined();
      expect(getEnv().NEON_AUTH_JWKS_URL).toBeUndefined();
      expect(getEnv().NEXT_PUBLIC_NEON_AUTH_BASE_URL).toBeUndefined();
      expect(neonAuthBase()).toBeNull();
    });

    it("signup makes no external request and provisions no person", async () => {
      const res = await signup(
        jsonRequest("/api/auth/signup", {
          email: "a@b.test",
          password: "password123",
          name: "A",
        }),
      );
      expect(res.status).toBe(503);
      expect(await res.json()).toEqual({ error: "Auth not configured" });
      expect(mocks.fetch).not.toHaveBeenCalled();
      expect(mocks.provision).not.toHaveBeenCalled();
    });

    it("signin makes no external request and provisions no person", async () => {
      const res = await signin(
        jsonRequest("/api/auth/signin", { email: "a@b.test", password: "password123" }),
      );
      expect(res.status).toBe(503);
      expect(await res.json()).toEqual({ error: "Auth not configured" });
      expect(mocks.fetch).not.toHaveBeenCalled();
      expect(mocks.provision).not.toHaveBeenCalled();
    });

    it("forgot-password makes no external request (anti-enumeration success)", async () => {
      const res = await forgotPassword(
        jsonRequest("/api/auth/forgot-password", { email: "a@b.test" }),
      );
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({
        success: true,
        message: "If an account exists, a reset link has been sent.",
      });
      expect(mocks.fetch).not.toHaveBeenCalled();
    });

    it("reset-password makes no external request", async () => {
      const res = await resetPassword(
        jsonRequest("/api/auth/reset-password", {
          token: "reset-token",
          newPassword: "password123",
        }),
      );
      expect(res.status).toBe(503);
      expect(mocks.fetch).not.toHaveBeenCalled();
    });

    it("signout makes no external request", async () => {
      const res = await signout();
      expect(res.status).toBe(303);
      expect(mocks.fetch).not.toHaveBeenCalled();
    });
  });

  describe("mock mode without Neon Auth environment variables", () => {
    beforeEach(() => stubEnv("mock", false));

    it("still rejects Neon-specific routes without contacting a provider", async () => {
      expect(
        (
          await signup(
            jsonRequest("/api/auth/signup", {
              email: "a@b.test",
              password: "password123",
              name: "A",
            }),
          )
        ).status,
      ).toBe(503);
      expect(
        (
          await signin(
            jsonRequest("/api/auth/signin", {
              email: "a@b.test",
              password: "password123",
            }),
          )
        ).status,
      ).toBe(503);
      expect(mocks.fetch).not.toHaveBeenCalled();
    });
  });

  describe("neon mode", () => {
    beforeEach(() => stubEnv("neon", true));

    it("exposes the configured Neon Auth base URL", () => {
      expect(neonAuthBase()).toBe("https://auth.example.test/neondb/auth");
    });

    it("signup calls the configured provider and provisions the person", async () => {
      mocks.fetch.mockResolvedValue(providerResponse());
      mocks.provision.mockResolvedValue({
        id: "person-1",
        active: true,
        orgId: null,
        role: "developer",
      });
      const res = await signup(
        jsonRequest("/api/auth/signup", {
          email: "a@b.test",
          password: "password123",
          name: "A",
        }),
      );
      expect(res.status).toBe(200);
      expect(mocks.fetch.mock.calls[0][0]).toBe(
        "https://auth.example.test/neondb/auth/sign-up/email",
      );
      expect(mocks.provision).toHaveBeenCalled();
    });

    it("signin calls the configured provider", async () => {
      mocks.fetch.mockResolvedValue(providerResponse());
      mocks.provision.mockResolvedValue({
        id: "person-1",
        active: true,
        orgId: null,
        role: "developer",
      });
      const res = await signin(
        jsonRequest("/api/auth/signin", {
          email: "a@b.test",
          password: "password123",
        }),
      );
      expect(res.status).toBe(200);
      expect(mocks.fetch.mock.calls[0][0]).toBe(
        "https://auth.example.test/neondb/auth/sign-in/email",
      );
    });

    it("fails safely when Neon configuration is missing", () => {
      stubEnv("neon", false);
      expect(neonAuthBase()).toBeNull();
    });
  });
});
