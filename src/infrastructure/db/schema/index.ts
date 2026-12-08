import type { BillingState } from "@/domain/billing/billing";
import type { KnowledgeProposalProvenance } from "@/domain/knowledge/maintenance";
import { sql } from "drizzle-orm";
import {
  pgTable,
  pgEnum,
  uuid,
  text,
  timestamp,
  boolean,
  integer,
  jsonb,
  uniqueIndex,
  unique,
  index,
  customType,
} from "drizzle-orm/pg-core";
import type { EncryptedCredential } from "@/infrastructure/ai/credentials";

/**
 * PostgreSQL `tsvector` has no first-class Drizzle type. Search columns are
 * stored generated columns maintained by the database, so application code
 * never writes them.
 */
const tsvector = customType<{ data: string }>({
  dataType() {
    return "tsvector";
  },
});

export const personRole = pgEnum("person_role", ["owner", "ceo", "admin", "manager", "team_lead", "developer", "qa", "bd"]);
export const projectStatus = pgEnum("project_status", ["active", "paused", "completed", "archived"]);
export const taskType = pgEnum("task_type", [
  "project", "feature", "support", "bug", "investigation", "maintenance", "recurring",
]);
export const taskStatus = pgEnum("task_status", [
  "planned", "active", "blocked", "completed", "cancelled",
]);
export const taskPriority = pgEnum("task_priority", [
  "low", "normal", "high", "urgent",
]);
export const taskSource = pgEnum("task_source", [
  "manual", "client_message", "weekly_plan", "ai_suggestion", "import",
]);
export const updateChoice = pgEnum("update_choice", [
  "progress", "blocked", "no_activity", "completed",
]);
export const weeklyPlanStatus = pgEnum("weekly_plan_status", ["draft", "published"]);
export const projectAssignmentRole = pgEnum("project_assignment_role", ["owner", "contributor"]);
export const taskContextLinkKind = pgEnum("task_context_link_kind", [
  "knowledge", "client_message", "fact", "url", "pr",
]);
export const blockerStatus = pgEnum("blocker_status", ["active", "resolved"]);
export const commitmentStatus = pgEnum("commitment_status", [
  "open", "met", "missed", "withdrawn",
]);
export const messageDirection = pgEnum("message_direction", ["inbound", "outbound"]);
export const messageChannel = pgEnum("message_channel", ["email", "slack", "github"]);
export const replyDraftStatus = pgEnum("reply_draft_status", [
  "draft", "approved", "discarded", "sent",
]);
export const clientTechnicalLevel = pgEnum("client_technical_level", [
  "non-technical", "moderate", "technical",
]);

export const TRIAL_DURATION_DAYS = 14;

export const organizations = pgTable("organizations", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name").notNull(),
  slug: text("slug").notNull(),
  timezone: text("timezone").notNull().default("UTC"),
  trialStartedAt: timestamp("trial_started_at", { withTimezone: true }),
  trialEndsAt: timestamp("trial_ends_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => ({
  slugIdx: uniqueIndex("organizations_slug_idx").on(table.slug),
}));

export const organizationBilling = pgTable("organization_billing", {
  orgId: uuid("org_id").primaryKey().references(() => organizations.id, { onDelete: "cascade" }),
  customerId: text("customer_id").unique(),
  subscriptionId: text("subscription_id").unique(),
  state: jsonb("state").$type<BillingState>().notNull(),
});
export const billingEvents = pgTable("billing_events", {
  id: text("id").primaryKey(),
  orgId: uuid("org_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  processedAt: timestamp("processed_at", { withTimezone: true }).defaultNow().notNull(),
});

export const people = pgTable("people", {
  id: uuid("id").defaultRandom().primaryKey(),
  orgId: uuid("org_id").references(() => organizations.id, { onDelete: "cascade" }),
  authUserId: text("auth_user_id"),
  name: text("name").notNull(),
  email: text("email").notNull(),
  role: personRole("role").notNull().default("developer"),
  avatarUrl: text("avatar_url"),
  communicationProfile: jsonb("communication_profile").$type<Record<string, unknown>>().default({}),
  active: boolean("active").default(true).notNull(),
  searchVector: tsvector("search_vector").generatedAlwaysAs(
    sql`to_tsvector('english', coalesce(name, '') || ' ' || coalesce(email, ''))`,
  ),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => ({
  orgIdx: index("people_org_idx").on(table.orgId),
  emailIdx: uniqueIndex("people_email_idx").on(table.email),
  authUserIdx: index("people_auth_user_idx").on(table.authUserId),
  orgRoleIdx: index("people_org_role_idx").on(table.orgId, table.role),
  searchVectorIdx: index("people_search_vector_idx").using("gin", table.searchVector),
}));

export const clients = pgTable("clients", {
  id: uuid("id").defaultRandom().primaryKey(),
  orgId: uuid("org_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  contactName: text("contact_name").notNull(),
  email: text("email"),
  technicalLevel: clientTechnicalLevel("technical_level").notNull().default("moderate"),
  communicationTone: text("communication_tone").notNull().default("professional"),
  preferredDetail: text("preferred_detail").notNull().default("balanced"),
  preferredLanguage: text("preferred_language").notNull().default("en"),
  terminologyNotes: text("terminology_notes"),
  communicationNotes: text("communication_notes"),
  notes: text("notes"),
  searchVector: tsvector("search_vector").generatedAlwaysAs(
    sql`to_tsvector('english', coalesce(name, '') || ' ' || coalesce(contact_name, '') || ' ' || coalesce(email, '') || ' ' || coalesce(notes, '') || ' ' || coalesce(communication_notes, ''))`,
  ),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => ({
  orgIdx: index("clients_org_idx").on(table.orgId),
  searchVectorIdx: index("clients_search_vector_idx").using("gin", table.searchVector),
}));

export const projects = pgTable("projects", {
  id: uuid("id").defaultRandom().primaryKey(),
  orgId: uuid("org_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  clientId: uuid("client_id").notNull().references(() => clients.id),
  name: text("name").notNull(),
  slug: text("slug").notNull(),
  description: text("description"),
  searchVector: tsvector("search_vector").generatedAlwaysAs(
    sql`to_tsvector('english', coalesce(name, '') || ' ' || coalesce(description, ''))`,
  ),
  status: projectStatus("status").notNull().default("active"),
  createdFromLead: boolean("created_from_lead").default(false).notNull(),
  primaryOwnerId: uuid("primary_owner_id").references(() => people.id),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => ({
  orgIdx: index("projects_org_idx").on(table.orgId),
  orgStatusIdx: index("projects_org_status_idx").on(table.orgId, table.status),
  clientIdx: index("projects_client_idx").on(table.clientId),
  ownerIdx: index("projects_owner_idx").on(table.primaryOwnerId),
  slugIdx: uniqueIndex("projects_org_slug_idx").on(table.orgId, table.slug),
  searchVectorIdx: index("projects_search_vector_idx").using("gin", table.searchVector),
}));

export const projectFacts = pgTable("project_facts", {
  id: uuid("id").defaultRandom().primaryKey(),
  orgId: uuid("org_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  projectId: uuid("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
  factType: text("fact_type").notNull(),
  fact: text("fact").notNull(),
  source: text("source"),
  /** manual | zip | github — manual rows are never removed by reconciliation. */
  sourceType: text("source_type").notNull().default("manual"),
  confidence: integer("confidence").notNull().default(100),
  addedBy: uuid("added_by").references(() => people.id),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => ({
  projectIdx: index("project_facts_project_idx").on(table.projectId),
}));

export const projectAssignments = pgTable("project_assignments", {
  id: uuid("id").defaultRandom().primaryKey(),
  orgId: uuid("org_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  projectId: uuid("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
  personId: uuid("person_id").notNull().references(() => people.id, { onDelete: "cascade" }),
  role: projectAssignmentRole("role").notNull().default("contributor"),
  assignedBy: uuid("assigned_by").references(() => people.id),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => ({
  projectPersonIdx: uniqueIndex("project_assignments_project_person_idx").on(table.projectId, table.personId),
  personIdx: index("project_assignments_person_idx").on(table.personId),
  orgIdx: index("project_assignments_org_idx").on(table.orgId),
}));

export const tasks = pgTable("tasks", {
  id: uuid("id").defaultRandom().primaryKey(),
  orgId: uuid("org_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  projectId: uuid("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
  assignedTo: uuid("assigned_to").notNull().references(() => people.id),
  createdBy: uuid("created_by").references(() => people.id),
  type: taskType("type").notNull(),
  title: text("title").notNull(),
  context: text("context"),
  searchVector: tsvector("search_vector").generatedAlwaysAs(
    sql`to_tsvector('english', coalesce(title, '') || ' ' || coalesce(context, ''))`,
  ),
  priority: taskPriority("priority").notNull().default("normal"),
  requiresDailyUpdate: boolean("requires_daily_update").default(true).notNull(),
  source: taskSource("source").notNull().default("manual"),
  plannedWeek: text("planned_week"),
  startDate: text("start_date"),
  dueDate: text("due_date"),
  checklist: jsonb("checklist").$type<Array<{ id: string; text: string; done: boolean }>>().default([]),
  timeEstimate: integer("time_estimate"),
  timeSpent: integer("time_spent").default(0).notNull(),
  // Execution visibility tracking
  seenAt: timestamp("seen_at", { withTimezone: true }),
  acknowledgedAt: timestamp("acknowledged_at", { withTimezone: true }),
  startedAt: timestamp("started_at", { withTimezone: true }),
  submittedAt: timestamp("submitted_at", { withTimezone: true }),
  acknowledgementRequired: boolean("acknowledgement_required").default(false).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  completedAt: timestamp("completed_at", { withTimezone: true }),
}, (table) => ({
  projectIdx: index("tasks_project_idx").on(table.projectId),
  assigneeIdx: index("tasks_assignee_idx").on(table.assignedTo),
  orgIdx: index("tasks_org_idx").on(table.orgId),
  weekIdx: index("tasks_org_week_idx").on(table.orgId, table.plannedWeek),
  assigneeSeenIdx: index("tasks_assignee_seen_idx").on(table.assignedTo, table.seenAt),
  assigneeStartedIdx: index("tasks_assignee_started_idx").on(table.assignedTo, table.startedAt),
  orgExecutionIdx: index("tasks_org_execution_idx").on(table.orgId, table.assignedTo),
  searchVectorIdx: index("tasks_search_vector_idx").using("gin", table.searchVector),
}));

export const taskState = pgTable("task_state", {
  taskId: uuid("task_id").notNull().references(() => tasks.id, { onDelete: "cascade" }),
  orgId: uuid("org_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  status: taskStatus("status").notNull().default("active"),
  lastUpdateAt: text("last_update_at"),
  lastUpdateNote: text("last_update_note"),
  openBlockerId: uuid("open_blocker_id").references(() => blockers.id),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => ({
  pk: uniqueIndex("task_state_pk").on(table.taskId),
  orgStatusIdx: index("task_state_org_status_idx").on(table.orgId, table.status),
}));

export const taskUpdates = pgTable("task_updates", {
  id: uuid("id").defaultRandom().primaryKey(),
  orgId: uuid("org_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  taskId: uuid("task_id").notNull().references(() => tasks.id, { onDelete: "cascade" }),
  personId: uuid("person_id").notNull().references(() => people.id),
  workDate: text("work_date").notNull(),
  choice: updateChoice("choice").notNull(),
  note: text("note"),
  waitingOnType: text("waiting_on_type"),
  waitingOnPersonId: uuid("waiting_on_person_id").references(() => people.id),
  aiSuggested: boolean("ai_suggested").default(false).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  editedAt: timestamp("edited_at", { withTimezone: true }),
}, (table) => ({
  taskDateIdx: uniqueIndex("task_updates_task_date_idx").on(table.taskId, table.workDate),
  personDateIdx: index("task_updates_person_date_idx").on(table.personId, table.workDate),
  orgDateIdx: index("task_updates_org_date_idx").on(table.orgId, table.workDate),
}));

export const taskContextLinks = pgTable("task_context_links", {
  id: uuid("id").defaultRandom().primaryKey(),
  orgId: uuid("org_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  taskId: uuid("task_id").notNull().references(() => tasks.id, { onDelete: "cascade" }),
  kind: taskContextLinkKind("kind").notNull(),
  targetId: uuid("target_id"),
  label: text("label").notNull(),
  url: text("url"),
  createdBy: uuid("created_by").references(() => people.id),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => ({
  taskIdx: index("task_context_links_task_idx").on(table.taskId),
  orgIdx: index("task_context_links_org_idx").on(table.orgId),
}));

export const taskAttachments = pgTable("task_attachments", {
  id: uuid("id").defaultRandom().primaryKey(),
  orgId: uuid("org_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  taskId: uuid("task_id").notNull().references(() => tasks.id, { onDelete: "cascade" }),
  uploadedBy: uuid("uploaded_by").notNull().references(() => people.id),
  fileName: text("file_name").notNull(),
  fileSize: integer("file_size").notNull(),
  fileType: text("file_type").notNull(),
  storageKey: text("storage_key").notNull(),
  description: text("description"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => ({
  taskIdx: index("task_attachments_task_idx").on(table.taskId),
  orgIdx: index("task_attachments_org_idx").on(table.orgId),
}));

export const qaTaskAttachments = pgTable("qa_task_attachments", {
  id: uuid("id").defaultRandom().primaryKey(),
  orgId: uuid("org_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  qaTaskId: uuid("qa_task_id").notNull().references(() => qaTasks.id, { onDelete: "cascade" }),
  uploadedBy: uuid("uploaded_by").notNull().references(() => people.id),
  fileName: text("file_name").notNull(),
  fileSize: integer("file_size").notNull(),
  fileType: text("file_type").notNull(),
  storageKey: text("storage_key").notNull(),
  description: text("description"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => ({
  qaTaskIdx: index("qa_task_attachments_qa_task_idx").on(table.qaTaskId),
  orgIdx: index("qa_task_attachments_org_idx").on(table.orgId),
}));

export const weeklyPlans = pgTable("weekly_plans", {
  id: uuid("id").defaultRandom().primaryKey(),
  orgId: uuid("org_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  weekStart: text("week_start").notNull(),
  status: weeklyPlanStatus("status").notNull().default("draft"),
  createdBy: uuid("created_by").notNull().references(() => people.id),
  publishedAt: timestamp("published_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => ({
  orgWeekIdx: uniqueIndex("weekly_plans_org_week_idx").on(table.orgId, table.weekStart),
}));

export const blockers = pgTable("blockers", {
  id: uuid("id").defaultRandom().primaryKey(),
  orgId: uuid("org_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  projectId: uuid("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
  taskId: uuid("task_id").notNull().references(() => tasks.id, { onDelete: "cascade" }),
  openedBy: uuid("opened_by").notNull().references(() => people.id),
  description: text("description").notNull(),
  waitingOnType: text("waiting_on_type"),
  waitingOnPersonId: uuid("waiting_on_person_id").references(() => people.id),
  status: blockerStatus("status").notNull().default("active"),
  openedAt: timestamp("opened_at", { withTimezone: true }).defaultNow().notNull(),
  resolvedAt: timestamp("resolved_at", { withTimezone: true }),
}, (table) => ({
  taskIdx: index("blockers_task_idx").on(table.taskId),
  orgStatusIdx: index("blockers_org_status_idx").on(table.orgId, table.status),
  projectStatusIdx: index("blockers_project_status_idx").on(table.projectId, table.status),
}));

export const commitments = pgTable("commitments", {
  id: uuid("id").defaultRandom().primaryKey(),
  orgId: uuid("org_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  projectId: uuid("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
  taskId: uuid("task_id").references(() => tasks.id),
  ownerId: uuid("owner_id").notNull().references(() => people.id),
  text: text("text").notNull(),
  dueAt: timestamp("due_at", { withTimezone: true }),
  sourceMessageId: uuid("source_message_id"),
  status: commitmentStatus("status").notNull().default("open"),
  confirmedByHuman: boolean("confirmed_by_human").default(false).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => ({
  projectStatusIdx: index("commitments_project_status_idx").on(table.projectId, table.status),
  ownerStatusIdx: index("commitments_owner_status_idx").on(table.ownerId, table.status),
  orgStatusIdx: index("commitments_org_status_idx").on(table.orgId, table.status),
}));

export const clientMessages = pgTable("client_messages", {
  id: uuid("id").defaultRandom().primaryKey(),
  orgId: uuid("org_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  projectId: uuid("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
  clientId: uuid("client_id").notNull().references(() => clients.id, { onDelete: "cascade" }),
  direction: messageDirection("direction").notNull(),
  channel: messageChannel("channel").notNull(),
  text: text("text").notNull(),
  sentBy: uuid("sent_by").references(() => people.id),
  inboundMessageId: uuid("inbound_message_id"),
  occurredAt: timestamp("occurred_at", { withTimezone: true }).defaultNow().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => ({
  projectTimeIdx: index("client_messages_project_time_idx").on(table.projectId, table.occurredAt),
  orgIdx: index("client_messages_org_idx").on(table.orgId),
  inboundIdx: index("client_messages_inbound_idx").on(table.inboundMessageId),
}));

export const replyDrafts = pgTable("reply_drafts", {
  id: uuid("id").defaultRandom().primaryKey(),
  orgId: uuid("org_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  projectId: uuid("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
  inboundMessageId: uuid("inbound_message_id").notNull().references(() => clientMessages.id, { onDelete: "cascade" }),
  developerId: uuid("developer_id").notNull().references(() => people.id),
  aiRunId: uuid("ai_run_id"),
  draftText: text("draft_text").notNull(),
  finalText: text("final_text"),
  instructions: text("instructions"),
  version: integer("version").notNull().default(1),
  supersededAt: timestamp("superseded_at", { withTimezone: true }),
  sentMessageId: uuid("sent_message_id"),
  claimFlags: jsonb("claim_flags").$type<Array<{
    claim: string;
    class: "informational" | "verifiable" | "commitment";
    evidenceFound: boolean;
    evidenceRefs: string[];
  }>>().default([]),
  status: replyDraftStatus("status").notNull().default("draft"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => ({
  messageIdx: index("reply_drafts_message_idx").on(table.inboundMessageId),
  orgStatusIdx: index("reply_drafts_org_status_idx").on(table.orgId, table.status),
  currentIdx: index("reply_drafts_current_idx").on(table.inboundMessageId, table.supersededAt),
}));

export const activityEvents = pgTable("activity_events", {
  id: uuid("id").defaultRandom().primaryKey(),
  orgId: uuid("org_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  projectId: uuid("project_id").references(() => projects.id),
  taskId: uuid("task_id").references(() => tasks.id),
  actorId: uuid("actor_id").references(() => people.id),
  eventType: text("event_type").notNull(),
  payload: jsonb("payload").$type<Record<string, unknown>>().default({}),
  occurredAt: timestamp("occurred_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => ({
  projectTimeIdx: index("activity_events_project_time_idx").on(table.projectId, table.occurredAt),
  taskTimeIdx: index("activity_events_task_time_idx").on(table.taskId, table.occurredAt),
  orgTypeIdx: index("activity_events_org_type_idx").on(table.orgId, table.eventType),
  taskTypeTimeIdx: index("events_task_type_time_idx").on(table.taskId, table.eventType, table.occurredAt),
}));

export const externalEvents = pgTable("external_events", {
  id: uuid("id").defaultRandom().primaryKey(),
  orgId: uuid("org_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  source: text("source").notNull(),
  externalEventId: text("external_event_id").notNull(),
  externalType: text("external_type").notNull(),
  projectId: uuid("project_id").references(() => projects.id),
  rawPayload: jsonb("raw_payload").$type<Record<string, unknown>>().default({}),
  normalizedEventId: uuid("normalized_event_id"),
  processed: boolean("processed").default(false).notNull(),
  receivedAt: timestamp("received_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => ({
  sourceEventIdx: uniqueIndex("external_events_source_event_idx").on(table.source, table.externalEventId),
}));

export const aiRuns = pgTable("ai_runs", {
  id: uuid("id").defaultRandom().primaryKey(),
  orgId: uuid("org_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  runType: text("run_type").notNull(),
  projectId: uuid("project_id").references(() => projects.id),
  promptVersion: text("prompt_version").notNull().default("v1"),
  model: text("model").notNull().default("mock"),
  contextSources: jsonb("context_sources").$type<string[]>().default([]),
  output: text("output").notNull(),
  latencyMs: integer("latency_ms"),
  tokensIn: integer("tokens_in"),
  tokensOut: integer("tokens_out"),
  costUsd: integer("cost_usd"),
  acceptedUnchanged: boolean("accepted_unchanged"),
  editedOutput: text("edited_output"),
  provider: text("provider"),
  fallbackFrom: text("fallback_from"),
  status: text("status"),
  errorType: text("error_type"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => ({
  orgIdx: index("ai_runs_org_idx").on(table.orgId),
}));

export interface OrganizationAiFallback {
  providerId: string;
  model: string;
}

export const organizationAiProviders = pgTable("organization_ai_providers", {
  id: uuid("id").defaultRandom().primaryKey(),
  orgId: uuid("org_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  provider: text("provider").notNull(),
  label: text("label").notNull(),
  credentialsEncrypted: jsonb("credentials_encrypted").$type<EncryptedCredential>().notNull(),
  credentialMask: text("credential_mask").notNull(),
  providerConfig: jsonb("provider_config").$type<Record<string, unknown>>().notNull().default({}),
  isActive: boolean("is_active").notNull().default(true),
  lastTestStatus: text("last_test_status"),
  lastTestMessage: text("last_test_message"),
  lastTestedAt: timestamp("last_tested_at", { withTimezone: true }),
  createdBy: uuid("created_by").references(() => people.id),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => ({
  orgProviderLabelUnique: unique("organization_ai_providers_org_provider_label_unique").on(table.orgId, table.provider, table.label),
  orgIdx: index("organization_ai_providers_org_idx").on(table.orgId),
  orgActiveIdx: index("organization_ai_providers_org_active_idx").on(table.orgId, table.isActive),
}));

export const organizationAiRouting = pgTable("organization_ai_routing", {
  id: uuid("id").defaultRandom().primaryKey(),
  orgId: uuid("org_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  primaryProviderId: uuid("primary_provider_id").notNull().references(() => organizationAiProviders.id, { onDelete: "cascade" }),
  primaryModel: text("primary_model").notNull(),
  fallbacks: jsonb("fallbacks").$type<OrganizationAiFallback[]>().notNull().default([]),
  enabled: boolean("enabled").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => ({
  orgUnique: unique("organization_ai_routing_org_unique").on(table.orgId),
}));

export const importStatus = pgEnum("import_status", [
  "pending", "processing", "ready_for_review", "approved", "rejected", "failed",
]);
export const importFileType = pgEnum("import_file_type", [
  "markdown", "text", "json", "yaml", "code", "image", "other",
]);

export const projectImports = pgTable("project_imports", {
  id: uuid("id").defaultRandom().primaryKey(),
  orgId: uuid("org_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  clientId: uuid("client_id").references(() => clients.id),
  uploadedBy: uuid("uploaded_by").notNull().references(() => people.id),
  storageKey: text("storage_key").notNull(),
  originalFilename: text("original_filename").notNull(),
  fileSizeBytes: integer("file_size_bytes").notNull(),
  status: importStatus("status").notNull().default("pending"),
  errorMessage: text("error_message"),
  fileManifest: jsonb("file_manifest").$type<Array<{
    path: string;
    size: number;
    type: string;
    extracted: boolean;
  }>>().default([]),
  extractedText: text("extracted_text"),
  redactedText: text("redacted_text"),
  extractedData: jsonb("extracted_data").$type<{
    facts?: Array<{ fact: string; type: string; confidence: number; source?: string | null; sources?: string[] }>;
    knowledgeEntries?: Array<{ topic: string; content: string; source?: string | null; sources?: string[] }>;
    suggestedWork?: Array<{ title: string; reason: string; source?: string | null }>;
    clientContext?: Record<string, string>;
    overview?: string | null;
    modules?: Array<{ name: string; responsibility?: string; files?: string[] }>;
  }>(),
  reviewComment: text("review_comment"),
  reviewReviewedAt: timestamp("review_reviewed_at", { withTimezone: true }),
  reviewReviewedBy: uuid("review_reviewed_by").references(() => people.id),
  resultingProjectId: uuid("resulting_project_id").references(() => projects.id),
  targetProjectId: uuid("target_project_id").references(() => projects.id),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => ({
  orgStatusIdx: index("project_imports_org_status_idx").on(table.orgId, table.status),
  clientIdx: index("project_imports_client_idx").on(table.clientId),
  targetProjectIdx: index("project_imports_target_project_idx").on(table.targetProjectId),
}));

export const importedKnowledge = pgTable("imported_knowledge", {
  id: uuid("id").defaultRandom().primaryKey(),
  orgId: uuid("org_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  projectId: uuid("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
  importId: uuid("import_id").references(() => projectImports.id, { onDelete: "set null" }),
  topic: text("topic").notNull(),
  content: text("content").notNull(),
  searchVector: tsvector("search_vector").generatedAlwaysAs(
    sql`to_tsvector('english', coalesce(topic, '') || ' ' || coalesce(content, ''))`,
  ),
  sourceFile: text("source_file"),
  /** manual | zip | github — manual rows are never removed by reconciliation. */
  sourceType: text("source_type").notNull().default("import"),
  tags: jsonb("tags").$type<string[]>().default([]),
  embedding: jsonb("embedding").$type<number[]>(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => ({
  projectIdx: index("imported_knowledge_project_idx").on(table.projectId),
  orgIdx: index("imported_knowledge_org_idx").on(table.orgId),
  searchVectorIdx: index("imported_knowledge_search_vector_idx").using("gin", table.searchVector),
}));

export const notifications = pgTable("notifications", {
  id: uuid("id").defaultRandom().primaryKey(),
  orgId: uuid("org_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  personId: uuid("person_id").notNull().references(() => people.id, { onDelete: "cascade" }),
  type: text("type").notNull(),
  title: text("title").notNull(),
  message: text("message"),
  linkHref: text("link_href"),
  status: text("status").notNull().default("unread"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  readAt: timestamp("read_at", { withTimezone: true }),
}, (table) => ({
  personStatusIdx: index("notifications_person_status_idx").on(table.personId, table.status),
  personTimeIdx: index("notifications_person_time_idx").on(table.personId, table.createdAt),
}));

export const workSessions = pgTable("work_sessions", {
  id: uuid("id").defaultRandom().primaryKey(),
  orgId: uuid("org_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  personId: uuid("person_id").notNull().references(() => people.id, { onDelete: "cascade" }),
  workDate: text("work_date").notNull(),
  checkedInAt: timestamp("checked_in_at", { withTimezone: true }).notNull(),
  dayClosedAt: timestamp("day_closed_at", { withTimezone: true }),
  checkedOutAt: timestamp("checked_out_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => ({
  personDateIdx: uniqueIndex("work_sessions_person_date_idx").on(table.personId, table.workDate),
  orgDateIdx: index("work_sessions_org_date_idx").on(table.orgId, table.workDate),
}));

export const breakSessions = pgTable("break_sessions", {
  id: uuid("id").defaultRandom().primaryKey(),
  orgId: uuid("org_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  personId: uuid("person_id").notNull().references(() => people.id, { onDelete: "cascade" }),
  startedAt: timestamp("started_at", { withTimezone: true }).notNull(),
  endedAt: timestamp("ended_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => ({
  personIdx: index("break_sessions_person_idx").on(table.personId),
  orgPersonIdx: index("break_sessions_org_person_idx").on(table.orgId, table.personId),
}));

export const qaStatus = pgEnum("qa_status", ["pending", "in_progress", "changes_requested", "passed", "cancelled"]);

export const qaTasks = pgTable("qa_tasks", {
  id: uuid("id").defaultRandom().primaryKey(),
  orgId: uuid("org_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  projectId: uuid("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
  sourceTaskId: uuid("source_task_id").notNull().references(() => tasks.id, { onDelete: "cascade" }),
  createdBy: uuid("created_by").notNull().references(() => people.id),
  assignedTo: uuid("assigned_to").notNull().references(() => people.id),
  message: text("message").notNull(),
  status: qaStatus("status").notNull().default("pending"),
  reasonNotStarted: text("reason_not_started"),
  deadlineAt: timestamp("deadline_at", { withTimezone: true }),
  startedAt: timestamp("started_at", { withTimezone: true }),
  passedAt: timestamp("passed_at", { withTimezone: true }),
  changesRequestedAt: timestamp("changes_requested_at", { withTimezone: true }),
  completedAt: timestamp("completed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => ({
  orgStatusIdx: index("qa_tasks_org_status_idx").on(table.orgId, table.status),
  assigneeStatusIdx: index("qa_tasks_assignee_status_idx").on(table.assignedTo, table.status),
  sourceTaskIdx: index("qa_tasks_source_task_idx").on(table.sourceTaskId),
}));

export const teams = pgTable("teams", {
  id: uuid("id").defaultRandom().primaryKey(),
  orgId: uuid("org_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  leadId: uuid("lead_id").references(() => people.id, { onDelete: "set null" }),
  archived: boolean("archived").default(false).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => ({
  orgIdx: index("teams_org_idx").on(table.orgId),
  orgNameIdx: index("teams_org_name_idx").on(table.orgId, table.name),
  leadIdx: index("teams_lead_idx").on(table.leadId),
}));

export const teamMembers = pgTable("team_members", {
  id: uuid("id").defaultRandom().primaryKey(),
  teamId: uuid("team_id").notNull().references(() => teams.id, { onDelete: "cascade" }),
  personId: uuid("person_id").notNull().references(() => people.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => ({
  teamPersonIdx: uniqueIndex("team_members_team_person_idx").on(table.teamId, table.personId),
  personIdx: index("team_members_person_idx").on(table.personId),
}));

export const organizationInvites = pgTable("organization_invites", {
  id: uuid("id").defaultRandom().primaryKey(),
  orgId: uuid("org_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  email: text("email").notNull(),
  role: text("role").notNull().default("developer"),
  teamId: uuid("team_id").references(() => teams.id, { onDelete: "set null" }),
  tokenHash: text("token_hash").notNull(),
  invitedBy: uuid("invited_by").notNull().references(() => people.id),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  acceptedAt: timestamp("accepted_at", { withTimezone: true }),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => ({
  orgIdx: index("org_invites_org_idx").on(table.orgId),
  emailIdx: index("org_invites_org_email_idx").on(table.orgId, table.email),
  tokenIdx: uniqueIndex("org_invites_token_idx").on(table.tokenHash),
}));

export const projectIntegrations = pgTable("project_integrations", {
  id: uuid("id").defaultRandom().primaryKey(),
  orgId: uuid("org_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  projectId: uuid("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
  provider: text("provider").notNull().default("github"),
  externalAccountId: text("external_account_id"),
  externalRepoId: text("external_repo_id"),
  repositoryOwner: text("repository_owner"),
  repositoryName: text("repository_name"),
  installationId: text("installation_id"),
  defaultBranch: text("default_branch"),
  detectionEnabled: boolean("detection_enabled").notNull().default(true),
  eventTypes: jsonb("event_types").$type<string[]>().notNull().default(["push", "pull_request"]),
  lastDetectedSha: text("last_detected_sha"),
  lastSyncedSha: text("last_synced_sha"),
  lastDetectedAt: timestamp("last_detected_at", { withTimezone: true }),
  lastSyncedAt: timestamp("last_synced_at", { withTimezone: true }),
  lastSyncStatus: text("last_sync_status"),
  lastSyncError: text("last_sync_error"),
  active: boolean("active").default(true).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => ({
  orgIdx: index("project_integrations_org_idx").on(table.orgId),
  projectIdx: index("project_integrations_project_idx").on(table.projectId),
  providerRepoIdx: index("project_integrations_provider_repo_idx").on(table.provider, table.repositoryOwner, table.repositoryName),
  // Webhook resolution uses installation id + repository id. The unique index
  // also enforces one active repository mapping per installation/repository.
  installationRepoIdx: uniqueIndex("project_integrations_installation_repo_idx")
    .on(table.orgId, table.installationId, table.externalRepoId),
  // v1 product constraint: one integration row per project.
  projectUniqueIdx: uniqueIndex("project_integrations_project_unique_idx").on(table.projectId),
}));

/**
 * One concise, continuously maintained overview per project.
 */
export const projectOverviews = pgTable("project_overviews", {
  id: uuid("id").defaultRandom().primaryKey(),
  orgId: uuid("org_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  projectId: uuid("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
  content: text("content").notNull(),
  model: text("model"),
  promptVersion: text("prompt_version"),
  sources: jsonb("sources").$type<Array<Record<string, unknown>>>().notNull().default([]),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => ({
  orgProjectUnique: uniqueIndex("project_overviews_org_project_idx").on(table.orgId, table.projectId),
  projectIdx: index("project_overviews_project_idx").on(table.projectId),
}));

/**
 * Source-file manifest. One row per file per project, with content hash and
 * (for GitHub sources) repository/commit/blob provenance.
 */
export const sourceFiles = pgTable("source_files", {
  id: uuid("id").defaultRandom().primaryKey(),
  orgId: uuid("org_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  projectId: uuid("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
  sourceType: text("source_type").notNull().default("zip"),
  path: text("path").notNull(),
  contentHash: text("content_hash").notNull(),
  repositoryId: text("repository_id"),
  repositoryOwner: text("repository_owner"),
  repositoryName: text("repository_name"),
  branch: text("branch"),
  blobSha: text("blob_sha"),
  commitSha: text("commit_sha"),
  status: text("status").notNull().default("pending"),
  lastProcessedAt: timestamp("last_processed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => ({
  projectSourcePathIdx: uniqueIndex("source_files_project_source_path_idx")
    .on(table.orgId, table.projectId, table.sourceType, table.path),
  projectIdx: index("source_files_project_idx").on(table.projectId),
  projectStatusIdx: index("source_files_project_status_idx").on(table.projectId, table.status),
}));

/** Many-to-many: imported knowledge ↔ source files. */
export const importedKnowledgeSources = pgTable("imported_knowledge_sources", {
  id: uuid("id").defaultRandom().primaryKey(),
  orgId: uuid("org_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  knowledgeId: uuid("knowledge_id").notNull().references(() => importedKnowledge.id, { onDelete: "cascade" }),
  sourceFileId: uuid("source_file_id").notNull().references(() => sourceFiles.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => ({
  knowledgeSourceUnique: uniqueIndex("imported_knowledge_sources_unique_idx").on(table.knowledgeId, table.sourceFileId),
  sourceFileIdx: index("imported_knowledge_sources_source_idx").on(table.sourceFileId),
  orgIdx: index("imported_knowledge_sources_org_idx").on(table.orgId),
}));

/** Many-to-many: project facts ↔ source files. */
export const projectFactSources = pgTable("project_fact_sources", {
  id: uuid("id").defaultRandom().primaryKey(),
  orgId: uuid("org_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  factId: uuid("fact_id").notNull().references(() => projectFacts.id, { onDelete: "cascade" }),
  sourceFileId: uuid("source_file_id").notNull().references(() => sourceFiles.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => ({
  factSourceUnique: uniqueIndex("project_fact_sources_unique_idx").on(table.factId, table.sourceFileId),
  sourceFileIdx: index("project_fact_sources_source_idx").on(table.sourceFileId),
  orgIdx: index("project_fact_sources_org_idx").on(table.orgId),
}));

/**
 * GitHub App installation records, scoped to the Kept organisation that
 * connected the account. A project references an installation through
 * `project_integrations.installation_id`.
 */
export const githubInstallations = pgTable("github_installations", {
  id: uuid("id").defaultRandom().primaryKey(),
  orgId: uuid("org_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  installationId: text("installation_id").notNull(),
  accountLogin: text("account_login").notNull(),
  accountType: text("account_type"),
  accountId: text("account_id"),
  avatarUrl: text("avatar_url"),
  status: text("status").notNull().default("active"),
  createdBy: uuid("created_by").references(() => people.id),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => ({
  orgInstallationUnique: uniqueIndex("github_installations_org_installation_idx").on(table.orgId, table.installationId),
  orgIdx: index("github_installations_org_idx").on(table.orgId),
}));

/**
 * Database-backed GitHub synchronisation jobs.
 */
export const githubSyncJobs = pgTable("github_sync_jobs", {
  id: uuid("id").defaultRandom().primaryKey(),
  orgId: uuid("org_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  projectId: uuid("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
  installationId: text("installation_id").notNull(),
  repositoryId: text("repository_id").notNull(),
  repositoryOwner: text("repository_owner").notNull(),
  repositoryName: text("repository_name").notNull(),
  branch: text("branch"),
  beforeSha: text("before_sha"),
  afterSha: text("after_sha").notNull(),
  forced: boolean("forced").notNull().default(false),
  status: text("status").notNull().default("pending"),
  attempts: integer("attempts").notNull().default(0),
  nextAttemptAt: timestamp("next_attempt_at", { withTimezone: true }),
  lastError: text("last_error"),
  claimedAt: timestamp("claimed_at", { withTimezone: true }),
  claimedWorker: text("claimed_worker"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => ({
  orgProjectIdx: index("github_sync_jobs_org_project_idx").on(table.orgId, table.projectId),
  statusAttemptIdx: index("github_sync_jobs_status_attempt_idx").on(table.status, table.nextAttemptAt),
  repoIdx: index("github_sync_jobs_repo_idx").on(table.installationId, table.repositoryId),
}));

/**
 * Reviewable AI proposals for project knowledge changes. Nothing is applied
 * until a user approves a proposal.
 */
export const knowledgeProposals = pgTable("knowledge_proposals", {
  id: uuid("id").defaultRandom().primaryKey(),
  orgId: uuid("org_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  projectId: uuid("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
  changeType: text("change_type").notNull(),
  kind: text("kind").notNull(),
  targetFactId: uuid("target_fact_id"),
  targetKnowledgeId: uuid("target_knowledge_id"),
  proposedFactType: text("proposed_fact_type"),
  proposedFact: text("proposed_fact"),
  proposedTopic: text("proposed_topic"),
  proposedContent: text("proposed_content"),
  provenance: jsonb("provenance").$type<KnowledgeProposalProvenance>().notNull(),
  rationale: text("rationale"),
  confidence: integer("confidence").notNull().default(70),
  status: text("status").notNull().default("pending"),
  reviewedBy: uuid("reviewed_by").references(() => people.id),
  reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => ({
  projectStatusIdx: index("knowledge_proposals_project_status_idx").on(table.projectId, table.status),
  orgIdx: index("knowledge_proposals_org_idx").on(table.orgId),
}));
