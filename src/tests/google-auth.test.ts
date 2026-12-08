import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { PgDialect } from "drizzle-orm/pg-core";
import { resetEnvCache } from "@/lib/env";
const mocks = vi.hoisted(() => ({
  execute: vi.fn(),
  provisionPerson: vi.fn(),
}));
vi.mock("@/lib/site-url", () => ({ SITE_URL: "http://localhost:3000" }));
vi.mock("@/infrastructure/db", () => ({
  getAuthDb: () => ({ execute: mocks.execute }),
}));
vi.mock("@/infrastructure/auth/neon/provision-person", () => ({
  provisionPerson: mocks.provisionPerson,
}));
import { startGoogle, completeGoogle } from "@/infrastructure/auth/neon/google";
import { googleHrefForRedirect, POST_AUTH_COOKIE } from "@/lib/auth/redirects";
const invitation = "/auth/accept-invitation?invitationId=native-invite";
const challenge = "__Secure-neon-auth.session_challenge=browser-bound";
const user = {
  id: "native-user",
  email: "recipient@example.test",
  name: "Recipient",
};
function callback(
  extra = "",
  cookie = challenge +
    `; ${POST_AUTH_COOKIE}=${encodeURIComponent(invitation)}`,
) {
  return new Request(
    "http://localhost:3000/api/auth/google/callback?neon_auth_session_verifier=one-time-verifier" +
      extra,
    { headers: { cookie } },
  );
}
function sessionResponse(overrides: Record<string, unknown> = {}) {
  return Response.json(
    {
      user,
      session: {
        token: "native-token",
        expiresAt: new Date(Date.now() + 86400000).toISOString(),
      },
      ...overrides,
    },
    {
      headers: {
        "set-cookie":
          "__Secure-neon-auth.session_token=native-signed; HttpOnly; Secure; Path=/",
      },
    },
  );
}
beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("AUTH_PROVIDER", "neon");
  vi.stubEnv("NEON_AUTH_BASE_URL", "https://auth.example.test/neondb/auth");
  mocks.execute.mockResolvedValue([]);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
describe("Google sign-in through Neon", () => {
  it("keeps both native and legacy invitation destinations", () => {
    expect(googleHrefForRedirect(invitation)).toBe(
      `/api/auth/google?redirect=${encodeURIComponent(invitation)}`,
    );
    expect(googleHrefForRedirect("/invite/" + "a".repeat(64))).toBe(
      "/api/auth/google?invite=" + "a".repeat(64),
    );
    expect(googleHrefForRedirect("//other.test")).toBe("/api/auth/google");
  });
  it("uses the documented social API and binds the browser challenge to the callback", async () => {
    const transport = vi
      .fn()
      .mockResolvedValue(
        Response.json(
          { url: "https://accounts.google.com/o/oauth2/v2/auth" },
          {
            headers: { "set-cookie": challenge + "; Path=/; HttpOnly; Secure" },
          },
        ),
      );
    vi.stubGlobal("fetch", transport);
    const response = await startGoogle(
      new Request("http://localhost:3000" + googleHrefForRedirect(invitation)),
    );
    expect(response.headers.get("location")).toBe(
      "https://accounts.google.com/o/oauth2/v2/auth",
    );
    expect(transport.mock.calls[0][0]).toBe(
      "https://auth.example.test/neondb/auth/sign-in/social",
    );
    expect(JSON.parse(transport.mock.calls[0][1].body)).toMatchObject({
      provider: "google",
      callbackURL: "http://localhost:3000/api/auth/google/callback",
    });
    expect(response.headers.get("set-cookie")).toContain(challenge);
    expect(response.cookies.get(POST_AUTH_COOKIE)?.value).toBe(invitation);
    expect(mocks.execute).not.toHaveBeenCalled();
  });
  it("refuses a social redirect without a provider-issued challenge", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          Response.json({ url: "https://accounts.google.com/auth" }),
        ),
    );
    const response = await startGoogle(
      new Request("http://localhost:3000/api/auth/google"),
    );
    expect(response.headers.get("location")).toContain(
      "/login?error=google_auth_failed",
    );
    expect(response.cookies.get("kept_session")).toBeUndefined();
  });
  it("rejects the old URL-token callback before contacting Neon or touching the database", async () => {
    const transport = vi.fn();
    vi.stubGlobal("fetch", transport);
    const response = await completeGoogle(
      new Request(
        "http://localhost:3000/api/auth/google/callback?token=forged&email=owner@example.test&user_id=forged",
      ),
    );
    expect(response.cookies.get("kept_session")).toBeUndefined();
    expect(transport).not.toHaveBeenCalled();
    expect(mocks.execute).not.toHaveBeenCalled();
  });
  it("requires the browser's challenge cookie", async () => {
    const transport = vi.fn();
    vi.stubGlobal("fetch", transport);
    const response = await completeGoogle(callback("", ""));
    expect(response.cookies.get("kept_session")).toBeUndefined();
    expect(transport).not.toHaveBeenCalled();
  });
  it("exchanges the verifier, trusts only Neon identity and retains the signed session for invitations", async () => {
    const transport = vi.fn().mockResolvedValue(sessionResponse());
    vi.stubGlobal("fetch", transport);
    mocks.provisionPerson.mockResolvedValue(undefined);
    mocks.execute.mockResolvedValue([{ org_id: "existing-org" }]);
    const response = await completeGoogle(
      callback("&email=forged@example.test&user_id=forged"),
    );
    expect(response.headers.get("location")).toBe(
      "http://localhost:3000" + invitation,
    );
    const saved = JSON.parse(
      Buffer.from(
        response.cookies.get("kept_session")!.value,
        "base64",
      ).toString("utf8"),
    );
    expect(saved).toEqual({
      token: "native-token",
      providerCookie: "__Secure-neon-auth.session_token=native-signed",
      user,
    });
    expect(response.headers.get("set-cookie")).toContain("HttpOnly");
    expect(response.headers.get("referrer-policy")).toBe("no-referrer");
    const params = mocks.execute.mock.calls.flatMap(
      (call) => new PgDialect().sqlToQuery(call[0]).params,
    );
    expect(params).toContain(user.id);
    expect(params).not.toContain("forged");
    expect(mocks.provisionPerson).toHaveBeenCalledWith({
      id: user.id,
      email: user.email,
      name: user.name,
    });
    expect(transport.mock.calls[0][1].headers.Cookie).toBe(challenge);
  });
  it("rejects a verifier refused by Neon without creating a local session or person", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          new Response("PRIVATE PROVIDER BODY", { status: 401 }),
        ),
    );
    const response = await completeGoogle(callback());
    expect(response.cookies.get("kept_session")).toBeUndefined();
    expect(mocks.execute).not.toHaveBeenCalled();
    expect(
      new URL(response.headers.get("location")!).searchParams.get("redirect"),
    ).toBe(invitation);
  });
  it("rejects an expired provider session", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          sessionResponse({
            session: { token: "native-token", expiresAt: "2000-01-01" },
          }),
        ),
    );
    const response = await completeGoogle(callback());
    expect(response.cookies.get("kept_session")).toBeUndefined();
    expect(mocks.execute).not.toHaveBeenCalled();
  });
  it("rejects a session response that has no signed Neon cookie", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          Response.json({
            user,
            session: {
              token: "native-token",
              expiresAt: new Date(Date.now() + 86400000).toISOString(),
            },
          }),
        ),
    );
    const response = await completeGoogle(callback());
    expect(response.cookies.get("kept_session")).toBeUndefined();
    expect(mocks.execute).not.toHaveBeenCalled();
  });
  it("never contacts Neon in mock mode even when a Neon URL is configured", async () => {
    vi.stubEnv("AUTH_PROVIDER", "mock");
    vi.stubEnv("NEON_AUTH_BASE_URL", "https://auth.example.test/neondb/auth");
    resetEnvCache();
    const transport = vi.fn();
    vi.stubGlobal("fetch", transport);
    const response = await startGoogle(
      new Request("http://localhost:3000/api/auth/google"),
    );
    expect(response.headers.get("location")).toContain(
      "/login?error=google_auth_failed",
    );
    expect(transport).not.toHaveBeenCalled();
  });
});
