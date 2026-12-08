import { describe, it, expect, vi } from "vitest";
import { NextRequest } from "next/server";
const state = vi.hoisted(() => ({ required: true, check: vi.fn() }));
vi.mock("@/lib/auth/session", () => ({
  getAuthUserFromSession: async () => ({
    person: { id: "p", orgId: "org", role: "developer" },
    organization: { id: "org" },
  }),
}));
vi.mock("@/infrastructure/billing", () => ({
  billingService: () => ({
    requiresPayment: async (org: string) => {
      state.check(org);
      return state.required;
    },
  }),
}));
import { proxy } from "@/proxy";
const req = (path: string) =>
  new NextRequest(`http://localhost${path}`, {
    headers: { cookie: "kept_session=session" },
  });
describe("trial access enforced at the server boundary", () => {
  it("redirects expired workspace pages to payment recovery", async () => {
    state.required = true;
    const r = await proxy(req("/projects"));
    expect(r.status).toBe(307);
    expect(r.headers.get("location")).toBe("http://localhost/billing-required");
  });
  it("blocks direct API mutations after expiry", async () => {
    state.required = true;
    expect((await proxy(req("/api/tasks"))).status).toBe(402);
  });
  it("keeps billing and webhooks available for recovery", async () => {
    state.check.mockClear();
    await proxy(req("/api/billing"));
    await proxy(req("/api/webhooks/stripe"));
    expect(state.check).not.toHaveBeenCalled();
  });
  it("allows paid and unexpired workspaces", async () => {
    state.required = false;
    expect((await proxy(req("/projects"))).status).toBe(200);
  });
});
