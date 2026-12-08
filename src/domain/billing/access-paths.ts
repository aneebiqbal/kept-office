/** Billing recovery, sign-in and organization setup must remain reachable. */
export function billingRecoveryPath(path: string): boolean {
  return (
    path === "/settings/billing" ||
    path === "/billing-required" ||
    path === "/onboarding" ||
    path === "/api/organizations" ||
    path === "/api/billing" ||
    path.startsWith("/api/billing/") ||
    path === "/api/auth" ||
    path.startsWith("/api/auth/") ||
    path === "/api/webhooks/stripe"
  );
}
