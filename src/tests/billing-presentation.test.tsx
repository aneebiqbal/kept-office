import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { initialBilling } from "@/domain/billing/billing";
import {
  planAction,
  formatMoney,
  type BillingSummary,
} from "@/domain/billing/presentation";
import { BillingClient } from "@/app/(app)/settings/billing/billing-client";
const paid: BillingSummary = {
  ...initialBilling(),
  plan: "starter",
  status: "active",
  capacity: 10,
  periodEnd: 2000000000,
  members: 3,
  reserved: 1,
  subscribed: true,
};
const prices = [
  {
    plan: "starter" as const,
    amount: 300000,
    currency: "pkr",
    interval: "month",
    intervalCount: 1,
  },
  {
    plan: "growth" as const,
    amount: 750000,
    currency: "pkr",
    interval: "month",
    intervalCount: 1,
  },
  {
    plan: "scale" as const,
    amount: 20000,
    currency: "pkr",
    interval: "month",
    intervalCount: 1,
  },
];
describe("subscription-aware billing presentation", () => {
  it("disables buying the same paid plan", () =>
    expect(planAction(paid, "starter", 10)).toMatchObject({
      label: "Current plan",
      disabled: true,
      kind: "current",
    }));
  it("labels upgrades and downgrades clearly", () => {
    expect(planAction(paid, "growth", 30).label).toBe("Upgrade to Growth");
    expect(
      planAction({ ...paid, plan: "growth", capacity: 30 }, "starter", 10)
        .label,
    ).toBe("Downgrade to Starter");
  });
  it("allows updating Scale seats while rejecting an unchanged quantity", () => {
    const scale = { ...paid, plan: "scale" as const, capacity: 100 };
    expect(planAction(scale, "scale", 100).disabled).toBe(true);
    expect(planAction(scale, "scale", 120).label).toBe("Increase seats");
    expect(planAction(scale, "scale", 60).label).toBe("Reduce seats");
  });
  it("explains blocked downgrades using committed seats", () =>
    expect(
      planAction({ ...paid, members: 9, reserved: 2 }, "starter", 10),
    ).toMatchObject({ disabled: true }));
  it("blocks plan changes during pending payment", () =>
    expect(
      planAction({ ...paid, pendingCapacity: 30 }, "growth", 30),
    ).toMatchObject({ disabled: true }));
  it("formats the actual PKR price and Scale total", () => {
    expect(formatMoney(300000, "pkr")).toContain("3,000");
    expect(formatMoney(300000, "pkr")).not.toContain("300,000");
    expect(formatMoney(100, "jpy")).toContain("100");
    expect(formatMoney(20000 * 50, "pkr")).toContain("10,000");
  });
  it("renders active Starter with renewal, available seats and a disabled current-plan button", () => {
    const html = renderToStaticMarkup(
      <BillingClient billing={paid} prices={prices} mock={false} />,
    );
    expect(html).toContain("Current plan");
    expect(html).toMatch(/<button[^>]*disabled[^>]*>Current plan<\/button>/);
    expect(html).toContain("Next renewal");
    expect(html).toContain("Available seats");
    expect(html).toContain("Upgrade to Growth");
    expect(html).not.toContain("Change package");
  });
  it("offers cancellation and displays the scheduled end without promising renewal", () => {
    const active = renderToStaticMarkup(
      <BillingClient billing={paid} prices={prices} mock={false} />,
    );
    expect(active).toContain("Cancel subscription");
    const scheduled = renderToStaticMarkup(
      <BillingClient
        billing={{ ...paid, cancelAtPeriodEnd: true }}
        prices={prices}
        mock={false}
      />,
    );
    expect(scheduled).toContain("Cancellation scheduled");
    expect(scheduled).toContain("Access until");
    expect(scheduled).not.toContain("Next renewal");
    expect(scheduled).not.toMatch(/<button[^>]*>Cancel subscription<\/button>/);
  });
  it("keeps invoice access and resubscription after the subscription ends", () => {
    const html = renderToStaticMarkup(
      <BillingClient
        billing={{ ...paid, status: "canceled", cancelAtPeriodEnd: true }}
        prices={prices}
        mock={false}
      />,
    );
    expect(html).toContain("Members and workspace data are preserved");
    expect(html).toContain("Manage payment methods &amp; invoices");
    expect(html).toContain("Choose Starter");
    expect(html).not.toContain("Cancellation scheduled");
    expect(html).not.toContain("Next renewal");
  });
  it("does not claim a successful payment based on a return URL alone", () => {
    const html = renderToStaticMarkup(
      <BillingClient
        billing={{ ...paid, status: "trialing", subscribed: false }}
        prices={prices}
        mock={false}
        checkoutReturn
      />,
    );
    expect(html).toContain("Confirming your payment");
    expect(html).not.toContain("Payment confirmed");
  });
  it("shows confirmation when canonical subscription is active", () =>
    expect(
      renderToStaticMarkup(
        <BillingClient
          billing={paid}
          prices={prices}
          mock={false}
          checkoutReturn
        />,
      ),
    ).toContain("Payment confirmed"));
});
