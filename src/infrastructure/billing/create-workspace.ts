import { eq } from "drizzle-orm";
import { getEnv } from "@/lib/env";
import { getAuthDb } from "@/infrastructure/db";
import {
  organizations,
  people,
  organizationBilling,
  activityEvents,
} from "@/infrastructure/db/schema";
import { getContainer } from "@/config/container";
import { mockBillingStore } from "@/infrastructure/billing";
import type { NewWorkspaceInput } from "@/application/organization-onboarding";
const starts = (input: NewWorkspaceInput) => ({
  trialStartedAt: new Date(),
  trialEndsAt: new Date(input.trial.periodEnd! * 1000),
});
export async function createWorkspace(
  authId: string,
  input: NewWorkspaceInput,
) {
  const trialDates = starts(input);
  if (getEnv().APP_DATA_MODE === "mock") {
    const repos = getContainer().repositories;
    // Serialize by identity so two onboarding submissions cannot create two orgs.
    const runtime = globalThis as typeof globalThis & {
      keptOnboardingQueue?: Map<string, Promise<unknown>>;
    };
    const queue = (runtime.keptOnboardingQueue ??= new Map());
    const previous = queue.get(authId) ?? Promise.resolve();
    const pending = previous
      .catch(() => {})
      .then(async () => {
        const person = await repos.people.getById(authId);
        if (!person?.active) throw new Error("Unauthorized");
        if (person.orgId)
          throw new Error("You already belong to an organization");
        if (await repos.organizations.getBySlug(input.slug))
          throw new Error("Workspace URL already exists");
        const org = await repos.organizations.create({
          name: input.name,
          slug: input.slug,
          timezone: input.timezone,
          ...trialDates,
        });
        await mockBillingStore.locked(org.id, async (u) => {
          u.record.state = input.trial;
          await u.save();
        });
        await repos.people.update(person.id, { orgId: org.id, role: "owner" });
        await repos.events.create({
          orgId: org.id,
          projectId: null,
          taskId: null,
          actorId: person.id,
          eventType: "ORG_CREATED",
          payload: {
            plan: input.plan,
            capacity: input.trial.capacity,
            trialEndsAt: trialDates.trialEndsAt.toISOString(),
          },
        });
        return org;
      });
    queue.set(authId, pending);
    try {
      return await pending;
    } finally {
      if (queue.get(authId) === pending) queue.delete(authId);
    }
  }
  return getAuthDb().transaction(async (tx) => {
    const [person] = await tx
      .select()
      .from(people)
      .where(eq(people.authUserId, authId))
      .for("update");
    if (!person?.active) throw new Error("Unauthorized");
    if (person.orgId) throw new Error("You already belong to an organization");
    // Require billing migration before creating anything. Entire provisioning rolls back on error.
    await tx
      .select({ orgId: organizationBilling.orgId })
      .from(organizationBilling)
      .limit(0);
    const [org] = await tx
      .insert(organizations)
      .values({
        name: input.name,
        slug: input.slug,
        timezone: input.timezone,
        ...trialDates,
      })
      .returning();
    const orgId = org.id;
    await tx
      .update(people)
      .set({ orgId, role: "owner", updatedAt: new Date() })
      .where(eq(people.id, person.id));
    await tx
      .insert(organizationBilling)
      .values({ orgId, state: input.trial })
      .onConflictDoUpdate({
        target: organizationBilling.orgId,
        set: { state: input.trial },
      });
    await tx.insert(activityEvents).values({
      orgId,
      actorId: person.id,
      eventType: "ORG_CREATED",
      payload: {
        plan: input.plan,
        capacity: input.trial.capacity,
        trialEndsAt: trialDates.trialEndsAt.toISOString(),
      },
    });
    return org;
  });
}
