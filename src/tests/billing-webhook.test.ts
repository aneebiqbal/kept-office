import Stripe from "stripe";
import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  reconcile: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("@/lib/env", () => ({
  getEnv: () => ({
    BILLING_PROVIDER: "stripe",
    STRIPE_SECRET_KEY: "sk_test_local",
    STRIPE_WEBHOOK_SECRET: "whsec_local",
  }),
}));
vi.mock("@/infrastructure/billing", () => ({
  billingService: () => ({ reconcile: mocks.reconcile }),
}));
import { POST } from "@/app/api/webhooks/stripe/route";
function signed(payload: string, signature?: string) {
  return new Request("http://localhost/api/webhooks/stripe", {
    method: "POST",
    headers: {
      "stripe-signature":
        signature ??
        new Stripe("sk_test_local").webhooks.generateTestHeaderString({
          payload,
          secret: "whsec_local",
        }),
    },
    body: payload,
  });
}
const payload = JSON.stringify({
  id: "evt_test",
  object: "event",
  type: "customer.subscription.updated",
  data: { object: { id: "sub_test", customer: "cus_test" } },
});
describe("Stripe webhook endpoint", () => {
  beforeEach(() => {
    mocks.reconcile.mockClear();
  });
  it("accepts a verified raw-body event and reconciles ownership", async () => {
    expect((await POST(signed(payload))).status).toBe(200);
    expect(mocks.reconcile).toHaveBeenCalledWith(
      "evt_test",
      "cus_test",
      "sub_test",
    );
  });
  it("rejects invalid signatures before any mutation", async () => {
    expect((await POST(signed(payload, "invalid"))).status).toBe(400);
    expect(mocks.reconcile).not.toHaveBeenCalled();
  });
  it("returns retryable 500 on reconciliation failures", async () => {
    mocks.reconcile.mockRejectedValueOnce(new Error("network unavailable"));
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    expect((await POST(signed(payload))).status).toBe(500);
    log.mockRestore();
  });
  it("acknowledges unrelated event types", async () => {
    expect(
      (
        await POST(
          signed(
            JSON.stringify({
              id: "evt_other",
              object: "event",
              type: "product.updated",
              data: { object: { id: "prod_test" } },
            }),
          ),
        )
      ).status,
    ).toBe(200);
    expect(mocks.reconcile).not.toHaveBeenCalled();
  });
});
