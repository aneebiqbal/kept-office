import type Stripe from "stripe";
import { beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("@/lib/env", () => ({
  getEnv: () => ({
    BILLING_BASE_URL: "http://localhost:3000",
    STRIPE_PRICE_STARTER: "price_starter",
    STRIPE_PRICE_GROWTH: "price_growth",
    STRIPE_PRICE_SCALE: "price_scale",
    STRIPE_PORTAL_CONFIGURATION: "bpc_local",
  }),
}));
import { StripeBillingProvider } from "@/infrastructure/billing/stripe";
import { newBillingRecord } from "@/application/billing-service";
const r = () => ({
  ...newBillingRecord("org"),
  customerId: "cus_org",
  subscriptionId: "sub_org",
});
const sub = () => ({
  id: "sub_org",
  customer: "cus_org",
  metadata: { kept_org_id: "org" },
  items: {
    data: [
      {
        id: "si_org",
        price: { id: "price_starter" },
        quantity: 1,
        current_period_end: 2000000000,
      },
    ],
  },
  status: "active",
  cancel_at_period_end: false,
  pending_update: null,
});
const customer = vi.fn(),
  subscription = vi.fn(),
  update = vi.fn(),
  configuration = vi.fn(),
  price = vi.fn(),
  portalSession = vi.fn();
function provider() {
  return new StripeBillingProvider({
    prices: { retrieve: price },
    customers: { retrieve: customer },
    subscriptions: { retrieve: subscription, update },
    billingPortal: {
      configurations: { retrieve: configuration },
      sessions: { create: portalSession },
    },
  } as unknown as Stripe);
}
describe("Stripe ownership and canonical subscription adapter", () => {
  beforeEach(() => {
    update.mockReset();
    portalSession
      .mockReset()
      .mockResolvedValue({ url: "https://billing.stripe.com/test" });
    configuration.mockResolvedValue({
      features: {
        subscription_update: { enabled: false },
        subscription_cancel: { enabled: true, mode: "at_period_end" },
      },
    });
    price.mockImplementation(async (id: string) => ({
      id,
      active: true,
      currency: "pkr",
      billing_scheme: "per_unit",
      recurring: {
        usage_type: "licensed",
        interval: "month",
        interval_count: 1,
      },
    }));
    customer.mockResolvedValue({
      id: "cus_org",
      metadata: { kept_org_id: "org" },
    });
    subscription.mockResolvedValue(sub());
  });
  it("rejects Stripe customers mapped to another organization", async () => {
    customer.mockResolvedValue({
      id: "cus_org",
      metadata: { kept_org_id: "foreign" },
    });
    await expect(provider().snapshot(r(), "sub_org")).rejects.toThrow(
      "ownership",
    );
  });
  it("rejects subscriptions belonging to another customer", async () => {
    subscription.mockResolvedValue({ ...sub(), customer: "cus_foreign" });
    await expect(provider().snapshot(r(), "sub_org")).rejects.toThrow(
      "ownership",
    );
  });
  it("rejects subscriptions with foreign organization metadata", async () => {
    subscription.mockResolvedValue({
      ...sub(),
      metadata: { kept_org_id: "foreign" },
    });
    await expect(provider().snapshot(r(), "sub_org")).rejects.toThrow(
      "ownership",
    );
  });
  it("rejects unknown prices and invalid Scale capacity", async () => {
    subscription.mockResolvedValue({
      ...sub(),
      items: { data: [{ price: { id: "price_foreign" }, quantity: 1 }] },
    });
    await expect(provider().snapshot(r(), "sub_org")).rejects.toThrow(
      "Unrecognized",
    );
    subscription.mockResolvedValue({
      ...sub(),
      items: { data: [{ price: { id: "price_scale" }, quantity: 49 }] },
    });
    await expect(provider().snapshot(r(), "sub_org")).rejects.toThrow(
      "capacity",
    );
  });
  it("keeps pending downgrade capacity reserved until confirmed or expired", async () => {
    subscription.mockResolvedValue({
      ...sub(),
      pending_update: {
        subscription_items: [{ price: "price_growth", quantity: 1 }],
      },
    });
    expect(await provider().snapshot(r(), "sub_org")).toMatchObject({
      capacity: 10,
      pendingCapacity: 30,
    });
  });
  it("keeps successful paid changes in Kept instead of redirecting to a paid invoice", async () => {
    update.mockResolvedValue({
      ...sub(),
      latest_invoice: { hosted_invoice_url: "https://invoice.stripe.com/paid" },
    });
    expect(await provider().change(r(), "growth", 30)).toBeNull();
    expect(update).toHaveBeenCalledWith(
      "sub_org",
      expect.objectContaining({
        payment_behavior: "pending_if_incomplete",
        proration_behavior: "always_invoice",
      }),
      expect.any(Object),
    );
  });
  it("opens the hosted invoice when a pending change requires payment", async () => {
    update.mockResolvedValue({
      ...sub(),
      pending_update: { expires_at: 2000000000 },
      latest_invoice: {
        hosted_invoice_url: "https://invoice.stripe.com/action-required",
      },
    });
    expect(await provider().change(r(), "growth", 30)).toBe(
      "https://invoice.stripe.com/action-required",
    );
  });
  it("opens the hosted cancellation flow for the stored subscription without canceling it", async () => {
    expect(await provider().portal(r(), true)).toBe(
      "https://billing.stripe.com/test",
    );
    expect(portalSession).toHaveBeenCalledWith(
      expect.objectContaining({
        customer: "cus_org",
        configuration: "bpc_local",
        return_url: "http://localhost:3000/settings/billing?portal=return",
        flow_data: {
          type: "subscription_cancel",
          subscription_cancel: { subscription: "sub_org" },
          after_completion: {
            type: "redirect",
            redirect: {
              return_url:
                "http://localhost:3000/settings/billing?portal=return",
            },
          },
        },
      }),
    );
    expect(update).not.toHaveBeenCalled();
  });
  it.each(["immediately", "disabled"])(
    "rejects unsafe cancellation configuration: %s",
    async (mode) => {
      configuration.mockResolvedValue({
        features: {
          subscription_update: { enabled: false },
          subscription_cancel: { enabled: mode !== "disabled", mode },
        },
      });
      await expect(provider().portal(r(), true)).rejects.toThrow();
      expect(portalSession).not.toHaveBeenCalled();
    },
  );
  it("rejects a foreign subscription before creating a cancellation portal", async () => {
    subscription.mockResolvedValue({ ...sub(), customer: "cus_other" });
    await expect(provider().portal(r(), true)).rejects.toThrow("ownership");
    expect(portalSession).not.toHaveBeenCalled();
  });
  it("recognizes timestamp-based cancellation and the actual ended date", async () => {
    subscription.mockResolvedValue({ ...sub(), cancel_at: 1900000000 });
    expect(await provider().snapshot(r(), "sub_org")).toMatchObject({
      status: "active",
      cancelAtPeriodEnd: true,
      periodEnd: 1900000000,
    });
    subscription.mockResolvedValue({
      ...sub(),
      status: "canceled",
      ended_at: 1800000000,
    });
    expect(await provider().snapshot(r(), "sub_org")).toMatchObject({
      status: "canceled",
      periodEnd: 1800000000,
    });
  });
  it("prevents portal configurations that bypass capacity validation", async () => {
    configuration.mockResolvedValue({
      features: {
        subscription_update: { enabled: true },
        subscription_cancel: { enabled: true, mode: "at_period_end" },
      },
    });
    await expect(provider().portal(r())).rejects.toThrow(
      "disable package updates",
    );
  });
});
