import { can } from "@/application/authorization";
import {
  initialBilling,
  paymentRequired,
  planCapacity,
  type BillingState,
  type Plan,
} from "@/domain/billing/billing";
export interface BillingRecord {
  orgId: string;
  customerId: string | null;
  subscriptionId: string | null;
  state: BillingState;
}
export interface BillingUnit {
  record: BillingRecord;
  usage(): Promise<{ members: number; reserved: number }>;
  save(): Promise<void>;
  seen(id: string): Promise<boolean>;
  mark(id: string): Promise<void>;
}
export interface BillingStore {
  locked<T>(orgId: string, fn: (unit: BillingUnit) => Promise<T>): Promise<T>;
  /** Non-locking read of the billing record (no transaction / advisory lock). */
  readState(orgId: string): Promise<BillingRecord | null>;
  orgForCustomer(customer: string): Promise<string | null>;
}
export interface BillingPrice {
  plan: Plan;
  amount: number | null;
  currency: string;
  interval: string;
  intervalCount: number;
}
export interface BillingProvider {
  catalog(): Promise<BillingPrice[]>;
  customer(orgId: string): Promise<string>;
  checkout(
    record: BillingRecord,
    plan: Plan,
    capacity: number,
  ): Promise<{ id: string; url: string }>;
  checkoutStatus(id: string): Promise<{
    open: boolean;
    url: string | null;
    subscriptionId?: string;
    customerId?: string;
    orgId?: string;
  }>;
  portal(record: BillingRecord, cancel?: boolean): Promise<string>;
  change(
    record: BillingRecord,
    plan: Plan,
    capacity: number,
  ): Promise<string | null>;
  snapshot(
    record: BillingRecord,
    subscriptionId: string,
  ): Promise<BillingState>;
}
export function authorizeBilling(
  person: { id: string; orgId: string | null; role: string; active: boolean },
  orgId: string,
) {
  if (
    !person.active ||
    person.orgId !== orgId ||
    !can(person, "billing:manage")
  )
    throw new Error("Forbidden");
}
export class BillingService {
  constructor(
    private store: BillingStore,
    private provider: BillingProvider,
  ) {}
  async catalog() {
    return this.provider.catalog();
  }
  async simulateTrialExpiry(orgId: string) {
    return this.store.locked(orgId, async (u) => {
      if (
        u.record.subscriptionId ||
        !u.record.state.requirePaymentAfterTrial ||
        u.record.state.status !== "trialing"
      )
        throw new Error(
          "Only an unpaid local organization trial can be expired",
        );
      u.record.state.periodEnd = Math.floor(Date.now() / 1000) - 1;
      await u.save();
    });
  }
  async requiresPayment(orgId: string) {
    // Read-only check: no transaction or advisory lock is needed, and the
    // result still reflects the current billing row (no caching).
    const record = await this.store.readState(orgId);
    return paymentRequired(record ? record.state : initialBilling());
  }
  async refresh(orgId: string) {
    await this.store.locked(orgId, async (u) => {
      const r = u.record;
      let subscriptionId = r.subscriptionId;
      if (!subscriptionId && r.state.checkoutId) {
        const checkout = await this.provider.checkoutStatus(r.state.checkoutId);
        if (checkout.subscriptionId) {
          if (checkout.customerId !== r.customerId || checkout.orgId !== orgId)
            throw new Error("Checkout ownership mismatch");
          subscriptionId = checkout.subscriptionId;
        } else if (!checkout.open && checkout.url) {
          delete r.state.checkoutId;
          r.state.checkoutAttempt++;
          await u.save();
        }
      }
      if (subscriptionId) {
        if (r.state.retiredSubscriptions?.includes(subscriptionId))
          throw new Error("Historical subscription cannot be reactivated");
        const snapshot = await this.provider.snapshot(r, subscriptionId);
        r.subscriptionId = subscriptionId;
        r.state = {
          ...r.state,
          ...snapshot,
          checkoutAttempt: r.state.checkoutAttempt,
          checkoutId: undefined,
        };
        await u.save();
      }
    });
    return this.summary(orgId);
  }
  async summary(orgId: string) {
    return this.store.locked(orgId, async (u) => ({
      ...u.record.state,
      ...(await u.usage()),
      subscribed: !!u.record.subscriptionId,
    }));
  }
  async manage(
    orgId: string,
    action: "portal" | "cancel" | "subscribe",
    plan?: Plan,
    capacity?: number,
  ) {
    if (action === "subscribe") {
      const seats = planCapacity(plan!, capacity);
      // Commit the customer mapping before creating Checkout. Webhooks arriving
      // during Checkout then find the mapping and wait for the organization lock.
      await this.store.locked(orgId, async (u) => {
        const usage = await u.usage();
        if (seats < usage.members + usage.reserved)
          throw new Error(
            "Capacity must cover active members and pending invitations",
          );
        if (!u.record.customerId) {
          u.record.customerId = await this.provider.customer(orgId);
          await u.save();
        }
      });
    }
    return this.store.locked(orgId, async (u) => {
      const r = u.record;
      if (action === "portal" || action === "cancel") {
        if (!r.customerId)
          throw new Error("Subscribe before opening the billing portal");
        if (action === "cancel") {
          if (!r.subscriptionId) throw new Error("No subscription to cancel");
          r.state = {
            ...r.state,
            ...(await this.provider.snapshot(r, r.subscriptionId)),
            checkoutAttempt: r.state.checkoutAttempt,
          };
          if (["canceled", "incomplete_expired"].includes(r.state.status))
            throw new Error("This subscription has already ended");
          await u.save();
          // The hosted flow confirms cancellation; creating its URL does not cancel Stripe.
          return this.provider.portal(r, !r.state.cancelAtPeriodEnd);
        }
        return this.provider.portal(r);
      }
      const seats = planCapacity(plan!, capacity);
      const usage = await u.usage();
      if (seats < usage.members + usage.reserved)
        throw new Error(
          "Capacity must cover active members and pending invitations",
        );
      if (r.subscriptionId) {
        r.state = {
          ...r.state,
          ...(await this.provider.snapshot(r, r.subscriptionId)),
          checkoutAttempt: r.state.checkoutAttempt,
        };
        if (!["canceled", "incomplete_expired"].includes(r.state.status)) {
          if (r.state.pendingCapacity !== undefined)
            throw new Error(
              "A package change is awaiting payment. Complete or resolve its invoice first.",
            );
          if (r.state.status !== "active" || r.state.cancelAtPeriodEnd)
            throw new Error(
              "Resolve payment or cancellation in the billing portal before changing packages",
            );
          if (r.state.plan === plan && r.state.capacity === seats) {
            await u.save();
            return null; // A repeated current-plan request must never create an invoice.
          }
          r.state.pendingCapacity = seats;
          await u.save();
          const url = await this.provider.change(r, plan!, seats);
          r.state = {
            ...r.state,
            ...(await this.provider.snapshot(r, r.subscriptionId)),
            checkoutAttempt: r.state.checkoutAttempt,
          };
          await u.save();
          return url;
        }
        r.state.retiredSubscriptions = [
          ...(r.state.retiredSubscriptions ?? []),
          r.subscriptionId,
        ];
        r.subscriptionId = null;
        r.state.checkoutAttempt++;
        delete r.state.checkoutId;
      }
      if (r.state.checkoutId) {
        const checkout = await this.provider.checkoutStatus(r.state.checkoutId);
        if (checkout.open) return checkout.url;
        // Completion must be reconciled by the webhook before another checkout.
        if (!checkout.url)
          throw new Error("Checkout is processing. Refresh shortly.");
        r.state.checkoutAttempt++;
      }
      const session = await this.provider.checkout(r, plan!, seats);
      r.state.checkoutId = session.id;
      await u.save();
      return session.url;
    });
  }
  async reconcile(eventId: string, customer: string, subscription: string) {
    const orgId = await this.store.orgForCustomer(customer);
    if (!orgId) return; // Unrelated Stripe customers are never provisioned.
    await this.store.locked(orgId, async (u) => {
      const r = u.record;
      if (await u.seen(eventId)) return;
      if (r.customerId !== customer)
        throw new Error("Customer ownership mismatch");
      if (
        r.state.retiredSubscriptions?.includes(subscription) ||
        (r.subscriptionId && r.subscriptionId !== subscription)
      ) {
        // Ignore historical events after a replacement subscription is attached.
        await u.mark(eventId);
        return;
      }
      const state = await this.provider.snapshot(r, subscription);
      r.subscriptionId = subscription;
      r.state = {
        ...r.state,
        ...state,
        checkoutId: undefined,
        checkoutAttempt: r.state.checkoutAttempt,
      };
      await u.save();
      await u.mark(eventId);
    });
  }
}
export const newBillingRecord = (orgId: string): BillingRecord => ({
  orgId,
  customerId: null,
  subscriptionId: null,
  state: initialBilling(),
});
