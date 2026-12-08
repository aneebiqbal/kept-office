import { BillingService } from "@/application/billing-service";
import { getEnv } from "@/lib/env";
import { getContainer } from "@/config/container";
import { MockBillingProvider, MockBillingStore } from "./mock";
import { PostgresBillingStore } from "./store";
import { StripeBillingProvider } from "./stripe";
const mockRuntime = globalThis as typeof globalThis & { keptMockBillingStore?: MockBillingStore };
export const mockBillingStore = mockRuntime.keptMockBillingStore ??= new MockBillingStore(async (orgId) => {
  const repos = getContainer().repositories;
  const people = await repos.people.getByOrgId(orgId);
  const invites = await repos.invites.getByOrgId(orgId);
  return {
    members: people.filter((p) => p.active).length,
    reserved: invites.filter(
      (i) =>
        !i.acceptedAt &&
        !i.revokedAt &&
        i.expiresAt > new Date() &&
        !people.some(
          (p) => p.active && p.email.toLowerCase() === i.email.toLowerCase(),
        ),
    ).length,
  };
});
export function billingService() {
  const mock = getEnv().BILLING_PROVIDER !== "stripe";
  return new BillingService(
    getEnv().APP_DATA_MODE === "mock"
      ? mockBillingStore
      : new PostgresBillingStore(),
    mock ? new MockBillingProvider() : new StripeBillingProvider(),
  );
}
