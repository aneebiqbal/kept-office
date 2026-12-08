import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  send: vi.fn(),
  sendEmailConfirmation: vi.fn(),
  confirmEmailAndAccept: vi.fn(),
  sessionUpdate: vi.fn(),
  accept: vi.fn(),
  preview: vi.fn(),
  enableAdmin: vi.fn(),
  user: vi.fn(),
  execute: vi.fn(),
  transaction: vi.fn(),
  cookies: vi.fn(),
  actor: vi.fn(),
  organizationLink: vi.fn(),
}));
vi.mock("@/lib/site-url", () => ({ SITE_URL: "http://localhost:3000" }));
vi.mock("next/headers", () => ({ cookies: mocks.cookies }));
vi.mock("@/infrastructure/db", () => ({
  getAuthDb: () => ({ execute: mocks.execute, transaction: mocks.transaction }),
}));
vi.mock("@/infrastructure/invitations/neon-client", () => ({
  NeonInvitationClient: class {
    user = mocks.user;
    sessionUpdate = mocks.sessionUpdate;
  },
}));
vi.mock("@/infrastructure/invitations/neon-store", () => ({
  PostgresNeonInviteStore: class {
    actor = mocks.actor;
    organizationLink = mocks.organizationLink;
  },
}));
vi.mock("@/application/neon-invitations", () => ({
  NeonInvitations: class {
    send = mocks.send;
    sendEmailConfirmation = mocks.sendEmailConfirmation;
    confirmEmailAndAccept = mocks.confirmEmailAndAccept;
    accept = mocks.accept;
    preview = mocks.preview;
    enableAdmin = mocks.enableAdmin;
  },
}));
import {
  sendNeonInvite,
  neonAcceptance,
  neonAdminAccess,
} from "@/infrastructure/invitations/neon-handlers";
import { NeonInviteError } from "@/domain/invites/neon";
import { POST as confirmInvitationEmail } from "@/app/api/invites/neon/confirm-email/route";
const request = (body: unknown, origin = "http://localhost:3000") =>
  new Request("http://localhost:3000/api/invites/neon", {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: origin },
    body: JSON.stringify(body),
  });
beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("AUTH_PROVIDER", "neon");
  vi.stubEnv("APP_DATA_MODE", "postgres");
  vi.stubEnv("EMAIL_PROVIDER", "neon");
  vi.stubEnv("NEON_INVITATION_EMAILS_ENABLED", "true");
  vi.stubEnv("NEON_AUTH_BASE_URL", "https://auth.example.test/auth");
  mocks.cookies.mockResolvedValue({ get: () => ({ value: "session" }) });
  mocks.execute.mockResolvedValue([]);
  mocks.transaction.mockImplementation((fn) => fn({ execute: mocks.execute }));
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
describe("native invitation request boundary", () => {
  it("rejects cross-origin sends before any side effect", async () => {
    expect(
      (
        await sendNeonInvite(
          request({ email: "member@example.test" }, "https://other.test"),
        )
      ).status,
    ).toBe(403);
    expect(mocks.send).not.toHaveBeenCalled();
    expect(mocks.cookies).not.toHaveBeenCalled();
  });
  it("requires operator confirmation before sending", async () => {
    vi.stubEnv("NEON_INVITATION_EMAILS_ENABLED", "false");
    expect((await sendNeonInvite(request({}))).status).toBe(503);
    expect(mocks.send).not.toHaveBeenCalled();
  });
  it("returns submitted status, without claiming inbox delivery", async () => {
    mocks.send.mockResolvedValue({
      id: "link",
      email: "member@example.test",
      role: "developer",
      expiresAt: new Date("2030-01-01"),
    });
    const response = await sendNeonInvite(
      request({ email: "member@example.test", role: "developer" }),
    );
    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({
      deliveryProvider: "neon",
      invitationSubmitted: true,
    });
  });
  it("requires real storage rather than treating mock users as Neon users", async () => {
    vi.stubEnv("APP_DATA_MODE", "mock");
    expect((await sendNeonInvite(request({}))).status).toBe(503);
    expect(mocks.send).not.toHaveBeenCalled();
  });
  it("does not accept browser organization, capacity, or role on acceptance", async () => {
    const response = await neonAcceptance(
      request({ invitationId: "inv", orgId: "forged", role: "owner" }),
      true,
    );
    expect(response.status).toBe(400);
    expect(mocks.accept).not.toHaveBeenCalled();
  });
  it("preview has no acceptance side effect and is never cached", async () => {
    mocks.preview.mockResolvedValue({ organizationName: "Org", role: "qa" });
    const response = await neonAcceptance(
      new Request("http://localhost:3000/api/invites/neon?invitationId=inv"),
      false,
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(mocks.accept).not.toHaveBeenCalled();
  });
  it("retains the recipient session failure", async () => {
    mocks.accept.mockRejectedValue(new NeonInviteError("Sign in again", 401));
    expect(
      (await neonAcceptance(request({ invitationId: "inv" }), true)).status,
    ).toBe(401);
  });
  it("preserves the safe provider refusal code without treating it as a missing session", async () => {
    const code = "EMAIL_VERIFICATION_REQUIRED_FOR_INVITATION";
    mocks.preview.mockRejectedValue(
      new NeonInviteError("Provider requires verification", 403, false, code),
    );
    const response = await neonAcceptance(
      new Request("http://localhost:3000/api/invites/neon?invitationId=inv"),
      false,
    );
    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({
      error: "Provider requires verification",
      code,
    });
    expect(mocks.accept).not.toHaveBeenCalled();
  });
  it("admin access takes only a local person identifier", async () => {
    const response = await neonAdminAccess(
      request({
        memberId: "00000000-0000-4000-8000-000000000001",
        email: "attacker@example.test",
      }),
    );
    expect(response.status).toBe(400);
    expect(mocks.enableAdmin).not.toHaveBeenCalled();
  });
});

describe("inline Neon invitation confirmation", () => {
  it("rejects a cross-origin confirmation request before any side effect", async () => {
    expect(
      (
        await confirmInvitationEmail(
          request(
            { action: "send", invitationId: "inv" },
            "https://other.test",
          ),
        )
      ).status,
    ).toBe(403);
    expect(mocks.sendEmailConfirmation).not.toHaveBeenCalled();
  });
  it.each([
    { action: "send", invitationId: "inv", email: "other@example.test" },
    { action: "confirm", invitationId: "inv", code: "abc123" },
    { action: "confirm", invitationId: "inv", code: "123456", orgId: "other" },
  ])("rejects browser identity overrides and invalid codes", async (body) => {
    expect((await confirmInvitationEmail(request(body))).status).toBe(400);
    expect(mocks.sendEmailConfirmation).not.toHaveBeenCalled();
    expect(mocks.confirmEmailAndAccept).not.toHaveBeenCalled();
  });
  it("only requests the confirmation for the server-validated invitation", async () => {
    const response = await confirmInvitationEmail(
      request({ action: "send", invitationId: "inv" }),
    );
    expect(response.status).toBe(200);
    expect(mocks.sendEmailConfirmation).toHaveBeenCalledWith("inv");
    expect(mocks.confirmEmailAndAccept).not.toHaveBeenCalled();
  });
  it("returns confirmed acceptance and saves only the verified provider session", async () => {
    mocks.confirmEmailAndAccept.mockResolvedValue({
      organizationName: "Org",
      role: "qa",
      purpose: "member",
    });
    mocks.sessionUpdate.mockReturnValue("verified-provider-session");
    const response = await confirmInvitationEmail(
      request({ action: "confirm", invitationId: "inv", code: "123456" }),
    );
    expect(await response.json()).toMatchObject({ accepted: true, role: "qa" });
    expect(response.headers.get("set-cookie")).toContain("HttpOnly");
  });
  it("preserves a verified session when later acceptance needs a retry", async () => {
    mocks.confirmEmailAndAccept.mockRejectedValue(
      new NeonInviteError("Retry acceptance", 503),
    );
    mocks.sessionUpdate.mockReturnValue("verified-provider-session");
    const response = await confirmInvitationEmail(
      request({ action: "confirm", invitationId: "inv", code: "123456" }),
    );
    expect(response.status).toBe(503);
    expect(response.headers.get("set-cookie")).toContain("HttpOnly");
    const result = await response.json();
    expect(result).not.toHaveProperty("accepted");
    expect(result.emailConfirmed).toBe(true);
  });
});
