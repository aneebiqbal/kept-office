import type { BillingState, Plan } from "./billing";
export type BillingSummary = BillingState & {
  members: number;
  reserved: number;
  subscribed: boolean;
};
export const planNames: Record<Plan, string> = {
  starter: "Starter",
  growth: "Growth",
  scale: "Scale",
};
export function subscriptionIsCurrent(billing: BillingSummary): boolean {
  return (
    billing.subscribed &&
    !["canceled", "incomplete_expired"].includes(billing.status)
  );
}
export function planAction(billing: BillingSummary, plan: Plan, seats: number) {
  const subscribed = subscriptionIsCurrent(billing);
  const same =
    subscribed && billing.plan === plan && billing.capacity === seats;
  if (same)
    return {
      label: "Current plan",
      disabled: true,
      reason: "Your organization is already on this plan.",
      kind: "current" as const,
    };
  if (
    !Number.isInteger(seats) ||
    (plan === "scale" && (seats < 50 || seats > 200))
  )
    return {
      label: "Select valid capacity",
      disabled: true,
      reason: "Scale requires 50 to 200 whole seats.",
      kind: "blocked" as const,
    };
  const committed = billing.members + billing.reserved;
  if (seats < committed)
    return {
      label: "Not enough seats",
      disabled: true,
      reason: `Requires at least ${committed} seats for members and pending invitations.`,
      kind: "blocked" as const,
    };
  if (
    subscribed &&
    (billing.status !== "active" ||
      billing.cancelAtPeriodEnd ||
      billing.pendingCapacity !== undefined)
  )
    return {
      label: "Manage current subscription",
      disabled: true,
      reason:
        billing.pendingCapacity !== undefined
          ? "A package change is awaiting payment."
          : "Resolve payment or scheduled cancellation in the billing portal first.",
      kind: "blocked" as const,
    };
  if (!subscribed)
    return {
      label: `Choose ${planNames[plan]}`,
      disabled: false,
      reason: "Continue securely with Stripe Checkout.",
      kind: "subscribe" as const,
    };
  const upgrade = seats > (billing.capacity ?? 0);
  return {
    label:
      billing.plan === plan
        ? upgrade
          ? "Increase seats"
          : "Reduce seats"
        : `${upgrade ? "Upgrade" : "Downgrade"} to ${planNames[plan]}`,
    disabled: false,
    reason: upgrade
      ? "Additional capacity is available after payment confirmation."
      : "All active members and pending invitations must fit.",
    kind: upgrade ? ("upgrade" as const) : ("downgrade" as const),
  };
}
export function formatMoney(amount: number, currency: string) {
  // Stripe charges PKR in paisa even when the host locale defaults to no decimals.
  const digits =
    currency.toUpperCase() === "PKR"
      ? 2
      : (new Intl.NumberFormat("en-PK", {
          style: "currency",
          currency,
        }).resolvedOptions().maximumFractionDigits ?? 2);
  return new Intl.NumberFormat("en-PK", {
    style: "currency",
    currency,
    currencyDisplay: "code",
    maximumFractionDigits: digits,
    minimumFractionDigits: 0,
  }).format(amount / 10 ** digits);
}
export function periodLabel(interval: string, count: number) {
  return count === 1 ? interval : `${count} ${interval}s`;
}
