import { describe, expect, it, vi } from "vitest";
import {
  BillingService,
  type BillingRecord,
  type BillingStore,
  type BillingUnit,
} from "@/application/billing-service";
import { MockBillingProvider } from "@/infrastructure/billing/mock";
import { initialBilling } from "@/domain/billing/billing";

type StoreSpy = BillingStore & {
  readState: ReturnType<typeof vi.fn>;
  locked: ReturnType<typeof vi.fn>;
};

function fakeStore(record: BillingRecord | null): StoreSpy {
  return {
    readState: vi.fn(async () => record),
    locked: vi.fn(
      async (_orgId: string, fn: (unit: BillingUnit) => Promise<unknown>) =>
        fn({} as BillingUnit),
    ),
    orgForCustomer: vi.fn(async () => null),
  } as unknown as StoreSpy;
}

function record(state: BillingRecord["state"]): BillingRecord {
  return { orgId: "org", customerId: null, subscriptionId: null, state };
}

describe("BillingService.requiresPayment", () => {
  it("reads billing state without taking the advisory lock / transaction", async () => {
    const store = fakeStore(record({ ...initialBilling(), status: "active" }));
    const service = new BillingService(store, new MockBillingProvider());

    await expect(service.requiresPayment("org")).resolves.toBe(false);

    expect(store.readState).toHaveBeenCalledWith("org");
    expect(store.locked).not.toHaveBeenCalled();
  });

  it("treats a missing record as legacy (no payment required)", async () => {
    const store = fakeStore(null);
    const service = new BillingService(store, new MockBillingProvider());

    await expect(service.requiresPayment("org")).resolves.toBe(false);
    expect(store.readState).toHaveBeenCalledTimes(1);
  });

  it("still enforces an expired trial", async () => {
    const store = fakeStore(
      record({
        ...initialBilling(),
        status: "trialing",
        requirePaymentAfterTrial: true,
        periodEnd: Math.floor(Date.now() / 1000) - 10,
      }),
    );
    const service = new BillingService(store, new MockBillingProvider());

    await expect(service.requiresPayment("org")).resolves.toBe(true);
  });
});
