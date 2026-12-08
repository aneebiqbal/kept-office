import { existsSync } from "node:fs";

import { assertDevDatabase } from "./dev-db-guard";
import { loadDatabaseEnvironment, resolveDatabaseEnvironment } from "./env";

// Explicit environment selection: local by default, QA/E2E only with
// --env=e2e / KEPT_DB_ENV=e2e.
const seedEnvironment = resolveDatabaseEnvironment(process.argv);
loadDatabaseEnvironment(seedEnvironment);
if (seedEnvironment === "local" && existsSync(".env.e2e.local")) {
  console.warn(
    "KEPT_DB_ENV=local: .env.e2e.local is present but NOT loaded. " +
      "Set KEPT_DB_ENV=e2e to target the QA database.",
  );
}
assertDevDatabase();

import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { eq, sql } from "drizzle-orm";
import {
  organizations, people, clients, projects, projectAssignments, projectFacts,
  tasks, taskState, taskUpdates, taskContextLinks, weeklyPlans, blockers,
  commitments, clientMessages, activityEvents, importedKnowledge, qaTasks,
  teams, teamMembers, organizationInvites, notifications, workSessions,
  breakSessions, replyDrafts,
} from "@/infrastructure/db/schema";
import type { NewOrganization, NewPerson } from "@/domain/organization/organization";
import type { NewClient } from "@/domain/clients/client";
import type { NewProject } from "@/domain/projects/project";
import type { NewProjectAssignment } from "@/domain/projects/project-assignment";
import type { NewTask } from "@/domain/tasks/task";
import type { NewTaskUpdate } from "@/domain/tasks/task-update";
import type { NewBlocker } from "@/domain/blockers/blocker";

// ---------------------------------------------------------------------------
// Deterministic ids. The six sign-in personas keep the exact ids the login page
// and /api/auth/mock-signin expect, so local sign-in works against this seed.
// ---------------------------------------------------------------------------
const ORG = "a0000000-0000-0000-0000-000000000001";

const P = {
  aneeb: "a0000000-0000-0000-0000-000000000011",
  najiullah: "a0000000-0000-0000-0000-000000000012",
  hassan: "a0000000-0000-0000-0000-000000000013",
  suhaib: "a0000000-0000-0000-0000-000000000014",
  mazar: "a0000000-0000-0000-0000-000000000015",
  anas: "a0000000-0000-0000-0000-000000000017",
  sara: "a0000000-0000-0000-0000-000000000018",
  admin: "a0000000-0000-0000-0000-000000000023",
  iqra: "a0000000-0000-0000-0000-000000000019",
  umer: "a0000000-0000-0000-0000-00000000001a",
  ceo: "a0000000-0000-0000-0000-000000000021",
  bd: "a0000000-0000-0000-0000-000000000022",
} as const;

const C = {
  arcfield: "b0000000-0000-0000-0000-000000000001",
  relay: "b0000000-0000-0000-0000-000000000002",
  nuherbs: "b0000000-0000-0000-0000-000000000003",
  techventure: "b0000000-0000-0000-0000-000000000004",
  orbit: "b0000000-0000-0000-0000-000000000005",
} as const;

const PR = {
  mythos: "c0000000-0000-0000-0000-000000000001",
  relay: "c0000000-0000-0000-0000-000000000002",
  nuherbs: "c0000000-0000-0000-0000-000000000003",
  techventure: "c0000000-0000-0000-0000-000000000004",
  orbit: "c0000000-0000-0000-0000-000000000005",
} as const;

const T = {
  mythosScoring: "d0000000-0000-0000-0000-000000000001",
  mythosMessaging: "d0000000-0000-0000-0000-000000000002",
  relayApi: "d0000000-0000-0000-0000-000000000003",
  relayBilling: "d0000000-0000-0000-0000-000000000004",
  nuherbsKingdee: "d0000000-0000-0000-0000-000000000005",
  nuherbsStorefront: "d0000000-0000-0000-0000-000000000006",
  techventureAuth: "d0000000-0000-0000-0000-000000000007",
  techventureSupport: "d0000000-0000-0000-0000-000000000008",
  orbitDone: "d0000000-0000-0000-0000-000000000009",
  mythosNextWeek: "d0000000-0000-0000-0000-00000000000a",
} as const;

const BLOCKER_KINGDEE = "e0000000-0000-0000-0000-000000000001";

const TEAM = {
  frontend: "f0000000-0000-0000-0000-000000000001",
  backend: "f0000000-0000-0000-0000-000000000002",
} as const;

function toISODate(d: Date): string { return d.toISOString().slice(0, 10); }
function daysAgo(days: number): Date {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - days);
  return d;
}
function isoDaysAgo(days: number): string { return toISODate(daysAgo(days)); }
function hoursAgo(h: number): Date {
  const d = new Date();
  d.setUTCHours(d.getUTCHours() - h);
  return d;
}
/** Sunday-based week start, offset in weeks. */
function weekStartISO(offsetWeeks = 0): string {
  const d = new Date();
  const weekday = d.getUTCDay();
  d.setUTCDate(d.getUTCDate() - weekday + offsetWeeks * 7);
  return toISODate(d);
}

const THIS_WEEK = weekStartISO(0);
const NEXT_WEEK = weekStartISO(1);
const LAST_WEEK = weekStartISO(-1);
const TODAY = toISODate(new Date());

async function seedDatabase() {
  const connectionString = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL_UNPOOLED or DATABASE_URL is required for seeding");

  const client = postgres(connectionString, { prepare: false, max: 10, ssl: "require" });
  const db = drizzle(client);

  console.warn("Seeding demo data (org: Northbeam Studio)...");

  // Idempotent: wipe the demo org. Every tenant table cascades from organizations.
  await db.delete(organizations).where(eq(organizations.id, ORG));

  const org: NewOrganization & { id: string } = {
    id: ORG,
    name: "Northbeam Studio",
    slug: "northbeam-studio",
    timezone: "Asia/Karachi",
    trialStartedAt: daysAgo(20),
    trialEndsAt: daysAgo(-10),
  };
  await db.insert(organizations).values(org);

  // Demo workspace: the default trial seats 10; give it room for every
  // demo persona so role coverage is not blocked by billing capacity.
  await db.execute(
    sql`UPDATE organization_billing SET state = jsonb_set(state, '{capacity}', '30') WHERE org_id = ${ORG}`,
  );

  const peopleRows: Array<NewPerson & { id: string; active: boolean }> = [
    { id: P.aneeb, orgId: ORG, name: "Aneeb", email: "aneeb@northbeam.studio", role: "owner", avatarUrl: null, communicationProfile: { preferredChannel: "slack" }, active: true },
    { id: P.najiullah, orgId: ORG, name: "NajiUllah", email: "najiullah@northbeam.studio", role: "team_lead", avatarUrl: null, communicationProfile: { preferredChannel: "email" }, active: true },
    { id: P.hassan, orgId: ORG, name: "Hassan", email: "hassan@northbeam.studio", role: "developer", avatarUrl: null, communicationProfile: { preferredChannel: "slack" }, active: true },
    { id: P.suhaib, orgId: ORG, name: "Suhaib", email: "suhaib@northbeam.studio", role: "team_lead", avatarUrl: null, communicationProfile: { preferredChannel: "slack" }, active: true },
    { id: P.mazar, orgId: ORG, name: "Mazar Khan", email: "mazar@northbeam.studio", role: "qa", avatarUrl: null, communicationProfile: { preferredChannel: "slack" }, active: true },
    { id: P.anas, orgId: ORG, name: "Anas", email: "anas@northbeam.studio", role: "developer", avatarUrl: null, communicationProfile: { preferredChannel: "slack" }, active: true },
    { id: P.sara, orgId: ORG, name: "Sara Malik", email: "sara@northbeam.studio", role: "manager", avatarUrl: null, communicationProfile: { preferredChannel: "email" }, active: true },
    { id: P.admin, orgId: ORG, name: "Demo Admin", email: "admin@northbeam.studio", role: "admin", avatarUrl: null, communicationProfile: { preferredChannel: "slack" }, active: true },
    { id: P.iqra, orgId: ORG, name: "Iqra Javed", email: "iqra@northbeam.studio", role: "developer", avatarUrl: null, communicationProfile: { preferredChannel: "slack" }, active: true },
    { id: P.umer, orgId: ORG, name: "Umer Farooq", email: "umer@northbeam.studio", role: "developer", avatarUrl: null, communicationProfile: { preferredChannel: "slack" }, active: false },
    { id: P.ceo, orgId: ORG, name: "Amina Rao", email: "amina@northbeam.studio", role: "ceo", avatarUrl: null, communicationProfile: { preferredChannel: "email" }, active: true },
    { id: P.bd, orgId: ORG, name: "Bilal Chaudhry", email: "bilal@northbeam.studio", role: "bd", avatarUrl: null, communicationProfile: { preferredChannel: "slack" }, active: true },
  ];
  await db.insert(people).values(peopleRows);

  const clientsRows: Array<NewClient & { id: string }> = [
    { id: C.arcfield, orgId: ORG, name: "Arcfield Media", contactName: "Dana Whitfield", email: "dana@arcfieldmedia.com", technicalLevel: "moderate", notes: "Marketing site and campaign tooling." },
    { id: C.relay, orgId: ORG, name: "Relay Labs", contactName: "Sarah Chen", email: "sarah@relaylabs.io", technicalLevel: "technical", notes: "B2B sales acceleration. Prefers detailed updates." },
    { id: C.nuherbs, orgId: ORG, name: "NuHerbs Co.", contactName: "Michael Zhang", email: "michael@nuherbs.com", technicalLevel: "non-technical", notes: "Herbal supplements e-commerce. Values plain language." },
    { id: C.techventure, orgId: ORG, name: "TechVenture Inc.", contactName: "Priya Nair", email: "priya@techventure.io", technicalLevel: "technical", notes: "Internal platform. Engagement paused." },
    { id: C.orbit, orgId: ORG, name: "Orbit Freight", contactName: "David Park", email: "david@orbitfreight.com", technicalLevel: "moderate", notes: "Logistics SaaS. Engagement completed." },
  ];
  await db.insert(clients).values(clientsRows);

  const projectsRows: Array<NewProject & { id: string }> = [
    { id: PR.mythos, orgId: ORG, clientId: C.relay, name: "Mythos", slug: "mythos", description: "Sales acceleration platform with ML-powered lead scoring", status: "active", createdFromLead: true, primaryOwnerId: P.hassan },
    { id: PR.relay, orgId: ORG, clientId: C.arcfield, name: "Relay", slug: "relay", description: "Campaign automation and reporting suite", status: "active", createdFromLead: false, primaryOwnerId: P.najiullah },
    { id: PR.nuherbs, orgId: ORG, clientId: C.nuherbs, name: "NuHerbs", slug: "nuherbs", description: "E-commerce platform for herbal supplement distribution", status: "active", createdFromLead: false, primaryOwnerId: P.mazar },
    { id: PR.techventure, orgId: ORG, clientId: C.techventure, name: "TechVenture", slug: "techventure", description: "Internal workflow platform", status: "paused", createdFromLead: false, primaryOwnerId: P.suhaib },
    { id: PR.orbit, orgId: ORG, clientId: C.orbit, name: "Orbit", slug: "orbit", description: "Logistics and fleet management system", status: "completed", createdFromLead: true, primaryOwnerId: P.hassan },
  ];
  await db.insert(projects).values(projectsRows);

  const assignmentRows: Array<NewProjectAssignment & { id: string }> = [
    { id: "a1000000-0000-0000-0000-000000000001", orgId: ORG, projectId: PR.mythos, personId: P.hassan, role: "owner", assignedBy: P.aneeb },
    { id: "a1000000-0000-0000-0000-000000000002", orgId: ORG, projectId: PR.mythos, personId: P.suhaib, role: "contributor", assignedBy: P.aneeb },
    { id: "a1000000-0000-0000-0000-000000000003", orgId: ORG, projectId: PR.mythos, personId: P.iqra, role: "contributor", assignedBy: P.aneeb },
    { id: "a1000000-0000-0000-0000-000000000004", orgId: ORG, projectId: PR.relay, personId: P.najiullah, role: "owner", assignedBy: P.aneeb },
    { id: "a1000000-0000-0000-0000-000000000005", orgId: ORG, projectId: PR.relay, personId: P.anas, role: "contributor", assignedBy: P.aneeb },
    { id: "a1000000-0000-0000-0000-000000000006", orgId: ORG, projectId: PR.nuherbs, personId: P.mazar, role: "owner", assignedBy: P.aneeb },
    { id: "a1000000-0000-0000-0000-000000000007", orgId: ORG, projectId: PR.nuherbs, personId: P.hassan, role: "contributor", assignedBy: P.aneeb },
    { id: "a1000000-0000-0000-0000-000000000008", orgId: ORG, projectId: PR.techventure, personId: P.suhaib, role: "owner", assignedBy: P.aneeb },
    { id: "a1000000-0000-0000-0000-000000000009", orgId: ORG, projectId: PR.orbit, personId: P.hassan, role: "owner", assignedBy: P.aneeb },
  ];
  await db.insert(projectAssignments).values(assignmentRows);

  await db.insert(projectFacts).values([
    { id: "a2000000-0000-0000-0000-000000000001", orgId: ORG, projectId: PR.mythos, factType: "tech_stack", fact: "Frontend on Next.js 15 App Router, backend on FastAPI", source: "project_kickoff", confidence: 95, addedBy: P.hassan },
    { id: "a2000000-0000-0000-0000-000000000002", orgId: ORG, projectId: PR.mythos, factType: "client_preference", fact: "Sarah prefers Slack for urgent items, email for weekly summaries", source: "onboarding_call", confidence: 90, addedBy: P.najiullah },
    { id: "a2000000-0000-0000-0000-000000000003", orgId: ORG, projectId: PR.nuherbs, factType: "integration", fact: "Kingdee ERP integration required for invoice synchronization", source: "requirements_doc", confidence: 100, addedBy: P.mazar },
    { id: "a2000000-0000-0000-0000-000000000004", orgId: ORG, projectId: PR.orbit, factType: "deployment", fact: "Production deploys via GitHub Actions to AWS ECS", source: "technical_spec", confidence: 95, addedBy: P.hassan },
  ]);

  const taskRows: Array<NewTask & { id: string; completedAt?: Date | null }> = [
    { id: T.mythosScoring, orgId: ORG, projectId: PR.mythos, assignedTo: P.hassan, createdBy: P.aneeb, type: "feature", title: "Complete lead scoring improvements", context: "Enhance ML model accuracy and add industry segment weighting", priority: "high", requiresDailyUpdate: true, source: "weekly_plan", plannedWeek: THIS_WEEK, dueDate: isoDaysAgo(-2), checklist: [] },
    { id: T.mythosMessaging, orgId: ORG, projectId: PR.mythos, assignedTo: P.hassan, createdBy: P.aneeb, type: "feature", title: "Finish client messaging workflow", context: "Build automated sequence system for sales outreach", priority: "normal", requiresDailyUpdate: true, source: "weekly_plan", plannedWeek: THIS_WEEK, dueDate: isoDaysAgo(-3), checklist: [] },
    { id: T.relayApi, orgId: ORG, projectId: PR.relay, assignedTo: P.anas, createdBy: P.najiullah, type: "feature", title: "Public API v2 endpoints", context: "Expose campaign reporting API", priority: "high", requiresDailyUpdate: true, source: "weekly_plan", plannedWeek: THIS_WEEK, dueDate: isoDaysAgo(-4), checklist: [] },
    { id: T.relayBilling, orgId: ORG, projectId: PR.relay, assignedTo: P.iqra, createdBy: P.najiullah, type: "bug", title: "Fix billing export rounding", context: "Totals off by a cent on some invoices", priority: "urgent", requiresDailyUpdate: true, source: "client_message", plannedWeek: THIS_WEEK, dueDate: isoDaysAgo(-1), checklist: [] },
    { id: T.nuherbsKingdee, orgId: ORG, projectId: PR.nuherbs, assignedTo: P.mazar, createdBy: P.aneeb, type: "feature", title: "Complete Kingdee invoice integration", context: "Implement Kingdee ERP connector for invoice sync", priority: "high", requiresDailyUpdate: true, source: "weekly_plan", plannedWeek: THIS_WEEK, dueDate: isoDaysAgo(-6), checklist: [] },
    { id: T.nuherbsStorefront, orgId: ORG, projectId: PR.nuherbs, assignedTo: P.mazar, createdBy: P.aneeb, type: "maintenance", title: "Storefront maintenance", context: "Weekly catalog and promotion updates", priority: "low", requiresDailyUpdate: false, source: "manual", checklist: [] },
    { id: T.techventureAuth, orgId: ORG, projectId: PR.techventure, assignedTo: P.suhaib, createdBy: P.aneeb, type: "bug", title: "SSO login loop", context: "Login fails for emails with dots or plus signs", priority: "high", requiresDailyUpdate: false, source: "client_message", checklist: [] },
    { id: T.techventureSupport, orgId: ORG, projectId: PR.techventure, assignedTo: P.suhaib, createdBy: P.aneeb, type: "recurring", title: "TechVenture production support", context: "Ongoing monitoring", priority: "normal", requiresDailyUpdate: false, source: "manual", checklist: [] },
    { id: T.orbitDone, orgId: ORG, projectId: PR.orbit, assignedTo: P.hassan, createdBy: P.aneeb, type: "investigation", title: "Competitor analysis for scoring", context: "Research competitor lead scoring approaches", priority: "low", requiresDailyUpdate: false, source: "manual", plannedWeek: LAST_WEEK, completedAt: daysAgo(15), checklist: [] },
    { id: T.mythosNextWeek, orgId: ORG, projectId: PR.mythos, assignedTo: P.suhaib, createdBy: P.aneeb, type: "feature", title: "QA messaging sequences", context: null, priority: "normal", requiresDailyUpdate: true, source: "weekly_plan", plannedWeek: NEXT_WEEK, checklist: [] },
  ];
  await db.insert(tasks).values(taskRows.map((t) => ({
    ...t,
    completedAt: t.completedAt ?? null,
  })));

  const blockerRows: Array<NewBlocker & { id: string }> = [
    { id: BLOCKER_KINGDEE, orgId: ORG, projectId: PR.nuherbs, taskId: T.nuherbsKingdee, openedBy: P.mazar, description: "Waiting for Kingdee API documentation and sandbox access credentials", waitingOnPersonId: null, waitingOnType: "external" },
  ];
  await db.insert(blockers).values(blockerRows);

  const taskStateRows = [
    { taskId: T.mythosScoring, orgId: ORG, status: "active" as const, lastUpdateAt: isoDaysAgo(1), lastUpdateNote: "Working on industry segment model", openBlockerId: null },
    { taskId: T.mythosMessaging, orgId: ORG, status: "active" as const, lastUpdateAt: isoDaysAgo(1), lastUpdateNote: "Sequence builder component done", openBlockerId: null },
    { taskId: T.relayApi, orgId: ORG, status: "active" as const, lastUpdateAt: isoDaysAgo(1), lastUpdateNote: "Auth and rate limiting done", openBlockerId: null },
    { taskId: T.relayBilling, orgId: ORG, status: "active" as const, lastUpdateAt: isoDaysAgo(0), lastUpdateNote: "Reproduced the rounding issue", openBlockerId: null },
    { taskId: T.nuherbsKingdee, orgId: ORG, status: "blocked" as const, lastUpdateAt: isoDaysAgo(0), lastUpdateNote: "Waiting on API docs from Kingdee", openBlockerId: BLOCKER_KINGDEE },
    { taskId: T.nuherbsStorefront, orgId: ORG, status: "active" as const, lastUpdateAt: null, lastUpdateNote: null, openBlockerId: null },
    { taskId: T.techventureAuth, orgId: ORG, status: "active" as const, lastUpdateAt: null, lastUpdateNote: null, openBlockerId: null },
    { taskId: T.techventureSupport, orgId: ORG, status: "active" as const, lastUpdateAt: null, lastUpdateNote: null, openBlockerId: null },
    { taskId: T.orbitDone, orgId: ORG, status: "completed" as const, lastUpdateAt: isoDaysAgo(15), lastUpdateNote: "Analysis complete", openBlockerId: null },
    { taskId: T.mythosNextWeek, orgId: ORG, status: "planned" as const, lastUpdateAt: null, lastUpdateNote: null, openBlockerId: null },
  ];
  await db.insert(taskState).values(taskStateRows);

  const updateRows: Array<NewTaskUpdate & { id: string }> = [
    { id: "a3000000-0000-0000-0000-000000000001", orgId: ORG, taskId: T.mythosScoring, personId: P.hassan, workDate: isoDaysAgo(1), choice: "progress", note: "Working on industry segment model", aiSuggested: false },
    { id: "a3000000-0000-0000-0000-000000000002", orgId: ORG, taskId: T.mythosMessaging, personId: P.hassan, workDate: isoDaysAgo(1), choice: "progress", note: "Sequence builder component done", aiSuggested: false },
    { id: "a3000000-0000-0000-0000-000000000003", orgId: ORG, taskId: T.relayBilling, personId: P.iqra, workDate: isoDaysAgo(1), choice: "progress", note: "Reproduced the rounding issue", aiSuggested: false },
    { id: "a3000000-0000-0000-0000-000000000004", orgId: ORG, taskId: T.relayApi, personId: P.anas, workDate: TODAY, choice: "progress", note: "Auth and rate limiting done", aiSuggested: false },
    { id: "a3000000-0000-0000-0000-000000000005", orgId: ORG, taskId: T.nuherbsKingdee, personId: P.mazar, workDate: TODAY, choice: "blocked", note: "Waiting on API docs from Kingdee", aiSuggested: false },
  ];
  await db.insert(taskUpdates).values(updateRows);

  await db.insert(taskContextLinks).values([
    { id: "a4000000-0000-0000-0000-000000000001", orgId: ORG, taskId: T.nuherbsKingdee, kind: "knowledge", targetId: null, label: "Kingdee integration notes", url: null, createdBy: P.mazar },
    { id: "a4000000-0000-0000-0000-000000000002", orgId: ORG, taskId: T.techventureAuth, kind: "url", targetId: null, label: "SAML parser PR #142", url: "https://github.com/northbeam/techventure/pull/142", createdBy: P.suhaib },
  ]);

  await db.insert(weeklyPlans).values([
    { id: "a5000000-0000-0000-0000-000000000001", orgId: ORG, weekStart: LAST_WEEK, status: "published", createdBy: P.aneeb, publishedAt: daysAgo(10) },
    { id: "a5000000-0000-0000-0000-000000000002", orgId: ORG, weekStart: THIS_WEEK, status: "published", createdBy: P.aneeb, publishedAt: daysAgo(3) },
    { id: "a5000000-0000-0000-0000-000000000003", orgId: ORG, weekStart: NEXT_WEEK, status: "draft", createdBy: P.aneeb, publishedAt: null },
  ]);

  await db.insert(commitments).values([
    { id: "a6000000-0000-0000-0000-000000000001", orgId: ORG, projectId: PR.mythos, taskId: T.mythosScoring, ownerId: P.hassan, text: "Deliver updated lead scoring model with 15% accuracy improvement", dueAt: daysAgo(-3), status: "open", confirmedByHuman: true },
    { id: "a6000000-0000-0000-0000-000000000002", orgId: ORG, projectId: PR.relay, taskId: T.relayBilling, ownerId: P.iqra, text: "Fix billing export rounding", dueAt: daysAgo(1), status: "open", confirmedByHuman: true },
    { id: "a6000000-0000-0000-0000-000000000003", orgId: ORG, projectId: PR.nuherbs, taskId: T.nuherbsKingdee, ownerId: P.mazar, text: "Complete Kingdee invoice integration with automated sync", dueAt: daysAgo(8), status: "open", confirmedByHuman: true },
  ]);

  await db.insert(clientMessages).values([
    { id: "a7000000-0000-0000-0000-000000000001", orgId: ORG, projectId: PR.mythos, clientId: C.relay, direction: "inbound", channel: "slack", text: "Hi team, could you share an update on the lead scoring improvements? Sarah mentioned we should see movement this week.", sentBy: null, occurredAt: daysAgo(0) },
    { id: "a7000000-0000-0000-0000-000000000002", orgId: ORG, projectId: PR.nuherbs, clientId: C.nuherbs, direction: "inbound", channel: "email", text: "We really need the Kingdee invoice integration working before month-end close. Our accounting team is manually entering 200+ invoices.", sentBy: null, occurredAt: daysAgo(0) },
    { id: "a7000000-0000-0000-0000-000000000003", orgId: ORG, projectId: PR.relay, clientId: C.arcfield, direction: "inbound", channel: "email", text: "The billing export totals are off by a cent on a few invoices. Can someone take a look?", sentBy: null, occurredAt: daysAgo(1) },
    { id: "a7000000-0000-0000-0000-000000000004", orgId: ORG, projectId: PR.relay, clientId: C.arcfield, direction: "outbound", channel: "email", text: "Hi Dana, we found the rounding issue in the export and are rolling out a fix today.", sentBy: P.iqra, occurredAt: daysAgo(1) },
    { id: "a7000000-0000-0000-0000-000000000005", orgId: ORG, projectId: PR.mythos, clientId: C.relay, direction: "outbound", channel: "slack", text: "Hi Sarah, we've implemented the industry segment weighting and are validating against historical data.", sentBy: P.najiullah, occurredAt: daysAgo(1) },
    { id: "a7000000-0000-0000-0000-000000000006", orgId: ORG, projectId: PR.techventure, clientId: C.techventure, direction: "inbound", channel: "github", text: "Opened issue #142: SSO login loop for emails with special characters.", sentBy: null, occurredAt: daysAgo(5) },
  ]);

  await db.insert(activityEvents).values([
    { id: "a8000000-0000-0000-0000-000000000001", orgId: ORG, projectId: PR.mythos, taskId: T.mythosScoring, actorId: P.hassan, eventType: "TASK_UPDATE_CREATED", payload: { choice: "progress", note: "Working on industry segment model" }, occurredAt: daysAgo(1) },
    { id: "a8000000-0000-0000-0000-000000000002", orgId: ORG, projectId: PR.nuherbs, taskId: T.nuherbsKingdee, actorId: P.mazar, eventType: "BLOCKER_REPORTED", payload: { blockerId: BLOCKER_KINGDEE, description: "Waiting for Kingdee API documentation" }, occurredAt: daysAgo(0) },
    { id: "a8000000-0000-0000-0000-000000000003", orgId: ORG, projectId: PR.relay, taskId: T.relayBilling, actorId: P.iqra, eventType: "TASK_UPDATE_CREATED", payload: { note: "Reproduced the rounding issue" }, occurredAt: daysAgo(1) },
    { id: "a8000000-0000-0000-0000-000000000004", orgId: ORG, projectId: null, taskId: null, actorId: P.aneeb, eventType: "WEEKLY_PLAN_PUBLISHED", payload: { weekStart: THIS_WEEK }, occurredAt: daysAgo(3) },
    { id: "a8000000-0000-0000-0000-000000000005", orgId: ORG, projectId: PR.mythos, taskId: null, actorId: null, eventType: "CLIENT_MESSAGE_RECEIVED", payload: { messageId: "a7000000-0000-0000-0000-000000000001", channel: "slack" }, occurredAt: daysAgo(0) },
  ]);

  await db.insert(importedKnowledge).values([
    { id: "a9000000-0000-0000-0000-000000000001", orgId: ORG, projectId: PR.mythos, importId: null, topic: "architecture", content: "Mythos uses a Next.js frontend with a FastAPI backend. Lead scoring runs nightly with an ML model served via SageMaker endpoints.", sourceFile: "docs/architecture.md", tags: [] },
    { id: "a9000000-0000-0000-0000-000000000002", orgId: ORG, projectId: PR.mythos, importId: null, topic: "pending_work", content: "Pending work:\n- Finish lead scoring industry weighting\n- Complete messaging sequences UI\n- Staging deploy of scoring API", sourceFile: "docs/handover.md", tags: [] },
    { id: "a9000000-0000-0000-0000-000000000003", orgId: ORG, projectId: PR.nuherbs, importId: null, topic: "client_history", content: "NuHerbs has been a client since May. Michael Zhang (operations) is the main contact. A previous vendor failed the Kingdee integration, so trust is fragile.", sourceFile: "handover/nuherbs-brief.md", tags: [] },
    { id: "a9000000-0000-0000-0000-000000000004", orgId: ORG, projectId: PR.techventure, importId: null, topic: "known_issues", content: "Known issue: SSO login loop for emails with dots or plus signs. Root cause in SAML parser character handling. PR #142 was reverted.", sourceFile: "docs/known-issues.md", tags: [] },
  ]);

  await db.insert(qaTasks).values([
    { id: "aa000000-0000-0000-0000-000000000001", orgId: ORG, projectId: PR.mythos, sourceTaskId: T.mythosScoring, createdBy: P.aneeb, assignedTo: P.mazar, message: "Please test the lead scoring improvements, verify industry segment weighting and accuracy metrics.", status: "pending", reasonNotStarted: "Waiting for final build from developer", deadlineAt: daysAgo(-2), startedAt: null, passedAt: null, changesRequestedAt: null, completedAt: null },
    { id: "aa000000-0000-0000-0000-000000000002", orgId: ORG, projectId: PR.mythos, sourceTaskId: T.mythosMessaging, createdBy: P.aneeb, assignedTo: P.mazar, message: "Test the client messaging workflow, verify the sequence builder and automation triggers.", status: "in_progress", reasonNotStarted: null, deadlineAt: daysAgo(-1), startedAt: daysAgo(1), passedAt: null, changesRequestedAt: null, completedAt: null },
    { id: "aa000000-0000-0000-0000-000000000003", orgId: ORG, projectId: PR.relay, sourceTaskId: T.relayBilling, createdBy: P.aneeb, assignedTo: P.mazar, message: "Verify billing export rounding is fixed across all invoice formats.", status: "changes_requested", reasonNotStarted: null, deadlineAt: daysAgo(-1), startedAt: daysAgo(2), passedAt: null, changesRequestedAt: daysAgo(1), completedAt: null },
    { id: "aa000000-0000-0000-0000-000000000004", orgId: ORG, projectId: PR.orbit, sourceTaskId: T.orbitDone, createdBy: P.aneeb, assignedTo: P.mazar, message: "Verify competitor analysis deliverables are complete and accurate.", status: "passed", reasonNotStarted: null, deadlineAt: daysAgo(-10), startedAt: daysAgo(12), passedAt: daysAgo(10), changesRequestedAt: null, completedAt: daysAgo(10) },
  ]);

  await db.insert(teams).values([
    { id: TEAM.frontend, orgId: ORG, name: "Frontend Team", leadId: P.suhaib, archived: false },
    { id: TEAM.backend, orgId: ORG, name: "Backend Team", leadId: P.najiullah, archived: false },
  ]);
  await db.insert(teamMembers).values([
    { id: "ab000000-0000-0000-0000-000000000001", teamId: TEAM.frontend, personId: P.hassan },
    { id: "ab000000-0000-0000-0000-000000000002", teamId: TEAM.frontend, personId: P.anas },
    { id: "ab000000-0000-0000-0000-000000000003", teamId: TEAM.frontend, personId: P.iqra },
    { id: "ab000000-0000-0000-0000-000000000004", teamId: TEAM.backend, personId: P.hassan },
    { id: "ab000000-0000-0000-0000-000000000005", teamId: TEAM.backend, personId: P.mazar },
  ]);

  await db.insert(organizationInvites).values([
    { id: "ac000000-0000-0000-0000-000000000001", orgId: ORG, email: "newdev@northbeam.studio", role: "developer", teamId: TEAM.frontend, invitedBy: P.aneeb, tokenHash: "demo-token-hash-1", expiresAt: daysAgo(-7), acceptedAt: null, revokedAt: null },
    { id: "ac000000-0000-0000-0000-000000000002", orgId: ORG, email: "qalead@northbeam.studio", role: "qa", teamId: TEAM.backend, invitedBy: P.aneeb, tokenHash: "demo-token-hash-2", expiresAt: daysAgo(-7), acceptedAt: null, revokedAt: null },
  ]);

  await db.insert(notifications).values([
    { id: "ad000000-0000-0000-0000-000000000001", orgId: ORG, personId: P.hassan, type: "qa_task_assigned", title: "New QA request", message: "Mazar requested QA on lead scoring improvements.", linkHref: "/qa", status: "unread", readAt: null },
    { id: "ad000000-0000-0000-0000-000000000002", orgId: ORG, personId: P.aneeb, type: "blocker_opened", title: "Blocker reported", message: "Kingdee integration is blocked on external docs.", linkHref: "/projects", status: "unread", readAt: null },
    { id: "ad000000-0000-0000-0000-000000000003", orgId: ORG, personId: P.hassan, type: "commitment_due", title: "Commitment due soon", message: "Lead scoring model is due in 3 days.", linkHref: "/overview", status: "read", readAt: daysAgo(1) },
  ]);

  await db.insert(workSessions).values([
    { id: "ae000000-0000-0000-0000-000000000001", orgId: ORG, personId: P.hassan, workDate: TODAY, checkedInAt: hoursAgo(3), dayClosedAt: null, checkedOutAt: null },
    { id: "ae000000-0000-0000-0000-000000000002", orgId: ORG, personId: P.najiullah, workDate: TODAY, checkedInAt: hoursAgo(4), dayClosedAt: null, checkedOutAt: null },
    { id: "ae000000-0000-0000-0000-000000000003", orgId: ORG, personId: P.mazar, workDate: TODAY, checkedInAt: hoursAgo(2), dayClosedAt: null, checkedOutAt: null },
    { id: "ae000000-0000-0000-0000-000000000004", orgId: ORG, personId: P.hassan, workDate: isoDaysAgo(1), checkedInAt: hoursAgo(27), dayClosedAt: hoursAgo(18), checkedOutAt: hoursAgo(18) },
  ]);

  await db.insert(breakSessions).values([
    { id: "af000000-0000-0000-0000-000000000001", orgId: ORG, personId: P.hassan, startedAt: hoursAgo(1), endedAt: null },
  ]);

  await db.insert(replyDrafts).values([
    { id: "b1000000-0000-0000-0000-000000000001", orgId: ORG, projectId: PR.nuherbs, inboundMessageId: "a7000000-0000-0000-0000-000000000002", developerId: P.mazar, aiRunId: null, draftText: "Hi Michael, thanks for the note. We're waiting on the Kingdee API docs; once received we expect the integration complete within a week.", finalText: null, claimFlags: [], status: "draft" },
  ]);

  console.warn("Demo seed complete.");
  await client.end();
}

seedDatabase()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  });
