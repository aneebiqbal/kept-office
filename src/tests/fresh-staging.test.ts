import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { readFileSync } from "node:fs";
import { beforeAll, afterAll, describe, it, expect, vi } from "vitest";
import { eq } from "drizzle-orm";
import * as schema from "@/infrastructure/db/schema";
const state = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("@/infrastructure/db", () => ({ getAuthDb: () => state.db }));
vi.mock("@/lib/env", () => ({
  getEnv: () => ({
    APP_DATA_MODE: "postgres",
    AUTH_PROVIDER: "neon",
    BILLING_PROVIDER: "mock",
  }),
}));
import { provisionPerson } from "@/infrastructure/auth/neon/provision-person";
import { createWorkspace } from "@/infrastructure/billing/create-workspace";
import { newWorkspaceInput } from "@/application/organization-onboarding";
let pg: PGlite;
let db: ReturnType<typeof drizzle<typeof schema>>;
describe("fresh staging schema and authenticated onboarding", () => {
  beforeAll(async () => {
    pg = new PGlite();
    for (const file of [
      "db/dev/0000_full_schema_baseline.sql",
      "db/dev/0001_local_security.sql",
      "drizzle/019_organization_billing.sql",
      "drizzle/020_trial_payment_policy.sql",
    ])
      await pg.exec(readFileSync(file, "utf8"));
    db = drizzle(pg, { schema });
    state.db = db;
  }, 30000);
  afterAll(async () => {
    await pg?.close();
  });
  it("provisions an unassigned person using only checked-in schema", async () => {
    const person = await provisionPerson({
      id: "fresh-owner",
      email: "Fresh@Example.test",
      name: "Fresh owner",
    });
    expect(person).toMatchObject({
      authUserId: "fresh-owner",
      orgId: null,
      role: "developer",
      email: "fresh@example.test",
    });
    expect(
      (
        await provisionPerson({
          id: "fresh-owner",
          email: "fresh@example.test",
        })
      ).id,
    ).toBe(person.id);
  });
  it("does not attach another identity to an existing email", async () => {
    await expect(
      provisionPerson({ id: "foreign-user", email: "fresh@example.test" }),
    ).rejects.toThrow("another account");
  });
  it("atomically creates owner, trial, capacity and audit history without absent historical functions", async () => {
    const org = await createWorkspace(
      "fresh-owner",
      newWorkspaceInput.parse({
        name: "Staging team",
        plan: "scale",
        capacity: 60,
      }),
    );
    const [person] = await db
      .select()
      .from(schema.people)
      .where(eq(schema.people.authUserId, "fresh-owner"));
    const [billing] = await db
      .select()
      .from(schema.organizationBilling)
      .where(eq(schema.organizationBilling.orgId, org.id));
    expect(person).toMatchObject({ orgId: org.id, role: "owner" });
    expect(billing.state).toMatchObject({
      plan: "scale",
      capacity: 60,
      status: "trialing",
      requirePaymentAfterTrial: true,
    });
    expect(
      (
        await db
          .select()
          .from(schema.activityEvents)
          .where(eq(schema.activityEvents.orgId, org.id))
      )[0].eventType,
    ).toBe("ORG_CREATED");
  });
  it("does not overwrite existing ownership on later sign-in", async () => {
    expect(
      (
        await provisionPerson({
          id: "fresh-owner",
          email: "fresh@example.test",
        })
      ).role,
    ).toBe("owner");
  });
  it("rolls back organization creation failures without attaching the person", async () => {
    const person = await provisionPerson({
      id: "other-owner",
      email: "other@example.test",
    });
    await expect(
      createWorkspace(
        "other-owner",
        newWorkspaceInput.parse({ name: "Staging team", plan: "starter" }),
      ),
    ).rejects.toThrow();
    expect(
      (
        await db
          .select()
          .from(schema.people)
          .where(eq(schema.people.id, person.id))
      )[0].orgId,
    ).toBeNull();
  });
});
