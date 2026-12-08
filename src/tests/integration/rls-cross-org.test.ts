import { describe, it, expect, beforeAll } from "vitest";
import { getDb } from "@/infrastructure/db";
import {
  organizations, people, clients, projects, tasks, commitments,
  organizationAiProviders, organizationAiRouting,
} from "@/infrastructure/db/schema";
import { eq } from "drizzle-orm";
import { config } from "dotenv";



config({ path: ".env" });
config({ path: ".env.local" });

const isIntegrationEnabled = process.env.RUN_INTEGRATION_TESTS === "true" && process.env.DATABASE_URL;

describe.skipIf(!isIntegrationEnabled)("RLS Cross-Organization Attack Tests", () => {
  let orgAId: string;
  let orgBId: string;
  let orgAOwner: string;
  let orgBOwner: string;

  beforeAll(async () => {
    // Fixtures are created through the owner connection (bypasses RLS):
    // the app role intentionally cannot insert organizations/people —
    // and cross-org fixtures must exist regardless of any org context.
    // The test bodies below exercise the app role with explicit
    // per-transaction org contexts.
    const { getAuthDb } = await import("@/infrastructure/db");
    const db = getAuthDb();

    // Create two test organizations
    orgAId = "a1000000-0000-0000-0000-0000000000a1";
    orgBId = "a1000000-0000-0000-0000-0000000000b1";

    // Clean up any existing test data (org delete cascades tenant rows)
    await db.delete(organizations).where(eq(organizations.id, orgAId));
    await db.delete(organizations).where(eq(organizations.id, orgBId));

    // Create org A and Org B
    await db.insert(organizations).values([
      { id: orgAId, name: "Org A", slug: "org-a-test", timezone: "UTC" },
      { id: orgBId, name: "Org B", slug: "org-b-test", timezone: "UTC" },
    ]);

    // Create people in both orgs
    orgAOwner = "a1000000-0000-0000-0000-0000000000a2";
    orgBOwner = "a1000000-0000-0000-0000-0000000000b2";

    await db.insert(people).values([
      { id: orgAOwner, orgId: orgAId, name: "Person A", email: "a@test.com", role: "admin", authUserId: "auth-a" },
      { id: orgBOwner, orgId: orgBId, name: "Person B", email: "b@test.com", role: "admin", authUserId: "auth-b" },
    ]);

    // Create clients in both orgs
    await db.insert(clients).values([
      { id: "a1000000-0000-0000-0000-0000000000a3", orgId: orgAId, name: "Client A", contactName: "Contact A" },
      { id: "a1000000-0000-0000-0000-0000000000b3", orgId: orgBId, name: "Client B", contactName: "Contact B" },
    ]);

    // Create projects in both orgs
    await db.insert(projects).values([
      { id: "a1000000-0000-0000-0000-0000000000a4", orgId: orgAId, clientId: "a1000000-0000-0000-0000-0000000000a3", name: "Project A", slug: "proj-a", status: "active" },
      { id: "a1000000-0000-0000-0000-0000000000b4", orgId: orgBId, clientId: "a1000000-0000-0000-0000-0000000000b3", name: "Project B", slug: "proj-b", status: "active" },
    ]);

    // Create tasks in both orgs
    await db.insert(tasks).values([
      { id: "a1000000-0000-0000-0000-0000000000a5", orgId: orgAId, projectId: "a1000000-0000-0000-0000-0000000000a4", assignedTo: orgAOwner, type: "feature", title: "Task A" },
      { id: "a1000000-0000-0000-0000-0000000000b5", orgId: orgBId, projectId: "a1000000-0000-0000-0000-0000000000b4", assignedTo: orgBOwner, type: "feature", title: "Task B" },
    ]);

    // Create commitments in both orgs
    await db.insert(commitments).values([
      { id: "a1000000-0000-0000-0000-0000000000a6", orgId: orgAId, projectId: "a1000000-0000-0000-0000-0000000000a4", ownerId: orgAOwner, text: "Commitment A", status: "open", confirmedByHuman: true },
      { id: "a1000000-0000-0000-0000-0000000000b6", orgId: orgBId, projectId: "a1000000-0000-0000-0000-0000000000b4", ownerId: orgBOwner, text: "Commitment B", status: "open", confirmedByHuman: true },
    ]);

    // Create AI provider connections in both orgs
    await db.insert(organizationAiProviders).values([
      {
        id: "a1000000-0000-0000-0000-0000000000c1",
        orgId: orgAId,
        provider: "openai",
        label: "Org A primary",
        credentialsEncrypted: { v: 1, keyId: "test", iv: "test", tag: "test", ciphertext: "test" },
        credentialMask: "sk-••••",
      },
      {
        id: "a1000000-0000-0000-0000-0000000000c2",
        orgId: orgBId,
        provider: "openai",
        label: "Org B primary",
        credentialsEncrypted: { v: 1, keyId: "test", iv: "test", tag: "test", ciphertext: "test" },
        credentialMask: "sk-••••",
      },
    ]);
    await db.insert(organizationAiRouting).values({
      id: "a1000000-0000-0000-0000-0000000000c3",
      orgId: orgAId,
      primaryProviderId: "a1000000-0000-0000-0000-0000000000c1",
      primaryModel: "gpt-4o-mini",
      fallbacks: [],
    });
  }, 60000);

  describe("RLS SELECT isolation", () => {
  it("Org A context cannot see Org B people", { timeout: 90_000 }, async () => {
      const db = getDb();
      await db.transaction(async (tx) => {
        await tx.execute(`SELECT set_config('app.current_org_id', '${orgAId}', true)`);
        const result = await tx.select().from(people);
        const orgBPerson = result.find((p) => p.orgId === orgBId);
        expect(orgBPerson).toBeUndefined();
      });
    });

    it("Org A context cannot see Org B projects", { timeout: 90_000 }, async () => {
      const db = getDb();
      await db.transaction(async (tx) => {
        await tx.execute(`SELECT set_config('app.current_org_id', '${orgAId}', true)`);
        const result = await tx.select().from(projects);
        const orgBProject = result.find((p) => p.orgId === orgBId);
        expect(orgBProject).toBeUndefined();
      });
    });

    it("Org A context cannot see Org B commitments", { timeout: 90_000 }, async () => {
      const db = getDb();
      await db.transaction(async (tx) => {
        await tx.execute(`SELECT set_config('app.current_org_id', '${orgAId}', true)`);
        const result = await tx.select().from(commitments);
        const orgBCommitment = result.find((c) => c.orgId === orgBId);
        expect(orgBCommitment).toBeUndefined();
      });
    });
  });

  describe("RLS INSERT isolation", () => {
    it("Org A context cannot insert into Org B", { timeout: 90_000 }, async () => {
      const db = getDb();
      await expect(
        db.transaction(async (tx) => {
          await tx.execute(`SELECT set_config('app.current_org_id', '${orgAId}', true)`);
          await tx.insert(projects).values({
            id: "test-hack-proj",
            orgId: orgBId, // Trying to insert into Org B
            clientId: "a1000000-0000-0000-0000-0000000000b3",
            name: "Hack Project",
            slug: "hack",
            status: "active",
          });
        }),
      ).rejects.toThrow();
    });

    it("Org A context cannot insert task for Org B project", { timeout: 90_000 }, async () => {
      const db = getDb();
      await expect(
        db.transaction(async (tx) => {
          await tx.execute(`SELECT set_config('app.current_org_id', '${orgAId}', true)`);
          await tx.insert(tasks).values({
            id: "test-hack-task",
            orgId: orgBId, // Trying to insert into Org B
            projectId: "a1000000-0000-0000-0000-0000000000b4",
            assignedTo: orgBOwner,
            type: "feature",
            title: "Hack Task",
          });
        }),
      ).rejects.toThrow();
    });
  });

  describe("RLS UPDATE isolation", () => {
    it("Org A context cannot update Org B records", { timeout: 90_000 }, async () => {
      const db = getDb();
      await db.transaction(async (tx) => {
        await tx.execute(`SELECT set_config('app.current_org_id', '${orgAId}', true)`);
        const result = await tx.update(projects)
          .set({ name: "Hacked!" })
          .where(eq(projects.id, "a1000000-0000-0000-0000-0000000000b4"))
          .returning();
        expect(result.length).toBe(0);
      });
    });
  });

  describe("RLS DELETE isolation", () => {
    it("Org A context cannot delete Org B records", { timeout: 90_000 }, async () => {
      const db = getDb();
      await db.transaction(async (tx) => {
        await tx.execute(`SELECT set_config('app.current_org_id', '${orgAId}', true)`);
        // No DELETE policy exists for projects — RLS must block the delete
        // entirely. (Drizzle's delete().returning() trips a uuid cast in the
        // RETURNING clause under RLS, so count rows via a follow-up select.)
        await tx.delete(projects).where(eq(projects.id, "a1000000-0000-0000-0000-0000000000b4"));
      });

      // Verify Org B project still exists — via the owner connection,
      // since the app role needs a matching org context to see any row.
      const { getAuthDb } = await import("@/infrastructure/db");
      const owner = getAuthDb();
      const orgBProjects = await owner.select().from(projects).where(eq(projects.id, "a1000000-0000-0000-0000-0000000000b4"));
      expect(orgBProjects.length).toBe(1);
    });
  });

  describe("RLS bug protection", () => {
    it("repository bug that forgets org_id filter cannot leak Org B data", { timeout: 90_000 }, async () => {
      const db = getDb();

      // Simulate a buggy repository that queries without org_id filter
      // but RLS should still protect the data
      await db.transaction(async (tx) => {
        await tx.execute(`SELECT set_config('app.current_org_id', '${orgAId}', true)`);

        // Direct query without org_id filter (simulating a bug)
        const allPeople = await tx.select().from(people);

        // Should only see Org A people, not Org B
        const orgBPerson = allPeople.find((p) => p.id === orgBOwner);
        expect(orgBPerson).toBeUndefined();

        // Should see Org A people
        const orgAPerson = allPeople.find((p) => p.id === orgAOwner);
        expect(orgAPerson).toBeDefined();
      });
    });
  });

  describe("AI provider configuration RLS", () => {
    it("Org A context cannot see Org B provider connections", { timeout: 90_000 }, async () => {
      const db = getDb();
      await db.transaction(async (tx) => {
        await tx.execute(`SELECT set_config('app.current_org_id', '${orgAId}', true)`);
        const rows = await tx.select().from(organizationAiProviders);
        expect(rows.find((row) => row.orgId === orgBId)).toBeUndefined();
        expect(rows.find((row) => row.orgId === orgAId)).toBeDefined();
      });
    });

    it("Org A context cannot see Org B routing", { timeout: 90_000 }, async () => {
      const db = getDb();
      await db.transaction(async (tx) => {
        await tx.execute(`SELECT set_config('app.current_org_id', '${orgAId}', true)`);
        const rows = await tx.select().from(organizationAiRouting);
        expect(rows.find((row) => row.orgId === orgBId)).toBeUndefined();
        expect(rows.find((row) => row.orgId === orgAId)).toBeDefined();
      });
    });

    it("Org A context cannot insert a provider for Org B", { timeout: 90_000 }, async () => {
      const db = getDb();
      await expect(db.transaction(async (tx) => {
        await tx.execute(`SELECT set_config('app.current_org_id', '${orgAId}', true)`);
        await tx.insert(organizationAiProviders).values({
          orgId: orgBId,
          provider: "google",
          label: "Hack",
          credentialsEncrypted: { v: 1, keyId: "x", iv: "y", tag: "z", ciphertext: "w" },
          credentialMask: "••••",
        });
      })).rejects.toThrow();
    });

    it("Org A context cannot update or delete Org B provider connections", { timeout: 90_000 }, async () => {
      const db = getDb();
      await db.transaction(async (tx) => {
        await tx.execute(`SELECT set_config('app.current_org_id', '${orgAId}', true)`);
        const updated = await tx.update(organizationAiProviders)
          .set({ label: "Hacked" })
          .where(eq(organizationAiProviders.id, "a1000000-0000-0000-0000-0000000000c2"))
          .returning();
        expect(updated.length).toBe(0);
        await tx.delete(organizationAiProviders)
          .where(eq(organizationAiProviders.id, "a1000000-0000-0000-0000-0000000000c2"));
      });

      const { getAuthDb } = await import("@/infrastructure/db");
      const owner = getAuthDb();
      const stillThere = await owner.select().from(organizationAiProviders)
        .where(eq(organizationAiProviders.id, "a1000000-0000-0000-0000-0000000000c2"));
      expect(stillThere.length).toBe(1);
    });
  });
});
