import { describe, it, expect, vi } from "vitest";
import { BillingService } from "@/application/billing-service";
import {
  MockBillingStore,
  MockBillingProvider,
} from "@/infrastructure/billing/mock";
import {
  assertCapacity,
  effectiveCapacity,
  paymentRequired,
  organizationTrial,
} from "@/domain/billing/billing";
function setup() {
  const store = new MockBillingStore(async () => ({ members: 2, reserved: 1 }));
  const provider = new MockBillingProvider();
  const service = new BillingService(store, provider);
  return { store, provider, service };
}
describe("cancellation lifecycle", () => {
  it("keeps purchased access and members while scheduled, blocks changes, then supports a new subscription", async () => {
    const { store, provider, service } = setup();
    await store.locked("org", async (u) => {
      u.record.state = organizationTrial("starter", undefined);
    });
    await service.manage("org", "subscribe", "starter");
    await service.manage("org", "cancel");
    let summary = await service.summary("org");
    expect(summary).toMatchObject({
      status: "active",
      cancelAtPeriodEnd: true,
      members: 2,
      reserved: 1,
    });
    expect(effectiveCapacity(summary)).toBe(10);
    expect(paymentRequired(summary)).toBe(false);
    await expect(service.manage("org", "subscribe", "growth")).rejects.toThrow(
      "cancellation",
    );
    // The canonical source has canceled, regardless of the age/type of event delivery.
    const snapshot = vi
      .spyOn(provider, "snapshot")
      .mockImplementation(async (r) => ({
        ...r.state,
        status: "canceled",
        cancelAtPeriodEnd: false,
      }));
    await service.reconcile(
      "cancel-final",
      "mock_customer_org",
      "mock_subscription_org",
    );
    await service.reconcile(
      "cancel-final",
      "mock_customer_org",
      "mock_subscription_org",
    );
    await service.reconcile(
      "old-active-event",
      "mock_customer_org",
      "mock_subscription_org",
    );
    summary = await service.summary("org");
    expect(summary).toMatchObject({
      status: "canceled",
      members: 2,
      reserved: 1,
    });
    expect(effectiveCapacity(summary)).toBe(0);
    expect(paymentRequired(summary)).toBe(true);
    expect(() => assertCapacity(summary, 3)).toThrow();
    await service.manage("org", "subscribe", "growth");
    snapshot.mockRestore();
    await service.reconcile(
      "late-retired-cancel",
      "mock_customer_org",
      "mock_subscription_org",
    );
    expect(await service.summary("org")).toMatchObject({
      plan: "growth",
      status: "active",
      capacity: 30,
      members: 2,
      reserved: 1,
    });
    expect(await service.requiresPayment("org")).toBe(false);
  });
  it("updates reversal of scheduled cancellation from canonical Stripe state", async () => {
    const { provider, service } = setup();
    await service.manage("org", "subscribe", "starter");
    await service.manage("org", "cancel");
    vi.spyOn(provider, "snapshot").mockImplementation(async (r) => ({
      ...r.state,
      cancelAtPeriodEnd: false,
    }));
    expect(await service.refresh("org")).toMatchObject({
      status: "active",
      cancelAtPeriodEnd: false,
    });
    await expect(
      service.manage("org", "subscribe", "growth"),
    ).resolves.toBeNull();
  });
  it("refuses cancellation without a subscription and never provisions one", async () => {
    const { store, service } = setup();
    await expect(service.manage("org", "cancel")).rejects.toThrow();
    expect(store.records.get("org")?.subscriptionId).toBeUndefined();
  });
  it("does not reopen cancellation when it is already scheduled", async () => {
    const { provider, service } = setup();
    await service.manage("org", "subscribe", "starter");
    await service.manage("org", "cancel");
    const portal = vi.spyOn(provider, "portal");
    await service.manage("org", "cancel");
    expect(portal).toHaveBeenLastCalledWith(expect.anything(), false);
  });
  it("rejects cancellation after the subscription has ended", async () => {
    const { provider, service } = setup();
    await service.manage("org", "subscribe", "starter");
    vi.spyOn(provider, "snapshot").mockImplementation(async (r) => ({
      ...r.state,
      status: "canceled",
    }));
    const portal = vi.spyOn(provider, "portal");
    await expect(service.manage("org", "cancel")).rejects.toThrow(
      "already ended",
    );
    expect(portal).not.toHaveBeenCalled();
  });
});
