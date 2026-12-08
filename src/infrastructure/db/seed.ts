import { config } from "dotenv";
config({ path: ".env" });
config({ path: ".env.local", override: true });

import { assertDevDatabase } from "../../../scripts/dev-db-guard";
assertDevDatabase();

import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import {
  organizations, people, clients, projects, projectAssignments,
  tasks, taskState,
  commitments, clientMessages,
} from "@/infrastructure/db/schema";
import { eq } from "drizzle-orm";
import type { NewPerson } from "@/domain/organization/organization";
import type { NewClient } from "@/domain/clients/client";
import type { NewProject } from "@/domain/projects/project";
import type { NewTask } from "@/domain/tasks/task";
import type { NewCommitment } from "@/domain/commitments/commitment";
import type { NewClientMessage } from "@/domain/messages/message";
import { SEED_PERSON_ANEEB, SEED_PERSON_ANAS } from "@/mocks/seeds/seed-ids";

const SEED_IDS = {
  org: "a0000000-0000-0000-0000-000000000001",
  clientRelay: "a0000000-0000-0000-0000-000000000011",
  clientNuherbs: "a0000000-0000-0000-0000-000000000012",
  clientUvel: "a0000000-0000-0000-0000-000000000013",
  projectRelay: "a0000000-0000-0000-0000-000000000021",
  projectNuherbs: "a0000000-0000-0000-0000-000000000022",
  projectUvel: "a0000000-0000-0000-0000-000000000023",
  personFizza: "a0000000-0000-0000-0000-000000000002",
  personHassan: "a0000000-0000-0000-0000-000000000003",
  personAhmed: "a0000000-0000-0000-0000-000000000004",
  personAneeb: "a0000000-0000-0000-0000-000000000005",
};

function weekStartISO(offsetWeeks = 0): string {
  const d = new Date();
  const weekday = d.getUTCDay(); // 0 = Sunday
  d.setUTCDate(d.getUTCDate() - weekday + offsetWeeks * 7);
  return d.toISOString().slice(0, 10);
}

export async function seedDatabase() {
  const connectionString = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL_UNPOOLED or DATABASE_URL is required for seeding");
  }
  const client = postgres(connectionString, { prepare: false, max: 10 });
  const db = drizzle(client, { schema: { organizations, people, clients, projects, projectAssignments, tasks, taskState, commitments, clientMessages } });

  console.warn("Seeding database...");

  // Organization
  const existingOrg = await db.select().from(organizations).where(eq(organizations.id, SEED_IDS.org)).limit(1);
  if (existingOrg.length === 0) {
    await db.insert(organizations).values({
      id: SEED_IDS.org,
      name: "Breakthrough Pulse",
      slug: "breakthrough-pulse",
      timezone: "Asia/Karachi",
    });
    console.warn("Created organization: Breakthrough Pulse");
  } else {
    console.warn("Organization already exists, skipping");
  }

  // People
  const peopleData: Array<NewPerson & { id: string }> = [
    { id: SEED_IDS.personFizza, orgId: SEED_IDS.org, name: "Fizza", email: "fizza@breakthroughpulse.com", role: "ceo" },
    { id: SEED_IDS.personHassan, orgId: SEED_IDS.org, name: "Hassan", email: "hassan@breakthroughpulse.com", role: "developer" },
    { id: SEED_IDS.personAhmed, orgId: SEED_IDS.org, name: "Ahmed", email: "ahmed@breakthroughpulse.com", role: "bd" },
    { id: SEED_IDS.personAneeb, orgId: SEED_IDS.org, name: "Aneeb", email: "aneeb@breakthroughpulse.com", role: "admin" },
    { id: SEED_PERSON_ANEEB, orgId: SEED_IDS.org, name: "Aneeb", email: "aneeb@kept.app", role: "admin" },
    { id: SEED_PERSON_ANAS, orgId: SEED_IDS.org, name: "Anas", email: "anas@kept.app", role: "developer" },
  ];

  for (const p of peopleData) {
    const existing = await db.select().from(people).where(eq(people.id, p.id)).limit(1);
    if (existing.length === 0) {
      await db.insert(people).values({ ...p, authUserId: null, avatarUrl: null, communicationProfile: {}, active: true });
    }
  }
  await db.update(people).set({ role: "admin" }).where(eq(people.name, "Aneeb"));
  console.warn("Seeded people");

  // Clients
  const clientsData: Array<NewClient & { id: string }> = [
    { id: SEED_IDS.clientRelay, orgId: SEED_IDS.org, name: "Relay", contactName: "Sarah Chen", email: "sarah@relay.app", technicalLevel: "technical" },
    { id: SEED_IDS.clientNuherbs, orgId: SEED_IDS.org, name: "NuHerbs", contactName: "Michael Zhang", email: "michael@nuherbs.com", technicalLevel: "non-technical" },
    { id: SEED_IDS.clientUvel, orgId: SEED_IDS.org, name: "UVEL", contactName: "David Park", email: "david@uvel.io", technicalLevel: "moderate" },
  ];

  for (const c of clientsData) {
    const existing = await db.select().from(clients).where(eq(clients.id, c.id)).limit(1);
    if (existing.length === 0) {
      await db.insert(clients).values({ ...c, notes: null });
    }
  }
  console.warn("Seeded clients");

  // Projects
  const projectsData: Array<NewProject & { id: string }> = [
    { id: SEED_IDS.projectRelay, orgId: SEED_IDS.org, clientId: SEED_IDS.clientRelay, name: "Relay", slug: "relay", description: "Sales acceleration platform", status: "active", primaryOwnerId: SEED_IDS.personHassan },
    { id: SEED_IDS.projectNuherbs, orgId: SEED_IDS.org, clientId: SEED_IDS.clientNuherbs, name: "NuHerbs", slug: "nuherbs", description: "E-commerce platform", status: "active", primaryOwnerId: SEED_IDS.personAneeb },
    { id: SEED_IDS.projectUvel, orgId: SEED_IDS.org, clientId: SEED_IDS.clientUvel, name: "UVEL", slug: "uvel", description: "Logistics management system", status: "active", primaryOwnerId: SEED_IDS.personHassan },
  ];

  for (const p of projectsData) {
    const existing = await db.select().from(projects).where(eq(projects.id, p.id)).limit(1);
    if (existing.length === 0) {
      await db.insert(projects).values({ ...p, createdFromLead: false });
    }
  }
  console.warn("Seeded projects");

  // Project assignments (ownership, separate from tasks)
  const assignmentData = [
    { projectId: SEED_IDS.projectRelay, personId: SEED_IDS.personHassan, role: "owner" as const },
    { projectId: SEED_IDS.projectUvel, personId: SEED_IDS.personHassan, role: "owner" as const },
    { projectId: SEED_IDS.projectNuherbs, personId: SEED_IDS.personAneeb, role: "owner" as const },
  ];

  for (const a of assignmentData) {
    const existing = await db.select().from(projectAssignments)
      .where(eq(projectAssignments.projectId, a.projectId));
    const already = existing.some((row) => row.personId === a.personId);
    if (!already) {
      await db.insert(projectAssignments).values({
        orgId: SEED_IDS.org,
        projectId: a.projectId,
        personId: a.personId,
        role: a.role,
        assignedBy: SEED_PERSON_ANEEB,
      });
    }
  }
  console.warn("Seeded project assignments");

  // Tasks (weekly executable work — created by admins, never by imports)
  const taskData: Array<NewTask & { id: string }> = [
    { id: "b0000000-0000-0000-0000-000000000001", orgId: SEED_IDS.org, projectId: SEED_IDS.projectRelay, assignedTo: SEED_IDS.personHassan, createdBy: SEED_PERSON_ANEEB, type: "feature", title: "Complete lead scoring improvements", priority: "high", plannedWeek: weekStartISO(0), source: "weekly_plan" },
    { id: "b0000000-0000-0000-0000-000000000002", orgId: SEED_IDS.org, projectId: SEED_IDS.projectRelay, assignedTo: SEED_IDS.personHassan, createdBy: SEED_PERSON_ANEEB, type: "feature", title: "Finish client messaging workflow", priority: "normal", plannedWeek: weekStartISO(0), source: "weekly_plan" },
    { id: "b0000000-0000-0000-0000-000000000003", orgId: SEED_IDS.org, projectId: SEED_IDS.projectNuherbs, assignedTo: SEED_IDS.personAneeb, createdBy: SEED_PERSON_ANEEB, type: "feature", title: "Complete Kingdee invoice integration", priority: "high", plannedWeek: weekStartISO(0), source: "weekly_plan" },
    { id: "b0000000-0000-0000-0000-000000000004", orgId: SEED_IDS.org, projectId: SEED_IDS.projectUvel, assignedTo: SEED_IDS.personHassan, createdBy: SEED_PERSON_ANEEB, type: "bug", title: "Fix SSO authentication issue", priority: "urgent", plannedWeek: weekStartISO(0), source: "client_message" },
    { id: "b0000000-0000-0000-0000-000000000005", orgId: SEED_IDS.org, projectId: SEED_IDS.projectUvel, assignedTo: SEED_IDS.personHassan, createdBy: SEED_PERSON_ANEEB, type: "recurring", title: "UVEL production support", priority: "normal", source: "manual" },
  ];

  for (const t of taskData) {
    const existing = await db.select().from(tasks).where(eq(tasks.id, t.id)).limit(1);
    if (existing.length === 0) {
      await db.insert(tasks).values({ ...t, context: null, requiresDailyUpdate: true });
      await db.insert(taskState).values({
        taskId: t.id,
        orgId: SEED_IDS.org,
        status: "active",
        lastUpdateAt: null,
        lastUpdateNote: null,
        openBlockerId: null,
      });
    }
  }
  console.warn("Seeded tasks");

  // Commitments
  const commitData: Array<NewCommitment & { id: string }> = [
    { id: "c0000000-0000-0000-0000-000000000001", orgId: SEED_IDS.org, projectId: SEED_IDS.projectRelay, taskId: "b0000000-0000-0000-0000-000000000001", ownerId: SEED_IDS.personHassan, text: "Deliver updated lead scoring model with 15% accuracy improvement", dueAt: new Date("2025-09-25T17:00:00Z"), status: "open", confirmedByHuman: true },
    { id: "c0000000-0000-0000-0000-000000000002", orgId: SEED_IDS.org, projectId: SEED_IDS.projectUvel, taskId: "b0000000-0000-0000-0000-000000000004", ownerId: SEED_IDS.personHassan, text: "Fix SSO authentication issue", dueAt: new Date("2025-09-19T17:00:00Z"), status: "open", confirmedByHuman: true },
    { id: "c0000000-0000-0000-0000-000000000003", orgId: SEED_IDS.org, projectId: SEED_IDS.projectNuherbs, taskId: "b0000000-0000-0000-0000-000000000003", ownerId: SEED_IDS.personAneeb, text: "Complete Kingdee invoice integration", dueAt: new Date("2025-10-01T17:00:00Z"), status: "open", confirmedByHuman: true },
  ];

  for (const c of commitData) {
    const existing = await db.select().from(commitments).where(eq(commitments.id, c.id)).limit(1);
    if (existing.length === 0) {
      await db.insert(commitments).values({ ...c, sourceMessageId: null });
    }
  }
  console.warn("Seeded commitments");

  // Client messages
  const msgData: Array<NewClientMessage & { id: string }> = [
    { id: "d0000000-0000-0000-0000-000000000001", orgId: SEED_IDS.org, projectId: SEED_IDS.projectUvel, clientId: SEED_IDS.clientUvel, direction: "inbound", channel: "slack", text: "Urgent: Our fleet managers can't log in since yesterday afternoon. SSO is failing.", occurredAt: new Date("2025-09-17T16:00:00Z") },
    { id: "d0000000-0000-0000-0000-000000000002", orgId: SEED_IDS.org, projectId: SEED_IDS.projectUvel, clientId: SEED_IDS.clientUvel, direction: "outbound", channel: "slack", text: "We've identified the issue in the SAML parser. Fix deploying tomorrow.", sentBy: SEED_IDS.personHassan, occurredAt: new Date("2025-09-17T16:30:00Z") },
    { id: "d0000000-0000-0000-0000-000000000003", orgId: SEED_IDS.org, projectId: SEED_IDS.projectRelay, clientId: SEED_IDS.clientRelay, direction: "inbound", channel: "slack", text: "Could you share an update on the lead scoring improvements?", occurredAt: new Date("2025-09-18T08:30:00Z") },
    { id: "d0000000-0000-0000-0000-000000000004", orgId: SEED_IDS.org, projectId: SEED_IDS.projectNuherbs, clientId: SEED_IDS.clientNuherbs, direction: "inbound", channel: "email", text: "We really need the Kingdee invoice integration before month-end close.", occurredAt: new Date("2025-09-18T07:00:00Z") },
  ];

  for (const m of msgData) {
    const existing = await db.select().from(clientMessages).where(eq(clientMessages.id, m.id)).limit(1);
    if (existing.length === 0) {
      await db.insert(clientMessages).values(m);
    }
  }
  console.warn("Seeded client messages");

  console.warn("Seed complete!");
}

// Run if executed directly
if (require.main === module) {
  seedDatabase()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error("Seed failed:", err);
      process.exit(1);
    });
}
