import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { getDb } from "@/infrastructure/db";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "@/infrastructure/db/schema";
import {
  organizations,
  people,
  clients,
  projects,
  tasks,
  taskState,
  taskUpdates,
} from "@/infrastructure/db/schema";
import { config } from "dotenv";

config({ path: ".env" });
config({ path: ".env.local" });

const isIntegrationEnabled = process.env.RUN_INTEGRATION_TESTS === "true" && process.env.DATABASE_URL;

/**
 * Regression tests for the pooled-connection RLS bug:
 *
 * `setOrgContext` used a session-level `set_config`, which only armed RLS
 * on the single pooled connection that executed it. Any query landing on
 * a different connection (e.g. the parallel `Promise.all` loads used by
 * the Today/Overview pages) saw no org context and RLS filtered out all
 * rows — producing "Unknown" project names, missing updates, and broken
 * day-close accounting.
 *
 * The fix stores the org id in request-scoped async-local storage and the
 * scoped DB client applies it as a transaction-local setting per query.
 */
describe.skipIf(!isIntegrationEnabled)("RLS org context across pooled connections", () => {
  const orgA = "f0000000-0000-0000-0000-00000000000a";
  const orgB = "f0000000-0000-0000-0000-00000000000b";
  const personA = "f0000000-0000-0000-0000-00000000000c";
  const projectA = "f0000000-0000-0000-0000-00000000000e";

  beforeAll(async () => {
    // Clean any leftovers from failed runs — deleting the orgs cascades to
    // all tenant tables (including non-cascade project references like
    // ai_runs, which cascade via org_id).
    const ownerClient = postgres(
      process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL!,
      { prepare: false, max: 1 },
    );
    const ownerDb = drizzle(ownerClient, { schema });
    await ownerDb.execute(sql`DELETE FROM organizations WHERE id IN (${orgA}, ${orgB})`);

    // Org scaffolding is created through the owner connection: the app role
    // intentionally has no INSERT policy on organizations (orgs are
    // provisioned, not self-served).
    await ownerDb.insert(organizations).values([
      { id: orgA, name: "Org A", slug: "org-a", timezone: "UTC" },
      { id: orgB, name: "Org B", slug: "org-b", timezone: "UTC" },
    ]);
    await ownerDb.insert(people).values([
      { id: personA, orgId: orgA, name: "Dev A", email: "dev.a@orga.test", role: "developer" },
      { id: "f0000000-0000-0000-0000-000000000010", orgId: orgB, name: "Dev B", email: "dev.b@orgb.test", role: "developer" },
    ]);
    await ownerDb.insert(clients).values([
      { id: "f0000000-0000-0000-0000-00000000000d", orgId: orgA, name: "Client A", contactName: "Contact" },
      { id: "f0000000-0000-0000-0000-000000000011", orgId: orgB, name: "Client B", contactName: "Contact" },
    ]);
    await ownerDb.insert(projects).values([
      { id: "f0000000-0000-0000-0000-00000000000e", orgId: orgA, clientId: "f0000000-0000-0000-0000-00000000000d", name: "Project A", slug: "project-a" },
      { id: "f0000000-0000-0000-0000-000000000012", orgId: orgB, clientId: "f0000000-0000-0000-0000-000000000011", name: "Project B", slug: "project-b" },
    ]);
    await ownerClient.end();

    // Tenant data is written through the app role (kept_app) with RLS —
    // exercising the same path production writes take.
    const db = getDb();
    await db.insert(tasks).values({ id: "f0000000-0000-0000-0000-00000000000f", orgId: orgA, projectId: "f0000000-0000-0000-0000-00000000000e", assignedTo: personA, type: "feature", title: "Parallel query task" });
    await db.insert(taskState).values({ taskId: "f0000000-0000-0000-0000-00000000000f", orgId: orgA, status: "active" });
  }, 60_000);

  afterAll(async () => {
    const ownerClient = postgres(
      process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL!,
      { prepare: false, max: 1 },
    );
    const ownerDb = drizzle(ownerClient, { schema });
    await ownerDb.execute(sql`DELETE FROM organizations WHERE id IN (${orgA}, ${orgB})`);
    await ownerClient.end();
  }, 60_000);

  it("resolves projects for parallel queries across pool connections (Today-page pattern)", async () => {
    const db = getDb();

    // Fire enough concurrent queries to span multiple pool connections.
    const results = await Promise.all([
      ...Array.from({ length: 6 }, () =>
        db.select().from(projects).where(sql`${projects.id} = ${projectA}`),
      ),
      db.select().from(tasks),
      db.select().from(people),
    ]);

    for (const rows of results) {
      expect(rows.length).toBeGreaterThan(0);
    }
    // Every project lookup must see the project — the old implementation
    // returned empty maps for connections without the session-level config,
    // which surfaced as "Unknown" project names in the UI.
    const projectLookups = results.slice(0, 6) as (typeof projects.$inferSelect)[][];
    for (const rows of projectLookups) {
      expect(rows[0]?.name).toBe("Project A");
    }
  });

  it("keeps org B invisible to org A context on parallel queries", async () => {
    const db = getDb();

    const [aProjects, bCheck1, bCheck2] = await Promise.all([
      db.select().from(projects),
      db.select().from(projects),
      db.select().from(people),
    ]);

    expect(aProjects.every((p) => p.orgId === orgA)).toBe(true);
    expect(bCheck1.every((p) => p.orgId === orgA)).toBe(true);
    expect(bCheck2.every((p) => p.orgId === orgA)).toBe(true);
  });

  it("mutations inside a transaction carry the org context", async () => {
    const db = getDb();

    const updateId = await db.transaction(async (tx) => {
      const rows = await tx
        .insert(taskUpdates)
        .values({
          taskId: "f0000000-0000-0000-0000-00000000000f",
          orgId: orgA,
          personId: personA,
          workDate: "2026-09-27",
          choice: "progress",
          note: "parallel-safe",
        })
        .returning({ id: taskUpdates.id });
      return rows[0]!.id;
    });
    expect(updateId).toBeTruthy();

    // And the inserted row is visible on a fresh query (new connection).
    const seen = await db.select().from(taskUpdates);
    expect(seen.some((u) => u.id === updateId && u.note === "parallel-safe")).toBe(true);
  });
});
