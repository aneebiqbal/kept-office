import { beforeEach, afterEach, describe, it, expect, vi } from "vitest";
import { getContainer, resetContainer } from "@/config/container";
import { resetEnvCache } from "@/lib/env";
import { createWorkspace } from "@/infrastructure/billing/create-workspace";
import { newWorkspaceInput } from "@/application/organization-onboarding";
import { billingService } from "@/infrastructure/billing";
const founder = "a0000000-0000-0000-0000-000000000020";
describe("organization provisioning with package capacity", () => {
  beforeEach(() => {
    vi.stubEnv("APP_DATA_MODE", "mock");
    vi.stubEnv("AUTH_PROVIDER", "mock");
    vi.stubEnv("BILLING_PROVIDER", "mock");
    resetEnvCache();
    resetContainer();
  });
  afterEach(() => {
    resetContainer();
    vi.unstubAllEnvs();
    resetEnvCache();
  });
  it("creates the chosen trial and attaches its owner", async () => {
    const org = await createWorkspace(
      founder,
      newWorkspaceInput.parse({
        name: "New Team",
        plan: "scale",
        capacity: 60,
      }),
    );
    expect(
      (await getContainer().repositories.people.getById(founder))?.orgId,
    ).toBe(org.id);
    expect(
      (await getContainer().repositories.people.getById(founder))?.role,
    ).toBe("owner");
    expect(await billingService().summary(org.id)).toMatchObject({
      plan: "scale",
      capacity: 60,
      status: "trialing",
      members: 1,
      requirePaymentAfterTrial: true,
    });
  });
  it("prevents concurrent submissions from giving an identity multiple organizations", async () => {
    const input = newWorkspaceInput.parse({
      name: "Race Team",
      plan: "starter",
    });
    const r = await Promise.allSettled([
      createWorkspace(founder, input),
      createWorkspace(founder, input),
    ]);
    expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(1);
  });
});
