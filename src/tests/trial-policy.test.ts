import { describe, it, expect } from "vitest";
import {
  initialBilling,
  organizationTrial,
  paymentRequired,
} from "@/domain/billing/billing";
import { billingRecoveryPath } from "@/domain/billing/access-paths";
import { newWorkspaceInput } from "@/application/organization-onboarding";
import { BillingService } from "@/application/billing-service";
import {
  MockBillingStore,
  MockBillingProvider,
} from "@/infrastructure/billing/mock";
describe("14-day organization trial and payment gate", () => {
  const now = Date.UTC(2026, 9, 29);
  it("starts a 14-day trial without a customer or subscription", () => {
    const trial = organizationTrial("growth", undefined, now);
    expect(trial).toMatchObject({
      plan: "growth",
      capacity: 30,
      status: "trialing",
      requirePaymentAfterTrial: true,
    });
    expect(trial.periodEnd).toBe(now / 1000 + 14 * 86400);
    expect(paymentRequired(trial, now)).toBe(false);
  });
  it("requires payment at the exact expiry boundary", () => {
    const trial = organizationTrial("starter", undefined, now);
    expect(paymentRequired(trial, trial.periodEnd! * 1000 - 1)).toBe(false);
    expect(paymentRequired(trial, trial.periodEnd! * 1000)).toBe(true);
  });
  it("preserves legacy organizations including old expired trials", () => {
    expect(paymentRequired(initialBilling())).toBe(false);
    expect(
      paymentRequired({
        ...initialBilling(),
        status: "trialing",
        periodEnd: 1,
      }),
    ).toBe(false);
  });
  it.each(["past_due", "canceled", "unpaid", "incomplete", "paused"])(
    "blocks opted-in organization when %s",
    (status) =>
      expect(
        paymentRequired({
          ...organizationTrial("starter", undefined, now),
          status,
        }),
      ).toBe(true),
  );
  it("restores access only to an active subscription", () =>
    expect(
      paymentRequired({
        ...organizationTrial("starter", undefined, now),
        status: "active",
      }),
    ).toBe(false));
  it.each([
    "/settings/billing",
    "/billing-required",
    "/api/billing",
    "/api/auth/signin",
    "/api/webhooks/stripe",
    "/onboarding",
  ])("keeps recovery path %s reachable", (path) =>
    expect(billingRecoveryPath(path)).toBe(true),
  );
  it.each([
    "/overview",
    "/api/tasks",
    "/api/invites",
    "/settings",
    "/api/billing-attacker",
  ])("gates workspace path %s", (path) =>
    expect(billingRecoveryPath(path)).toBe(false),
  );
  it("validates package selection and ignores browser identity", () => {
    expect(
      newWorkspaceInput.parse({ name: "Team", plan: "scale", capacity: 50 })
        .trial.capacity,
    ).toBe(50);
    expect(() =>
      newWorkspaceInput.parse({ name: "Team", plan: "scale", capacity: 49 }),
    ).toThrow();
    expect(() =>
      newWorkspaceInput.parse({
        name: "Team",
        plan: "starter",
        orgId: "foreign",
      }),
    ).toThrow();
    expect(() =>
      newWorkspaceInput.parse({ name: "Team", timezone: "bad/timezone" }),
    ).toThrow();
  });
  it("mock expiry and subscription reproduce the real access transitions", async () => {
    const store = new MockBillingStore(async () => ({
      members: 1,
      reserved: 0,
    }));
    await store.locked("org", async (u) => {
      u.record.state = organizationTrial("growth", undefined);
      await u.save();
    });
    const service = new BillingService(store, new MockBillingProvider());
    expect(await service.requiresPayment("org")).toBe(false);
    await service.simulateTrialExpiry("org");
    expect(await service.requiresPayment("org")).toBe(true);
    await service.manage("org", "subscribe", "growth");
    expect(await service.requiresPayment("org")).toBe(false);
    expect((await service.summary("org")).requirePaymentAfterTrial).toBe(true);
  });
});
