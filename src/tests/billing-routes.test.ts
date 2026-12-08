import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  user: {
    authUserId: "auth",
    person: { id: "p", orgId: "org", role: "owner", active: true },
    organization: { id: "org" },
  } as unknown,
  refresh: vi
    .fn()
    .mockResolvedValue({ status: "active", plan: "starter", capacity: 10 }),
  manage: vi.fn().mockResolvedValue("https://checkout.stripe.com/test"),
}));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => ({ value: "cookie" }) }),
}));
vi.mock("@/lib/auth/session", () => ({
  getAuthUserFromSession: async () => mocks.user,
}));
vi.mock("@/infrastructure/billing", () => ({
  billingService: () => ({ manage: mocks.manage, refresh: mocks.refresh }),
}));
vi.mock("@/lib/env", () => ({
  getEnv: () => ({ BILLING_BASE_URL: "http://localhost:3000" }),
}));
import { POST } from "@/app/api/billing/route";
function request(body: unknown, origin = "http://localhost:3000") {
  return new Request("http://localhost:3000/api/billing", {
    method: "POST",
    headers: { origin, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}
describe("billing request trust boundary", () => {
  beforeEach(() => {
    mocks.manage.mockClear();
    mocks.refresh.mockClear();
    mocks.user = {
      person: { id: "p", orgId: "org", role: "owner", active: true },
      organization: { id: "org" },
    };
  });
  it("derives tenant from the authenticated session", async () => {
    expect(
      (await POST(request({ action: "subscribe", plan: "starter" }))).status,
    ).toBe(200);
    expect(mocks.manage).toHaveBeenCalledWith(
      "org",
      "subscribe",
      "starter",
      undefined,
    );
  });
  it.each([
    { action: "subscribe", plan: "starter", orgId: "foreign" },
    { action: "subscribe", plan: "starter", price: "price_attacker" },
    { action: "subscribe", plan: "unknown" },
    { action: "subscribe", plan: "scale", capacity: "50" },
  ])("rejects untrusted fields and invalid input", async (body) => {
    expect((await POST(request(body))).status).toBe(400);
    expect(mocks.manage).not.toHaveBeenCalled();
  });
  it("refreshes only the authenticated tenant", async () => {
    expect((await POST(request({ action: "refresh" }))).status).toBe(200);
    expect(mocks.refresh).toHaveBeenCalledWith("org");
  });
  it("rejects browser-supplied identity during refresh", async () => {
    expect(
      (await POST(request({ action: "refresh", orgId: "other" }))).status,
    ).toBe(400);
    expect(mocks.refresh).not.toHaveBeenCalled();
  });
  it("opens cancellation only for the authenticated tenant", async () => {
    expect((await POST(request({ action: "cancel" }))).status).toBe(200);
    expect(mocks.manage).toHaveBeenCalledWith(
      "org",
      "cancel",
      undefined,
      undefined,
    );
  });
  it("rejects browser-supplied subscriptions in cancellation requests", async () => {
    expect(
      (await POST(request({ action: "cancel", subscriptionId: "sub_other" })))
        .status,
    ).toBe(400);
    expect(mocks.manage).not.toHaveBeenCalled();
  });
  it.each(["admin", "developer"])(
    "does not permit %s to cancel",
    async (role) => {
      mocks.user = {
        person: { id: "p", orgId: "org", role, active: true },
        organization: { id: "org" },
      };
      expect((await POST(request({ action: "cancel" }))).status).toBe(403);
      expect(mocks.manage).not.toHaveBeenCalled();
    },
  );
  it("requires authentication", async () => {
    mocks.user = null;
    expect((await POST(request({ action: "portal" }))).status).toBe(401);
  });
  it("rejects a non-billing administrator", async () => {
    mocks.user = {
      person: { id: "p", orgId: "org", role: "admin", active: true },
      organization: { id: "org" },
    };
    expect((await POST(request({ action: "portal" }))).status).toBe(403);
  });
  it("rejects cross-origin requests", async () => {
    expect(
      (await POST(request({ action: "portal" }, "https://foreign.test")))
        .status,
    ).toBe(403);
    expect(mocks.manage).not.toHaveBeenCalled();
  });
});
