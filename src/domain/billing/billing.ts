export type Plan = "starter" | "growth" | "scale";
export interface BillingState {
  plan: Plan | null;
  capacity: number | null;
  status: string;
  cancelAtPeriodEnd: boolean;
  periodEnd: number | null;
  checkoutId?: string;
  checkoutAttempt: number;
  pendingCapacity?: number;
  retiredSubscriptions?: string[];
  requirePaymentAfterTrial?: boolean;
}
export const initialBilling = (): BillingState => ({
  plan: null,
  capacity: null,
  status: "legacy",
  cancelAtPeriodEnd: false,
  periodEnd: null,
  checkoutAttempt: 0,
});
export function planCapacity(plan: Plan, capacity?: number): number {
  if (plan === "starter" && (capacity === undefined || capacity === 10))
    return 10;
  if (plan === "growth" && (capacity === undefined || capacity === 30))
    return 30;
  if (
    plan === "scale" &&
    Number.isInteger(capacity) &&
    capacity! >= 50 &&
    capacity! <= 200
  )
    return capacity!;
  throw new Error("Invalid plan or capacity");
}
export function effectiveCapacity(state: BillingState): number {
  if (state.status === "legacy") return Infinity;
  // Existing members keep access; non-paying subscriptions cannot add seats.
  if (!["active", "trialing"].includes(state.status)) return 0;
  if (
    state.status === "trialing" &&
    state.periodEnd &&
    state.periodEnd * 1000 < Date.now()
  )
    return 0;
  return Math.min(state.capacity ?? 0, state.pendingCapacity ?? Infinity);
}
export function assertCapacity(
  state: BillingState,
  usage: number,
  additional = 1,
): void {
  if (usage + additional > effectiveCapacity(state))
    throw new Error(
      "Member capacity reached. Ask a billing administrator to update the subscription.",
    );
}

/** Only newly opted-in organizations are gated; historical tenants are unchanged. */
export function paymentRequired(
  state: BillingState,
  now = Date.now(),
): boolean {
  if (!state.requirePaymentAfterTrial) return false;
  if (state.status === "active") return false;
  if (
    state.status === "trialing" &&
    state.periodEnd !== null &&
    state.periodEnd * 1000 > now
  )
    return false;
  return true;
}
export function organizationTrial(
  plan: Plan,
  capacity: number | undefined,
  now = Date.now(),
): BillingState {
  return {
    ...initialBilling(),
    plan,
    capacity: planCapacity(plan, capacity),
    status: "trialing",
    periodEnd: Math.floor(now / 1000) + 14 * 86400,
    requirePaymentAfterTrial: true,
  };
}
