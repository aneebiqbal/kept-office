import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createHash } from "node:crypto";
const mocks = vi.hoisted(() => ({
  actor: {
    person: {
      id: "person-1",
      name: "Admin",
      email: "admin@example.test",
      role: "admin",
    },
    organization: { id: "org-1", name: "Workspace" },
  },
  getByEmail: vi.fn(),
  getPendingByEmail: vi.fn(),
  create: vi.fn(),
  event: vi.fn(),
  withContainer: vi.fn(),
  nativeSend: vi.fn(),
  nativeList: vi.fn(),
  nativeRevoke: vi.fn(),
}));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => ({ value: "test-session" }) }),
}));
vi.mock("@/lib/auth/session", () => ({
  getAuthUserFromSession: async () => mocks.actor,
}));
vi.mock("@/config/container", () => ({ withContainer: mocks.withContainer }));
vi.mock("@/infrastructure/invitations/neon-handlers", () => ({
  sendNeonInvite: mocks.nativeSend,
  listNeonInvites: mocks.nativeList,
  revokeNeonInvite: mocks.nativeRevoke,
}));
import { GET, POST } from "@/app/api/invites/route";
import { POST as revoke } from "@/app/api/invites/[inviteId]/revoke/route";
const request = (
  body: unknown = { email: "New@Example.test", role: "developer" },
) =>
  new Request("http://localhost:3000/api/invites", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: "http://localhost:3000",
    },
    body: JSON.stringify(body),
  });
beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("APP_DATA_MODE", "mock");
  vi.stubEnv("AUTH_PROVIDER", "mock");
  mocks.actor.person.role = "admin";
  mocks.getByEmail.mockResolvedValue(null);
  mocks.getPendingByEmail.mockResolvedValue([]);
  mocks.create.mockImplementation(async (data) => ({
    ...data,
    id: "invite-1",
  }));
  mocks.withContainer.mockImplementation((_cookie, _org, fn) =>
    fn({
      repositories: {
        people: { getByEmail: mocks.getByEmail },
        invites: {
          getPendingByEmail: mocks.getPendingByEmail,
          create: mocks.create,
        },
        events: { create: mocks.event },
      },
    }),
  );
});
afterEach(() => vi.unstubAllEnvs());
describe("Neon-only real invitations and mock development links", () => {
  it("creates a usable mock link without sending email and stores only the token hash", async () => {
    const response = await POST(request());
    const result = await response.json();
    expect(response.status).toBe(201);
    expect(result.emailDelivered).toBe(false);
    const token = new URL(result.inviteUrl).pathname.split("/").at(-1)!;
    expect(token).toMatch(/^[a-f0-9]{64}$/);
    expect(result.invite).not.toHaveProperty("token");
    expect(mocks.create.mock.calls[0][0]).toMatchObject({
      orgId: "org-1",
      email: "new@example.test",
      role: "developer",
      tokenHash: createHash("sha256").update(token).digest("hex"),
    });
    expect(mocks.event).toHaveBeenCalledOnce();
    expect(mocks.nativeSend).not.toHaveBeenCalled();
  });
  it("uses the server organization for mock links", async () => {
    await POST(
      request({
        email: "new@example.test",
        role: "developer",
        orgId: "forged",
      }),
    );
    expect(mocks.create.mock.calls[0][0].orgId).toBe("org-1");
  });
  it("rejects a role that cannot be invited", async () => {
    expect(
      (await POST(request({ email: "new@example.test", role: "owner" })))
        .status,
    ).toBe(400);
    expect(mocks.create).not.toHaveBeenCalled();
  });
  it("keeps the existing invitation permission in mock mode", async () => {
    mocks.actor.person.role = "developer";
    expect((await POST(request())).status).toBe(403);
    expect(mocks.create).not.toHaveBeenCalled();
  });
  it("always routes real sends to Neon", async () => {
    vi.stubEnv("APP_DATA_MODE", "postgres");
    mocks.nativeSend.mockResolvedValue(
      Response.json({ deliveryProvider: "neon" }, { status: 201 }),
    );
    const input = request();
    expect((await POST(input)).status).toBe(201);
    expect(mocks.nativeSend).toHaveBeenCalledWith(input);
    expect(mocks.withContainer).not.toHaveBeenCalled();
  });
  it("always routes real invitation lists and revocations to Neon", async () => {
    vi.stubEnv("APP_DATA_MODE", "postgres");
    mocks.nativeList.mockResolvedValue(Response.json({ invites: [] }));
    mocks.nativeRevoke.mockResolvedValue(Response.json({ success: true }));
    expect((await GET()).status).toBe(200);
    const input = request();
    expect(
      (
        await revoke(input, {
          params: Promise.resolve({ inviteId: "invite-1" }),
        })
      ).status,
    ).toBe(200);
    expect(mocks.nativeList).toHaveBeenCalledOnce();
    expect(mocks.nativeRevoke).toHaveBeenCalledWith(input, "invite-1");
    expect(mocks.withContainer).not.toHaveBeenCalled();
  });
});
