import { describe, it, expect, vi } from "vitest";
import { BillingService } from "@/application/billing-service";
import {
  MockBillingStore,
  MockBillingProvider,
} from "@/infrastructure/billing/mock";
import { initialBilling } from "@/domain/billing/billing";
const setup = () => {
  const store = new MockBillingStore(async () => ({ members: 1, reserved: 0 }));
  const provider = new MockBillingProvider();
  return { store, provider, service: new BillingService(store, provider) };
};
describe("payment refresh and repeated plan requests", () => {
  it("does not invoice a repeated purchase of the current plan", async () => {
    const { service, provider } = setup();
    await service.manage("org", "subscribe", "starter");
    const change = vi.spyOn(provider, "change");
    expect(await service.manage("org", "subscribe", "starter")).toBeNull();
    expect(change).not.toHaveBeenCalled();
  });
  it("recovers a completed Checkout from canonical Stripe state before webhook delivery", async () => {
    const { store, service, provider } = setup();
    await store.locked("org", async (u) => {
      u.record.customerId = "cus_org";
      u.record.state = {
        ...initialBilling(),
        checkoutId: "cs_stored",
        requirePaymentAfterTrial: true,
      };
    });
    vi.spyOn(provider, "checkoutStatus").mockResolvedValue({
      open: false,
      url: null,
      customerId: "cus_org",
      orgId: "org",
      subscriptionId: "sub_org",
    });
    vi.spyOn(provider, "snapshot").mockResolvedValue({
      ...initialBilling(),
      status: "active",
      capacity: 10,
      plan: "starter",
    });
    expect(await service.refresh("org")).toMatchObject({
      status: "active",
      plan: "starter",
      capacity: 10,
      subscribed: true,
      requirePaymentAfterTrial: true,
    });
    expect(store.records.get("org")?.state.checkoutId).toBeUndefined();
  });
  it.each([
    { customerId: "cus_other", orgId: "org" },
    { customerId: "cus_org", orgId: "other" },
  ])("rejects a Checkout ownership mismatch", async (target) => {
    const { store, service, provider } = setup();
    await store.locked("org", async (u) => {
      u.record.customerId = "cus_org";
      u.record.state.checkoutId = "cs_stored";
    });
    vi.spyOn(provider, "checkoutStatus").mockResolvedValue({
      open: false,
      url: null,
      ...target,
      subscriptionId: "sub_foreign",
    });
    const snapshot = vi.spyOn(provider, "snapshot");
    await expect(service.refresh("org")).rejects.toThrow("ownership");
    expect(snapshot).not.toHaveBeenCalled();
    expect(store.records.get("org")?.subscriptionId).toBeNull();
  });
  it("never provisions an open unpaid Checkout", async () => {
    const { store, service, provider } = setup();
    await store.locked("org", async (u) => {
      u.record.customerId = "cus_org";
      u.record.state.checkoutId = "cs_open";
    });
    vi.spyOn(provider, "checkoutStatus").mockResolvedValue({
      open: true,
      url: "https://checkout.stripe.com/test",
    });
    expect((await service.refresh("org")).subscribed).toBe(false);
  });
  it("refreshes a mapped subscription and keeps the organization policy", async () => {
    const { service, provider } = setup();
    await service.manage("org", "subscribe", "starter");
    vi.spyOn(provider, "snapshot").mockImplementation(async (r) => ({
      ...r.state,
      status: "past_due",
    }));
    expect((await service.refresh("org")).status).toBe("past_due");
  });
});
