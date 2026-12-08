import { describe, it, expect, vi } from "vitest";
import Stripe from "stripe";
import {
  BillingService,
  authorizeBilling,
} from "@/application/billing-service";
import {
  MockBillingStore,
  MockBillingProvider,
} from "@/infrastructure/billing/mock";
import {
  initialBilling,
  planCapacity,
  effectiveCapacity,
  assertCapacity,
  type Plan,
} from "@/domain/billing/billing";
const owner = { id: "owner", orgId: "org", role: "owner", active: true };
function setup(members = 2, reserved = 0) {
  const store = new MockBillingStore(async () => ({ members, reserved }));
  const provider = new MockBillingProvider();
  return { store, provider, service: new BillingService(store, provider) };
}
describe("billing permissions and isolation", () => {
  it.each(["owner", "ceo"])("permits existing billing role %s", (role) =>
    expect(() => authorizeBilling({ ...owner, role }, "org")).not.toThrow(),
  );
  it.each(["admin", "manager", "developer", "qa", "team_lead", "bd"])(
    "rejects role %s",
    (role) =>
      expect(() => authorizeBilling({ ...owner, role }, "org")).toThrow(
        "Forbidden",
      ),
  );
  it("rejects inactive and cross-tenant administrators", () => {
    expect(() => authorizeBilling(owner, "other")).toThrow();
    expect(() =>
      authorizeBilling({ ...owner, active: false }, "org"),
    ).toThrow();
  });
  it("keeps organization billing separate", async () => {
    const { service } = setup();
    await service.manage("org", "subscribe", "starter");
    expect((await service.summary("other")).plan).toBeNull();
  });
  it("ignores unmapped Stripe customers", async () => {
    const { service, store } = setup();
    await service.reconcile("event", "foreign", "sub");
    expect(store.records.size).toBe(0);
  });
});
describe("plan validation and member capacity", () => {
  it.each([
    ["starter", undefined, 10],
    ["growth", undefined, 30],
    ["scale", 50, 50],
    ["scale", 200, 200],
  ])("validates %s %s", (p, c, expected) =>
    expect(planCapacity(p as Plan, c as number)).toBe(expected),
  );
  it.each([
    ["starter", 11],
    ["growth", 10],
    ["scale", 49],
    ["scale", 201],
    ["scale", 50.5],
    ["scale", undefined],
    ["unknown", 10],
  ])("rejects %s %s", (p, c) =>
    expect(() => planCapacity(p as Plan, c as number)).toThrow(),
  );
  it("grandfathers existing organizations", () =>
    expect(effectiveCapacity(initialBilling())).toBe(Infinity));
  it.each(["past_due", "unpaid", "canceled", "incomplete", "paused"])(
    "blocks additions when %s",
    (status) =>
      expect(() =>
        assertCapacity({ ...initialBilling(), status, capacity: 10 }, 1),
      ).toThrow(),
  );
  it("allows exactly purchased capacity", () => {
    const state = { ...initialBilling(), status: "active", capacity: 10 };
    expect(() => assertCapacity(state, 9)).not.toThrow();
    expect(() => assertCapacity(state, 10)).toThrow();
  });
  it("prevents downgrades below members plus invitations", async () => {
    const { service } = setup(9, 2);
    await expect(service.manage("org", "subscribe", "starter")).rejects.toThrow(
      "Capacity",
    );
  });
  it("requires 50 seats for 31–49 members", async () => {
    const { service } = setup(31);
    await expect(
      service.manage("org", "subscribe", "growth"),
    ).rejects.toThrow();
    await service.manage("org", "subscribe", "scale", 50);
    expect((await service.summary("org")).capacity).toBe(50);
  });
  it("serializes competing seat reservations", async () => {
    const { store } = setup(9);
    let consumed = 0;
    await store.locked("org", async (u) => {
      u.record.state = { ...initialBilling(), capacity: 10, status: "active" };
      await u.save();
    });
    const add = () =>
      store.locked("org", async (u) => {
        assertCapacity(u.record.state, 9 + consumed);
        await Promise.resolve();
        consumed++;
      });
    const results = await Promise.allSettled([add(), add()]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(consumed).toBe(1);
  });
});
describe("webhook processing and lifecycle", () => {
  it("verifies authentic signatures and rejects tampering, absent and stale signatures", () => {
    const stripe = new Stripe("sk_test_local");
    const payload = JSON.stringify({
      id: "evt_local",
      object: "event",
      type: "invoice.paid",
    });
    const secret = "whsec_local";
    const signature = stripe.webhooks.generateTestHeaderString({
      payload,
      secret,
    });
    expect(stripe.webhooks.constructEvent(payload, signature, secret).id).toBe(
      "evt_local",
    );
    expect(() =>
      stripe.webhooks.constructEvent(payload + " ", signature, secret),
    ).toThrow();
    expect(() => stripe.webhooks.constructEvent(payload, "", secret)).toThrow();
    expect(() =>
      stripe.webhooks.constructEvent(
        payload,
        stripe.webhooks.generateTestHeaderString({
          payload,
          secret,
          timestamp: 1,
        }),
        secret,
      ),
    ).toThrow();
  });
  it("processes duplicate events once including concurrent deliveries", async () => {
    const { service, provider } = setup();
    await service.manage("org", "subscribe", "starter");
    const spy = vi.spyOn(provider, "snapshot");
    await Promise.all([
      service.reconcile("event", "mock_customer_org", "mock_subscription_org"),
      service.reconcile("event", "mock_customer_org", "mock_subscription_org"),
    ]);
    expect(spy).toHaveBeenCalledTimes(1);
  });
  it("uses canonical subscription state for delayed events and recovers on payment", async () => {
    const { store, service, provider } = setup();
    await service.manage("org", "subscribe", "starter");
    let status = "past_due";
    vi.spyOn(provider, "snapshot").mockImplementation(async (r) => ({
      ...r.state,
      status,
    }));
    await service.reconcile(
      "failed",
      "mock_customer_org",
      "mock_subscription_org",
    );
    expect(effectiveCapacity(store.records.get("org")!.state)).toBe(0);
    status = "active";
    await service.reconcile(
      "paid",
      "mock_customer_org",
      "mock_subscription_org",
    );
    await service.reconcile(
      "old_failure_delivered_late",
      "mock_customer_org",
      "mock_subscription_org",
    );
    expect((await service.summary("org")).status).toBe("active");
  });
  it("does not mark failed events and allows retries", async () => {
    const { store, service, provider } = setup();
    await service.manage("org", "subscribe", "starter");
    vi.spyOn(provider, "snapshot").mockRejectedValueOnce(
      new Error("Stripe timeout"),
    );
    await expect(
      service.reconcile("retry", "mock_customer_org", "mock_subscription_org"),
    ).rejects.toThrow();
    expect(store.events.has("retry")).toBe(false);
    await service.reconcile(
      "retry",
      "mock_customer_org",
      "mock_subscription_org",
    );
    expect(store.events.has("retry")).toBe(true);
  });
  it("ignores historical subscription IDs", async () => {
    const { service, provider } = setup();
    await service.manage("org", "subscribe", "starter");
    const spy = vi.spyOn(provider, "snapshot");
    await service.reconcile("old", "mock_customer_org", "sub_old");
    expect(spy).not.toHaveBeenCalled();
  });
  it("supports upgrades and safe downgrades", async () => {
    const { service } = setup();
    await service.manage("org", "subscribe", "starter");
    await service.manage("org", "subscribe", "scale", 50);
    expect((await service.summary("org")).capacity).toBe(50);
    await service.manage("org", "subscribe", "growth");
    expect((await service.summary("org")).capacity).toBe(30);
  });
  it("keeps access until cancellation completes and handles renewal", async () => {
    const { service, provider } = setup();
    await service.manage("org", "subscribe", "starter");
    const snapshot = vi.spyOn(provider, "snapshot");
    snapshot.mockImplementationOnce(async (r) => ({
      ...r.state,
      cancelAtPeriodEnd: true,
    }));
    await service.reconcile(
      "cancel_scheduled",
      "mock_customer_org",
      "mock_subscription_org",
    );
    expect(effectiveCapacity(await service.summary("org"))).toBe(10);
    snapshot.mockImplementationOnce(async (r) => ({
      ...r.state,
      status: "canceled",
    }));
    await service.reconcile(
      "canceled",
      "mock_customer_org",
      "mock_subscription_org",
    );
    expect(effectiveCapacity(await service.summary("org"))).toBe(0);
  });
  it("does not apply a package update when Stripe rejects payment", async () => {
    const { service, provider } = setup();
    await service.manage("org", "subscribe", "starter");
    vi.spyOn(provider, "change").mockRejectedValue(new Error("Payment failed"));
    await expect(
      service.manage("org", "subscribe", "growth"),
    ).rejects.toThrow();
    expect((await service.summary("org")).capacity).toBe(10);
  });
});
