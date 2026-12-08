import {
  newBillingRecord,
  type BillingRecord,
  type BillingStore,
  type BillingUnit,
  type BillingProvider,
} from "@/application/billing-service";
import { initialBilling, type Plan } from "@/domain/billing/billing";
export class MockBillingStore implements BillingStore {
  records = new Map<string, BillingRecord>();
  events = new Set<string>();
  private queues = new Map<string, Promise<unknown>>();
  constructor(
    private usageFor: (
      orgId: string,
    ) => Promise<{ members: number; reserved: number }>,
  ) {}
  async orgForCustomer(customer: string) {
    return (
      [...this.records.values()].find((r) => r.customerId === customer)
        ?.orgId ?? null
    );
  }
  async readState(orgId: string): Promise<BillingRecord | null> {
    const record = this.records.get(orgId);
    return record ? structuredClone(record) : null;
  }
  async locked<T>(
    orgId: string,
    fn: (u: BillingUnit) => Promise<T>,
  ): Promise<T> {
    const previous = this.queues.get(orgId) ?? Promise.resolve();
    const next = previous
      .catch(() => {})
      .then(async () => {
        const record = structuredClone(
          this.records.get(orgId) ?? newBillingRecord(orgId),
        );
        const marked: string[] = [];
        const result = await fn({
          record,
          usage: () => this.usageFor(orgId),
          save: async () => {},
          seen: async (id) => this.events.has(id),
          mark: async (id) => {
            marked.push(id);
          },
        });
        this.records.set(orgId, record);
        marked.forEach((id) => this.events.add(id));
        return result;
      });
    this.queues.set(orgId, next);
    try {
      return await next;
    } finally {
      if (this.queues.get(orgId) === next) this.queues.delete(orgId);
    }
  }
}
export class MockBillingProvider implements BillingProvider {
  async catalog() {
    return [];
  }
  async customer(orgId: string) {
    return `mock_customer_${orgId}`;
  }
  async checkout(r: BillingRecord, plan: Plan, capacity: number) {
    r.subscriptionId = `mock_subscription_${r.orgId}${r.state.checkoutAttempt ? `_${r.state.checkoutAttempt}` : ""}`;
    r.state = {
      ...initialBilling(),
      requirePaymentAfterTrial: r.state.requirePaymentAfterTrial,
      retiredSubscriptions: r.state.retiredSubscriptions,
      checkoutAttempt: r.state.checkoutAttempt,
      plan,
      capacity,
      status: "active",
      periodEnd: Math.floor(Date.now() / 1000) + 30 * 86400,
    };
    return { id: "mock_checkout", url: "/settings/billing?mock=1" };
  }
  async checkoutStatus(): ReturnType<BillingProvider["checkoutStatus"]> {
    return { open: false, url: "/settings/billing" };
  }
  async portal(r: BillingRecord, cancel = false) {
    if (cancel) r.state.cancelAtPeriodEnd = true;
    return "/settings/billing?portal=return";
  }
  async change(r: BillingRecord, plan: Plan, capacity: number) {
    r.state = { ...r.state, plan, capacity, pendingCapacity: undefined };
    return null;
  }
  async snapshot(r: BillingRecord): Promise<BillingRecord["state"]> {
    return { ...r.state, pendingCapacity: undefined };
  }
}
