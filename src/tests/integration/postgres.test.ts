import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { getContainer, resetContainer } from "@/config/container";
import { getDb } from "@/infrastructure/db";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "@/infrastructure/db/schema";

import {
  organizations, people, clients, projects,
  tasks, taskState,
} from "@/infrastructure/db/schema";
import type { ApplicationService } from "@/application/services";
import { config } from "dotenv";
import { resetEnvCache } from "@/lib/env";

config({ path: ".env" });
config({ path: ".env.local" });

const isIntegrationEnabled = process.env.RUN_INTEGRATION_TESTS === "true" && process.env.DATABASE_URL;

describe.skipIf(!isIntegrationEnabled)("Postgres Integration Tests", () => {
  let service: ApplicationService;
  let testOrgId: string;
  let testPersonId: string;

  beforeAll(async () => {
    process.env.APP_DATA_MODE = "postgres";
    process.env.AUTH_PROVIDER = "mock";
    resetEnvCache();
    resetContainer();

    testOrgId = "e0000000-0000-0000-0000-000000000001";

    const container = getContainer();
    service = container.applicationService;

    // Clean ONLY this suite's test org via the owner connection (bypasses
    // RLS). Deleting the org cascades to every tenant table — never wipe
    // whole tables: this database may hold real data.
    const ownerClient = postgres(process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL!, { prepare: false, max: 1 });
    const ownerDb = drizzle(ownerClient, { schema });
    await ownerDb.execute(sql`DELETE FROM organizations WHERE id = ${testOrgId}`);
    await ownerClient.end();

    // Org scaffolding goes through the owner connection: the app role has
    // no INSERT policy on organizations by design.
    const scaffoldClient = postgres(process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL!, { prepare: false, max: 1 });
    const scaffoldDb = drizzle(scaffoldClient, { schema });
    await scaffoldDb.insert(organizations).values({
      id: testOrgId,
      name: "Test Org",
      slug: "test-org",
      timezone: "UTC",
    });
    await scaffoldDb.insert(people).values({
      id: "e0000000-0000-0000-0000-000000000002",
      orgId: testOrgId,
      name: "Test Developer",
      email: "dev@test.com",
      role: "developer",
    });
    await scaffoldClient.end();
    testPersonId = "e0000000-0000-0000-0000-000000000002";

  });

  afterAll(async () => {
    // Remove only this suite's test org — cascades to all tenant tables.
    const ownerClient = postgres(process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL!, { prepare: false, max: 1 });
    const ownerDb = drizzle(ownerClient, { schema });
    await ownerDb.execute(sql`DELETE FROM organizations WHERE id = ${testOrgId}`);
    await ownerClient.end();
  });

  async function createProjectFixture(prefix: string, title: string) {
    const db = getDb();
    const clientId = `${prefix}000000-0000-0000-0000-000000000001`;
    await db.insert(clients).values({ id: clientId, orgId: testOrgId, name: `Client ${prefix}`, contactName: "Contact" });
    const projectId = `${prefix}000000-0000-0000-0000-000000000002`;
    await db.insert(projects).values({ id: projectId, orgId: testOrgId, clientId, name: `Project ${prefix}`, slug: `project-${prefix.toLowerCase()}` });
    const taskId = `${prefix}000000-0000-0000-0000-000000000003`;
    await db.insert(tasks).values({ id: taskId, orgId: testOrgId, projectId, assignedTo: testPersonId, type: "feature", title });
    await db.insert(taskState).values({ taskId, orgId: testOrgId, status: "active" });
    return { projectId, taskId };
  }

  describe("Task State Synchronization", () => {
  it("creates task with initial state", { timeout: 90_000 }, async () => {
      const { taskId } = await createProjectFixture("e1", "Test Feature");

      const { repositories } = getContainer();
      const state = await repositories.tasks.getState(taskId);
      expect(state).toBeDefined();
      expect(state?.status).toBe("active");
    });

    it("updates state on progress update", { timeout: 90_000 }, async () => {
      const { projectId, taskId } = await createProjectFixture("e2", "Update Feature");

      const result = await service.createTaskUpdate({
        orgId: testOrgId,
        taskId,
        personId: testPersonId,
        projectId,
        choice: "progress",
        note: "Working on it",
        workDate: "2025-09-18",
        timezone: "UTC",
      });

      expect(result.ok).toBe(true);

      const { repositories } = getContainer();
      const state = await repositories.tasks.getState(taskId);
      expect(state?.lastUpdateAt).toBe("2025-09-18");
      expect(state?.lastUpdateNote).toBe("Working on it");
    });

    it("creates blocker on blocked update", { timeout: 90_000 }, async () => {
      const { projectId, taskId } = await createProjectFixture("e3", "Bug Fix");
      const { repositories } = getContainer();

      const result = await service.createTaskUpdate({
        orgId: testOrgId,
        taskId,
        personId: testPersonId,
        projectId,
        choice: "blocked",
        note: "Waiting on API access",
        workDate: "2025-09-18",
        timezone: "UTC",
      });

      expect(result.ok).toBe(true);

      const state = await repositories.tasks.getState(taskId);
      expect(state?.status).toBe("blocked");
      expect(state?.openBlockerId).toBeDefined();

      const blockerList = await repositories.blockers.getByTaskId(taskId);
      expect(blockerList.length).toBe(1);
      expect(blockerList[0].description).toBe("Waiting on API access");

      const events = await repositories.events.getByProject(projectId, 10);
      const blockerEvent = events.find((e) => e.eventType === "BLOCKER_REPORTED");
      expect(blockerEvent).toBeDefined();
    });

    it("marks task completed and stamps completedAt", { timeout: 90_000 }, async () => {
      const { projectId, taskId } = await createProjectFixture("e4", "Completable Feature");
      const { repositories } = getContainer();

      const result = await service.createTaskUpdate({
        orgId: testOrgId,
        taskId,
        personId: testPersonId,
        projectId,
        choice: "completed",
        note: "Done",
        workDate: "2025-09-19",
        timezone: "UTC",
      });

      expect(result.ok).toBe(true);

      const state = await repositories.tasks.getState(taskId);
      expect(state?.status).toBe("completed");

      const task = await repositories.tasks.getById(taskId);
      expect(task?.completedAt).toBeDefined();
    });

    it("edits today's update without creating a second row", { timeout: 90_000 }, async () => {
      const { projectId, taskId } = await createProjectFixture("e6", "Editable Update Feature");
      const { repositories } = getContainer();

      const created = await service.createTaskUpdate({
        orgId: testOrgId,
        taskId,
        personId: testPersonId,
        projectId,
        choice: "progress",
        note: "First draft",
        workDate: "2025-09-20",
        timezone: "UTC",
      });
      expect(created.ok).toBe(true);

      const existing = await repositories.taskUpdates.getByTaskAndDate(taskId, "2025-09-20");
      expect(existing).not.toBeNull();

      const edited = await repositories.taskUpdates.edit(existing!.id, {
        choice: "completed",
        note: "Final note kept after edit",
        waitingOnType: null,
        waitingOnPersonId: null,
      });

      expect(edited.note).toBe("Final note kept after edit");
      expect(edited.choice).toBe("completed");
      expect(edited.editedAt).not.toBeNull();

      const reloaded = await repositories.taskUpdates.getByTaskAndDate(taskId, "2025-09-20");
      expect(reloaded?.note).toBe("Final note kept after edit");

      const allRows = await repositories.taskUpdates.getByTaskId(taskId);
      expect(allRows).toHaveLength(1);
    });
  });

  describe("Commitments", () => {
    it("creates human-confirmed commitment with event", { timeout: 90_000 }, async () => {
      const db = getDb();
      const { repositories } = getContainer();

      const clientId = "e5000000-0000-0000-0000-000000000001";
      await db.insert(clients).values({ id: clientId, orgId: testOrgId, name: "Client5", contactName: "Contact5" });

      const projectId = "e5000000-0000-0000-0000-000000000002";
      await db.insert(projects).values({ id: projectId, orgId: testOrgId, clientId, name: "Project5", slug: "project5" });

      const result = await service.confirmCommitment({
        orgId: testOrgId,
        projectId,
        ownerId: testPersonId,
        text: "Deliver feature by Friday",
        dueAt: new Date("2025-09-20T17:00:00Z"),
      });

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.value.id).toBeDefined();
      }

      const open = await repositories.commitments.getOpenByProject(projectId);
      const found = open.find((c) => c.text === "Deliver feature by Friday");
      expect(found).toBeDefined();
      expect(found?.confirmedByHuman).toBe(true);

      const events = await repositories.events.getByProject(projectId, 10);
      const commitEvent = events.find((e) => e.eventType === "COMMITMENT_CREATED");
      expect(commitEvent).toBeDefined();
    });
  });

  describe("Day Close", () => {
    it("prevents close when task updates are missing", { timeout: 90_000 }, async () => {
      await createProjectFixture("e7", "Daily Task");

      const status = await service.checkDayCloseEligibility(
        testPersonId,
        testOrgId,
        "UTC",
        new Date("2025-09-18T18:00:00Z"),
      );

      expect(status.canClose).toBe(false);
      expect(status.missingUpdates.length).toBeGreaterThan(0);
    });

    it("timezone boundary works correctly", { timeout: 90_000 }, async () => {
      // Create org with Asia/Karachi timezone via the owner connection —
      // the app role cannot insert organizations (by design).
      const karachiOrgId = "e6000000-0000-0000-0000-000000000099";
      const ownerClient = postgres(process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL!, { prepare: false, max: 1 });
      const ownerDb = drizzle(ownerClient, { schema });
      await ownerDb.insert(organizations).values({
        id: karachiOrgId,
        name: "Karachi Org",
        slug: "karachi-org",
        timezone: "Asia/Karachi",
      }).onConflictDoNothing();
      await ownerClient.end();

      // UTC 19:00 = Pakistan midnight (next day)
      const karachiDate = await service.getWorkDate(karachiOrgId, new Date("2025-09-18T19:00:00Z"));
      expect(karachiDate).toBe("2025-09-19");

      // UTC 18:00 = Pakistan 23:00 (same day)
      const karachiDate2 = await service.getWorkDate(karachiOrgId, new Date("2025-09-18T18:00:00Z"));
      expect(karachiDate2).toBe("2025-09-18");

      // UTC is same as test org timezone
      const utcDate = await service.getWorkDate(testOrgId, new Date("2025-09-18T23:00:00Z"));
      expect(utcDate).toBe("2025-09-18");
    });
  });
});
