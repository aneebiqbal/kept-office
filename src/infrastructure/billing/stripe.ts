import Stripe from "stripe";
import { getEnv } from "@/lib/env";
import type {
  BillingProvider,
  BillingRecord,
} from "@/application/billing-service";
import {
  initialBilling,
  planCapacity,
  type Plan,
} from "@/domain/billing/billing";
export function stripeClient() {
  return new Stripe(getEnv().STRIPE_SECRET_KEY!, {
    apiVersion: "2026-09-30.endive",
    maxNetworkRetries: 2,
    timeout: 15000,
  });
}
export function priceFor(plan: Plan) {
  const env = getEnv();
  return {
    starter: env.STRIPE_PRICE_STARTER,
    growth: env.STRIPE_PRICE_GROWTH,
    scale: env.STRIPE_PRICE_SCALE,
  }[plan]!;
}
const id = (v: string | { id: string } | null) =>
  typeof v === "string" ? v : v?.id;
export class StripeBillingProvider implements BillingProvider {
  constructor(private stripe: Stripe = stripeClient()) {}
  private returnUrl = `${getEnv().BILLING_BASE_URL}/settings/billing`;
  async catalog() {
    return Promise.all(
      (["starter", "growth", "scale"] as Plan[]).map(async (plan) => {
        const p = await this.stripe.prices.retrieve(priceFor(plan));
        return {
          plan,
          amount: p.unit_amount,
          currency: p.currency,
          interval: p.recurring?.interval ?? "",
          intervalCount: p.recurring?.interval_count ?? 1,
        };
      }),
    );
  }
  async customer(orgId: string) {
    return (
      await this.stripe.customers.create(
        { metadata: { kept_org_id: orgId } },
        { idempotencyKey: `kept:customer:${orgId}` },
      )
    ).id;
  }
  private async own(r: BillingRecord) {
    const c = await this.stripe.customers.retrieve(r.customerId!);
    if (c.deleted || c.metadata.kept_org_id !== r.orgId)
      throw new Error("Customer ownership mismatch");
  }
  private async validPrice(plan: Plan) {
    const prices = await Promise.all(
      (["starter", "growth", "scale"] as Plan[]).map((p) =>
        this.stripe.prices.retrieve(priceFor(p)),
      ),
    );
    const reference = prices[0];
    if (
      prices.some(
        (p) =>
          !p.active ||
          !p.recurring ||
          p.recurring.usage_type !== "licensed" ||
          p.billing_scheme !== "per_unit" ||
          p.transform_quantity ||
          p.currency !== reference.currency ||
          p.recurring.interval !== reference.recurring?.interval ||
          p.recurring.interval_count !== reference.recurring?.interval_count,
      )
    )
      throw new Error(
        "Prices must be active per-unit recurring licensed prices in the same currency and interval",
      );
    return prices[(["starter", "growth", "scale"] as Plan[]).indexOf(plan)].id;
  }
  async checkout(r: BillingRecord, plan: Plan, capacity: number) {
    await this.own(r);
    await this.validPrice(plan);
    const s = await this.stripe.checkout.sessions.create(
      {
        mode: "subscription",
        customer: r.customerId!,
        allowed_payment_method_types: ["card"],
        line_items: [
          { price: priceFor(plan), quantity: plan === "scale" ? capacity : 1 },
        ],
        client_reference_id: r.orgId,
        subscription_data: { metadata: { kept_org_id: r.orgId } },
        success_url: `${this.returnUrl}?checkout=success`,
        cancel_url: `${this.returnUrl}?checkout=canceled`,
      },
      { idempotencyKey: `kept:checkout:${r.orgId}:${r.state.checkoutAttempt}` },
    );
    if (!s.url) throw new Error("Checkout URL missing");
    return { id: s.id, url: s.url };
  }
  async checkoutStatus(checkoutId: string) {
    const s = await this.stripe.checkout.sessions.retrieve(checkoutId);
    return {
      open: s.status === "open",
      subscriptionId: id(s.subscription),
      customerId: id(s.customer),
      orgId: s.client_reference_id ?? undefined,
      url:
        s.status === "expired"
          ? this.returnUrl
          : s.status === "open"
            ? s.url
            : null,
    };
  }
  async portal(r: BillingRecord, cancel = false) {
    await this.own(r);
    const configuration = getEnv().STRIPE_PORTAL_CONFIGURATION!;
    const config =
      await this.stripe.billingPortal.configurations.retrieve(configuration);
    if (
      config.features.subscription_update.enabled ||
      (config.features.subscription_cancel.enabled &&
        config.features.subscription_cancel.mode !== "at_period_end")
    )
      throw new Error(
        "Portal configuration must disable package updates and cancel only at period end",
      );
    if (cancel) {
      if (!config.features.subscription_cancel.enabled)
        throw new Error(
          "Subscription cancellation must be enabled in the billing portal",
        );
      if (!r.subscriptionId) throw new Error("No subscription to cancel");
      const sub = await this.stripe.subscriptions.retrieve(r.subscriptionId);
      if (
        id(sub.customer) !== r.customerId ||
        sub.metadata.kept_org_id !== r.orgId
      )
        throw new Error("Subscription ownership mismatch");
    }
    const returnUrl = `${this.returnUrl}?portal=return`;
    return (
      await this.stripe.billingPortal.sessions.create({
        customer: r.customerId!,
        configuration,
        return_url: returnUrl,
        ...(cancel
          ? {
              flow_data: {
                type: "subscription_cancel" as const,
                subscription_cancel: { subscription: r.subscriptionId! },
                after_completion: {
                  type: "redirect" as const,
                  redirect: { return_url: returnUrl },
                },
              },
            }
          : {}),
      })
    ).url;
  }
  async change(r: BillingRecord, plan: Plan, capacity: number) {
    await this.own(r);
    await this.validPrice(plan);
    const current = await this.stripe.subscriptions.retrieve(r.subscriptionId!);
    if (
      id(current.customer) !== r.customerId ||
      current.metadata.kept_org_id !== r.orgId ||
      current.items.data.length !== 1
    )
      throw new Error("Subscription ownership mismatch");
    const result = await this.stripe.subscriptions.update(
      current.id,
      {
        items: [
          {
            id: current.items.data[0].id,
            price: priceFor(plan),
            quantity: plan === "scale" ? capacity : 1,
          },
        ],
        payment_behavior: "pending_if_incomplete",
        proration_behavior: "always_invoice",
        expand: ["latest_invoice"],
      },
      {
        idempotencyKey: `kept:update:${current.id}:${current.items.data[0].price.id}:${current.items.data[0].quantity}:${plan}:${capacity}:${current.latest_invoice && (typeof current.latest_invoice === "string" ? current.latest_invoice : current.latest_invoice.id)}`,
      },
    );
    return result.pending_update && typeof result.latest_invoice === "object"
      ? (result.latest_invoice?.hosted_invoice_url ?? null)
      : null;
  }
  async snapshot(r: BillingRecord, subscriptionId: string) {
    await this.own(r);
    const sub = await this.stripe.subscriptions.retrieve(subscriptionId);
    if (
      id(sub.customer) !== r.customerId ||
      sub.metadata.kept_org_id !== r.orgId ||
      sub.items.data.length !== 1
    )
      throw new Error("Subscription ownership mismatch");
    const item = sub.items.data[0];
    const plan = (["starter", "growth", "scale"] as Plan[]).find(
      (p) => priceFor(p) === item.price.id,
    );
    if (!plan || (plan !== "scale" && item.quantity !== 1))
      throw new Error("Unrecognized subscription price or quantity");
    const capacity = planCapacity(
      plan,
      plan === "scale" ? (item.quantity ?? undefined) : undefined,
    );
    let pendingCapacity: number | undefined;
    const pendingItem = sub.pending_update?.subscription_items?.[0];
    if (pendingItem) {
      const pendingPrice =
        typeof pendingItem.price === "string"
          ? pendingItem.price
          : pendingItem.price?.id;
      const pendingPlan = (["starter", "growth", "scale"] as Plan[]).find(
        (p) => priceFor(p) === pendingPrice,
      );
      if (pendingPlan)
        pendingCapacity = planCapacity(
          pendingPlan,
          pendingPlan === "scale"
            ? (pendingItem.quantity ?? undefined)
            : undefined,
        );
    }
    return {
      ...initialBilling(),
      plan,
      capacity,
      pendingCapacity,
      status: sub.pause_collection ? "paused" : sub.status,
      cancelAtPeriodEnd: sub.cancel_at_period_end || sub.cancel_at != null,
      periodEnd:
        sub.ended_at ??
        (sub.cancel_at != null
          ? Math.min(item.current_period_end, sub.cancel_at)
          : item.current_period_end),
    };
  }
}
export function eventSubscription(
  event: Stripe.Event,
): { customer: string; subscription: string } | null {
  if (event.type.startsWith("customer.subscription.")) {
    const sub = event.data.object as Stripe.Subscription;
    const customer = id(sub.customer);
    return customer ? { customer, subscription: sub.id } : null;
  }
  if (
    event.type === "checkout.session.completed" ||
    event.type === "checkout.session.async_payment_succeeded"
  ) {
    const s = event.data.object as Stripe.Checkout.Session;
    const customer = id(s.customer),
      subscription = id(s.subscription);
    return customer && subscription ? { customer, subscription } : null;
  }
  if (event.type.startsWith("invoice.")) {
    const invoice = event.data.object as Stripe.Invoice;
    const customer = id(invoice.customer),
      subscription = id(
        invoice.parent?.subscription_details?.subscription ?? null,
      );
    return customer && subscription ? { customer, subscription } : null;
  }
  return null;
}
