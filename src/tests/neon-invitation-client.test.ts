import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetEnvCache } from "@/lib/env";
vi.mock("@/lib/site-url", () => ({ SITE_URL: "http://localhost:3000" }));
import { NeonInvitationClient } from "@/infrastructure/invitations/neon-client";
import {
  captureNeonCookie,
  signedNeonCookie,
} from "@/infrastructure/auth/neon/session-cookie";
const session = () =>
  Buffer.from(
    JSON.stringify({
      token: "opaque-token",
      providerCookie: "__Secure-neon-auth.session_token=signed-token",
      user: { id: "attacker", email: "fake@example.test" },
    }),
  ).toString("base64");
const native = () => ({
  id: "inv",
  organizationId: "native-org",
  email: "member@example.test",
  role: "member",
  status: "pending",
  inviterId: "real-user",
  expiresAt: new Date(Date.now() + 86400000).toISOString(),
});
describe("Neon native invitation API", () => {
  beforeEach(() => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubEnv("AUTH_PROVIDER", "neon");
    vi.stubEnv("NEON_AUTH_BASE_URL", "https://auth.example.test/neondb/auth");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    resetEnvCache();
  });
  it("uses the provider-verified identity instead of browser cookie claims", async () => {
    const fetcher = vi.fn().mockResolvedValue(
      Response.json({
        user: {
          id: "real-user",
          email: "Real@Example.test",
          name: "Real",
          emailVerified: true,
        },
        session: { expiresAt: new Date(Date.now() + 86400000).toISOString() },
      }),
    );
    const provider = new NeonInvitationClient(session(), fetcher);
    expect(await provider.user()).toMatchObject({
      id: "real-user",
      email: "real@example.test",
      emailVerified: true,
    });
    await provider.user();
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fetcher.mock.calls[0][1]).toMatchObject({
      headers: {
        Cookie: "__Secure-neon-auth.session_token=signed-token",
        Authorization: "Bearer opaque-token",
        Origin: "http://localhost:3000",
      },
      cache: "no-store",
      redirect: "error",
    });
  });
  it("sends only an explicit organization invitation to Neon", async () => {
    const fetcher = vi.fn().mockResolvedValue(Response.json(native()));
    await new NeonInvitationClient(session(), fetcher).invite(
      "native-org",
      "member@example.test",
      "member",
    );
    expect(fetcher.mock.calls[0][0]).toBe(
      "https://auth.example.test/neondb/auth/organization/invite-member",
    );
    expect(JSON.parse(fetcher.mock.calls[0][1].body)).toEqual({
      organizationId: "native-org",
      email: "member@example.test",
      role: "member",
      resend: false,
    });
  });
  it("does not change the active native organization when connecting Kept", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValue(
        Response.json({ id: "native-org", name: "Org", slug: "kept-org" }),
      );
    await new NeonInvitationClient(session(), fetcher).createOrganization(
      "Org",
      "kept-org",
      "org",
    );
    expect(JSON.parse(fetcher.mock.calls[0][1].body)).toMatchObject({
      metadata: { keptOrgId: "org" },
      keepCurrentActiveOrganization: true,
    });
  });
  it.each([401, 403, 429, 500])(
    "rejects upstream HTTP %s without leaking bodies",
    async (status) => {
      const fetcher = vi
        .fn()
        .mockResolvedValue(new Response("PRIVATE PROVIDER BODY", { status }));
      await expect(
        new NeonInvitationClient(session(), fetcher).invite(
          "org",
          "member@example.test",
          "member",
        ),
      ).rejects.not.toThrow("PRIVATE PROVIDER BODY");
    },
  );
  it.each([
    "EMAIL_NOT_VERIFIED",
    "EMAIL_VERIFICATION_REQUIRED_FOR_INVITATION",
    "EMAIL_VERIFICATION_REQUIRED_BEFORE_ACCEPTING_OR_REJECTING_INVITATION",
  ])(
    "preserves the real verification refusal %s without logging private data",
    async (code) => {
      const fetcher = vi.fn().mockResolvedValue(
        Response.json(
          {
            code,
            message: "PRIVATE PROVIDER BODY",
            token: "PRIVATE TOKEN",
            email: "private@example.test",
          },
          { status: 403 },
        ),
      );
      await expect(
        new NeonInvitationClient(session(), fetcher).invitation(
          "private-invitation-id",
        ),
      ).rejects.toMatchObject({
        status: 403,
        code,
        message: expect.stringContaining("Neon requires a verified email"),
      });
      expect(console.warn).toHaveBeenCalledWith(
        "[neon-invitations] provider request rejected " +
          JSON.stringify({
            operation: "/organization/get-invitation",
            status: 403,
            code,
          }),
      );
      const log = JSON.stringify(vi.mocked(console.warn).mock.calls);
      for (const privateValue of [
        "PRIVATE PROVIDER BODY",
        "PRIVATE TOKEN",
        "private@example.test",
        "private-invitation-id",
        "opaque-token",
        "signed-token",
      ])
        expect(log).not.toContain(privateValue);
    },
  );
  it("distinguishes a refused origin from a missing sign-in", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValue(
        Response.json(
          { code: "INVALID_ORIGIN", message: "PRIVATE ORIGIN" },
          { status: 403 },
        ),
      );
    await expect(
      new NeonInvitationClient(session(), fetcher).invitation("inv"),
    ).rejects.toMatchObject({
      status: 403,
      code: "INVALID_ORIGIN",
      message: expect.stringContaining("trusted domains"),
    });
  });
  it("preserves recipient mismatch so the UI can offer the correct account", async () => {
    const code = "YOU_ARE_NOT_THE_RECIPIENT_OF_THE_INVITATION";
    const fetcher = vi
      .fn()
      .mockResolvedValue(Response.json({ code }, { status: 403 }));
    await expect(
      new NeonInvitationClient(session(), fetcher).invitation("inv"),
    ).rejects.toMatchObject({ status: 403, code });
  });
  it("does not copy arbitrary provider codes, messages or metadata into errors or logs", async () => {
    const fetcher = vi.fn().mockResolvedValue(
      Response.json(
        {
          code: "PRIVATE_PROVIDER_CODE",
          message: "PRIVATE PROVIDER BODY",
          error: { code: "PRIVATE_NESTED_CODE" },
        },
        { status: 403 },
      ),
    );
    await expect(
      new NeonInvitationClient(session(), fetcher).invitation("private-id"),
    ).rejects.toMatchObject({ status: 403, code: "NEON_FORBIDDEN" });
    const log = JSON.stringify(vi.mocked(console.warn).mock.calls);
    expect(log).toContain("UNRECOGNIZED_PROVIDER_ERROR");
    expect(log).not.toMatch(/PRIVATE|private-id/);
  });
  it("handles provider codes nested under error without exposing other fields", async () => {
    const code = "EMAIL_VERIFICATION_REQUIRED_FOR_INVITATION";
    const fetcher = vi
      .fn()
      .mockResolvedValue(
        Response.json(
          { error: { code, message: "PRIVATE BODY" } },
          { status: 403 },
        ),
      );
    await expect(
      new NeonInvitationClient(session(), fetcher).invitation("inv"),
    ).rejects.toMatchObject({ status: 403, code });
  });
  it("sends email verification through Neon, preserving password-based sign-in", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(
        Response.json({
          user: {
            id: "recipient",
            email: "member@example.test",
            emailVerified: false,
          },
          session: { expiresAt: new Date(Date.now() + 86400000).toISOString() },
        }),
      )
      .mockResolvedValueOnce(Response.json({ success: true }));
    await new NeonInvitationClient(session(), fetcher).sendEmailConfirmation();
    expect(fetcher.mock.calls[1][0]).toBe(
      "https://auth.example.test/neondb/auth/email-otp/send-verification-otp",
    );
    expect(JSON.parse(fetcher.mock.calls[1][1].body)).toEqual({
      email: "member@example.test",
      type: "email-verification",
    });
    expect(JSON.stringify(fetcher.mock.calls)).not.toContain(
      "/sign-in/email-otp",
    );
  });
  it("confirms with Neon, revalidates the identity and preserves its rotated signed session", async () => {
    const user = {
      id: "recipient",
      email: "member@example.test",
      name: "Member",
      emailVerified: false,
    };
    const upstreamSession = {
      expiresAt: new Date(Date.now() + 86400000).toISOString(),
    };
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ user, session: upstreamSession }))
      .mockResolvedValueOnce(
        Response.json(
          {
            status: true,
            token: "new-opaque",
            user: { ...user, emailVerified: true },
          },
          {
            headers: {
              "set-cookie":
                "__Secure-neon-auth.session_token=new-signed; Path=/; HttpOnly",
            },
          },
        ),
      )
      .mockResolvedValueOnce(
        Response.json({
          user: { ...user, emailVerified: true },
          session: upstreamSession,
        }),
      );
    const provider = new NeonInvitationClient(session(), fetcher);
    await provider.confirmEmail("123456");
    expect(fetcher.mock.calls[1][0]).toBe(
      "https://auth.example.test/neondb/auth/email-otp/verify-email",
    );
    expect(JSON.parse(fetcher.mock.calls[1][1].body)).toEqual({
      email: user.email,
      otp: "123456",
    });
    const saved = JSON.parse(
      Buffer.from(provider.sessionUpdate()!, "base64").toString("utf8"),
    );
    expect(saved).toMatchObject({
      token: "new-opaque",
      providerCookie: "__Secure-neon-auth.session_token=new-signed",
      user: { id: user.id, emailVerified: true },
    });
  });
  it("does not invent verification when the provider's current session is still unverified", async () => {
    const user = {
      id: "recipient",
      email: "member@example.test",
      emailVerified: false,
    };
    const upstreamSession = {
      expiresAt: new Date(Date.now() + 86400000).toISOString(),
    };
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ user, session: upstreamSession }))
      .mockResolvedValueOnce(Response.json({ status: true, token: null, user }))
      .mockResolvedValueOnce(Response.json({ user, session: upstreamSession }));
    const provider = new NeonInvitationClient(session(), fetcher);
    await expect(provider.confirmEmail("123456")).rejects.toMatchObject({
      status: 503,
    });
    expect(provider.sessionUpdate()).toBeNull();
  });
  it("rejects a different identity in a confirmation response", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(
        Response.json({
          user: {
            id: "recipient",
            email: "member@example.test",
            emailVerified: false,
          },
          session: { expiresAt: new Date(Date.now() + 86400000).toISOString() },
        }),
      )
      .mockResolvedValueOnce(
        Response.json({
          status: true,
          user: {
            id: "different",
            email: "member@example.test",
            emailVerified: true,
          },
        }),
      );
    const provider = new NeonInvitationClient(session(), fetcher);
    await expect(provider.confirmEmail("123456")).rejects.toMatchObject({
      status: 401,
    });
    expect(provider.sessionUpdate()).toBeNull();
  });
  it("preserves uncertain outcomes for safe reconciliation", async () => {
    const fetcher = vi
      .fn()
      .mockRejectedValue(new Error("private transport detail"));
    await expect(
      new NeonInvitationClient(session(), fetcher).invite(
        "org",
        "member@example.test",
        "member",
      ),
    ).rejects.toMatchObject({ uncertain: true, status: 503 });
  });
  it("rejects unexpected provider responses as uncertain, without granting access", async () => {
    const fetcher = vi.fn().mockResolvedValue(Response.json({ id: "inv" }));
    await expect(
      new NeonInvitationClient(session(), fetcher).invite(
        "org",
        "member@example.test",
        "member",
      ),
    ).rejects.toMatchObject({ uncertain: true, status: 503 });
  });
  it.each([
    null,
    "mock-admin",
    Buffer.from(
      JSON.stringify({ token: "token", providerCookie: "other=value" }),
    ).toString("base64"),
  ])("requires a signed Neon session cookie", (cookie) =>
    expect(() => new NeonInvitationClient(cookie, vi.fn())).toThrow(
      "Sign in again",
    ),
  );
  it("rejects cookie header injection and captures the provider cookie intact", () => {
    expect(
      signedNeonCookie("neon-auth.session_token=value; injected=1"),
    ).toBeNull();
    const headers = new Headers();
    headers.append("set-cookie", "other=value; Path=/");
    headers.append(
      "set-cookie",
      "__Secure-neon-auth.session_token=signed; Path=/; HttpOnly",
    );
    expect(captureNeonCookie(headers)).toBe(
      "__Secure-neon-auth.session_token=signed",
    );
  });
  it("rejects expired upstream sessions", async () => {
    const fetcher = vi.fn().mockResolvedValue(
      Response.json({
        user: { id: "real", email: "real@example.test", emailVerified: true },
        session: { expiresAt: "2000-01-01" },
      }),
    );
    await expect(
      new NeonInvitationClient(session(), fetcher).user(),
    ).rejects.toMatchObject({ status: 401 });
  });
  it("refuses to construct in mock mode even when a Neon URL is configured", () => {
    vi.stubEnv("AUTH_PROVIDER", "mock");
    vi.stubEnv("NEON_AUTH_BASE_URL", "https://auth.example.test/neondb/auth");
    resetEnvCache();
    expect(() => new NeonInvitationClient(session(), vi.fn())).toThrow(
      /Neon authentication/,
    );
  });
});
