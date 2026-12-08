CREATE TYPE "public"."blocker_status" AS ENUM('active', 'resolved');--> statement-breakpoint
CREATE TYPE "public"."client_technical_level" AS ENUM('non-technical', 'moderate', 'technical');--> statement-breakpoint
CREATE TYPE "public"."commitment_status" AS ENUM('open', 'met', 'missed', 'withdrawn');--> statement-breakpoint
CREATE TYPE "public"."import_file_type" AS ENUM('markdown', 'text', 'json', 'yaml', 'code', 'image', 'other');--> statement-breakpoint
CREATE TYPE "public"."import_status" AS ENUM('pending', 'processing', 'ready_for_review', 'approved', 'rejected', 'failed');--> statement-breakpoint
CREATE TYPE "public"."message_channel" AS ENUM('email', 'slack', 'github');--> statement-breakpoint
CREATE TYPE "public"."message_direction" AS ENUM('inbound', 'outbound');--> statement-breakpoint
CREATE TYPE "public"."person_role" AS ENUM('owner', 'ceo', 'admin', 'manager', 'team_lead', 'developer', 'qa', 'bd');--> statement-breakpoint
CREATE TYPE "public"."project_assignment_role" AS ENUM('owner', 'contributor');--> statement-breakpoint
CREATE TYPE "public"."project_status" AS ENUM('active', 'paused', 'completed', 'archived');--> statement-breakpoint
CREATE TYPE "public"."qa_status" AS ENUM('pending', 'in_progress', 'changes_requested', 'passed', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."reply_draft_status" AS ENUM('draft', 'approved', 'discarded', 'sent');--> statement-breakpoint
CREATE TYPE "public"."task_context_link_kind" AS ENUM('knowledge', 'client_message', 'fact', 'url', 'pr');--> statement-breakpoint
CREATE TYPE "public"."task_priority" AS ENUM('low', 'normal', 'high', 'urgent');--> statement-breakpoint
CREATE TYPE "public"."task_source" AS ENUM('manual', 'client_message', 'weekly_plan', 'ai_suggestion', 'import');--> statement-breakpoint
CREATE TYPE "public"."task_status" AS ENUM('planned', 'active', 'blocked', 'completed', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."task_type" AS ENUM('project', 'feature', 'support', 'bug', 'investigation', 'maintenance', 'recurring');--> statement-breakpoint
CREATE TYPE "public"."update_choice" AS ENUM('progress', 'blocked', 'no_activity', 'completed');--> statement-breakpoint
CREATE TYPE "public"."weekly_plan_status" AS ENUM('draft', 'published');--> statement-breakpoint
CREATE TABLE "activity_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"project_id" uuid,
	"task_id" uuid,
	"actor_id" uuid,
	"event_type" text NOT NULL,
	"payload" jsonb DEFAULT '{}'::jsonb,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ai_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"run_type" text NOT NULL,
	"project_id" uuid,
	"prompt_version" text DEFAULT 'v1' NOT NULL,
	"model" text DEFAULT 'mock' NOT NULL,
	"context_sources" jsonb DEFAULT '[]'::jsonb,
	"output" text NOT NULL,
	"latency_ms" integer,
	"tokens_in" integer,
	"tokens_out" integer,
	"cost_usd" integer,
	"accepted_unchanged" boolean,
	"edited_output" text,
	"provider" text,
	"fallback_from" text,
	"status" text,
	"error_type" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "blockers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"task_id" uuid NOT NULL,
	"opened_by" uuid NOT NULL,
	"description" text NOT NULL,
	"waiting_on_type" text,
	"waiting_on_person_id" uuid,
	"status" "blocker_status" DEFAULT 'active' NOT NULL,
	"opened_at" timestamp with time zone DEFAULT now() NOT NULL,
	"resolved_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "break_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"person_id" uuid NOT NULL,
	"started_at" timestamp with time zone NOT NULL,
	"ended_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "client_messages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"client_id" uuid NOT NULL,
	"direction" "message_direction" NOT NULL,
	"channel" "message_channel" NOT NULL,
	"text" text NOT NULL,
	"sent_by" uuid,
	"inbound_message_id" uuid,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "clients" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"name" text NOT NULL,
	"contact_name" text NOT NULL,
	"email" text,
	"technical_level" "client_technical_level" DEFAULT 'moderate' NOT NULL,
	"communication_tone" text DEFAULT 'professional' NOT NULL,
	"preferred_detail" text DEFAULT 'balanced' NOT NULL,
	"preferred_language" text DEFAULT 'en' NOT NULL,
	"terminology_notes" text,
	"communication_notes" text,
	"notes" text,
	"search_vector" tsvector GENERATED ALWAYS AS (to_tsvector('english', coalesce(name, '') || ' ' || coalesce(contact_name, '') || ' ' || coalesce(email, '') || ' ' || coalesce(notes, '') || ' ' || coalesce(communication_notes, ''))) STORED,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "commitments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"task_id" uuid,
	"owner_id" uuid NOT NULL,
	"text" text NOT NULL,
	"due_at" timestamp with time zone,
	"source_message_id" uuid,
	"status" "commitment_status" DEFAULT 'open' NOT NULL,
	"confirmed_by_human" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "external_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"source" text NOT NULL,
	"external_event_id" text NOT NULL,
	"external_type" text NOT NULL,
	"project_id" uuid,
	"raw_payload" jsonb DEFAULT '{}'::jsonb,
	"normalized_event_id" uuid,
	"processed" boolean DEFAULT false NOT NULL,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "imported_knowledge" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"import_id" uuid,
	"topic" text NOT NULL,
	"content" text NOT NULL,
	"search_vector" tsvector GENERATED ALWAYS AS (to_tsvector('english', coalesce(topic, '') || ' ' || coalesce(content, ''))) STORED,
	"source_file" text,
	"source_type" text DEFAULT 'import' NOT NULL,
	"tags" jsonb DEFAULT '[]'::jsonb,
	"embedding" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "notifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"person_id" uuid NOT NULL,
	"type" text NOT NULL,
	"title" text NOT NULL,
	"message" text,
	"link_href" text,
	"status" text DEFAULT 'unread' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"read_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "organization_invites" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"email" text NOT NULL,
	"role" text DEFAULT 'developer' NOT NULL,
	"team_id" uuid,
	"token_hash" text NOT NULL,
	"invited_by" uuid NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"accepted_at" timestamp with time zone,
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "organizations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"timezone" text DEFAULT 'UTC' NOT NULL,
	"trial_started_at" timestamp with time zone,
	"trial_ends_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "people" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid,
	"auth_user_id" text,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"role" "person_role" DEFAULT 'developer' NOT NULL,
	"avatar_url" text,
	"communication_profile" jsonb DEFAULT '{}'::jsonb,
	"active" boolean DEFAULT true NOT NULL,
	"search_vector" tsvector GENERATED ALWAYS AS (to_tsvector('english', coalesce(name, '') || ' ' || coalesce(email, ''))) STORED,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "project_assignments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"person_id" uuid NOT NULL,
	"role" "project_assignment_role" DEFAULT 'contributor' NOT NULL,
	"assigned_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "project_facts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"fact_type" text NOT NULL,
	"fact" text NOT NULL,
	"source" text,
	"source_type" text DEFAULT 'manual' NOT NULL,
	"confidence" integer DEFAULT 100 NOT NULL,
	"added_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "project_imports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"client_id" uuid,
	"uploaded_by" uuid NOT NULL,
	"storage_key" text NOT NULL,
	"original_filename" text NOT NULL,
	"file_size_bytes" integer NOT NULL,
	"status" "import_status" DEFAULT 'pending' NOT NULL,
	"error_message" text,
	"file_manifest" jsonb DEFAULT '[]'::jsonb,
	"extracted_text" text,
	"redacted_text" text,
	"extracted_data" jsonb,
	"review_comment" text,
	"review_reviewed_at" timestamp with time zone,
	"review_reviewed_by" uuid,
	"resulting_project_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "project_integrations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"provider" text DEFAULT 'github' NOT NULL,
	"external_account_id" text,
	"external_repo_id" text,
	"repository_owner" text,
	"repository_name" text,
	"installation_id" text,
	"default_branch" text,
	"detection_enabled" boolean DEFAULT true NOT NULL,
	"event_types" jsonb DEFAULT '["push","pull_request"]'::jsonb NOT NULL,
	"last_detected_sha" text,
	"last_synced_sha" text,
	"last_detected_at" timestamp with time zone,
	"last_synced_at" timestamp with time zone,
	"last_sync_status" text,
	"last_sync_error" text,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "projects" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"client_id" uuid NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"description" text,
	"search_vector" tsvector GENERATED ALWAYS AS (to_tsvector('english', coalesce(name, '') || ' ' || coalesce(description, ''))) STORED,
	"status" "project_status" DEFAULT 'active' NOT NULL,
	"created_from_lead" boolean DEFAULT false NOT NULL,
	"primary_owner_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "qa_task_attachments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"qa_task_id" uuid NOT NULL,
	"uploaded_by" uuid NOT NULL,
	"file_name" text NOT NULL,
	"file_size" integer NOT NULL,
	"file_type" text NOT NULL,
	"storage_key" text NOT NULL,
	"description" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "qa_tasks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"source_task_id" uuid NOT NULL,
	"created_by" uuid NOT NULL,
	"assigned_to" uuid NOT NULL,
	"message" text NOT NULL,
	"status" "qa_status" DEFAULT 'pending' NOT NULL,
	"reason_not_started" text,
	"deadline_at" timestamp with time zone,
	"started_at" timestamp with time zone,
	"passed_at" timestamp with time zone,
	"changes_requested_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "reply_drafts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"inbound_message_id" uuid NOT NULL,
	"developer_id" uuid NOT NULL,
	"ai_run_id" uuid,
	"draft_text" text NOT NULL,
	"final_text" text,
	"instructions" text,
	"version" integer DEFAULT 1 NOT NULL,
	"superseded_at" timestamp with time zone,
	"sent_message_id" uuid,
	"claim_flags" jsonb DEFAULT '[]'::jsonb,
	"status" "reply_draft_status" DEFAULT 'draft' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "task_attachments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"task_id" uuid NOT NULL,
	"uploaded_by" uuid NOT NULL,
	"file_name" text NOT NULL,
	"file_size" integer NOT NULL,
	"file_type" text NOT NULL,
	"storage_key" text NOT NULL,
	"description" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "task_context_links" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"task_id" uuid NOT NULL,
	"kind" "task_context_link_kind" NOT NULL,
	"target_id" uuid,
	"label" text NOT NULL,
	"url" text,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "task_state" (
	"task_id" uuid NOT NULL,
	"org_id" uuid NOT NULL,
	"status" "task_status" DEFAULT 'active' NOT NULL,
	"last_update_at" text,
	"last_update_note" text,
	"open_blocker_id" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "task_updates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"task_id" uuid NOT NULL,
	"person_id" uuid NOT NULL,
	"work_date" text NOT NULL,
	"choice" "update_choice" NOT NULL,
	"note" text,
	"waiting_on_type" text,
	"waiting_on_person_id" uuid,
	"ai_suggested" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"edited_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "tasks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"assigned_to" uuid NOT NULL,
	"created_by" uuid,
	"type" "task_type" NOT NULL,
	"title" text NOT NULL,
	"context" text,
	"search_vector" tsvector GENERATED ALWAYS AS (to_tsvector('english', coalesce(title, '') || ' ' || coalesce(context, ''))) STORED,
	"priority" "task_priority" DEFAULT 'normal' NOT NULL,
	"requires_daily_update" boolean DEFAULT true NOT NULL,
	"source" "task_source" DEFAULT 'manual' NOT NULL,
	"planned_week" text,
	"start_date" text,
	"due_date" text,
	"checklist" jsonb DEFAULT '[]'::jsonb,
	"time_estimate" integer,
	"time_spent" integer DEFAULT 0 NOT NULL,
	"seen_at" timestamp with time zone,
	"acknowledged_at" timestamp with time zone,
	"started_at" timestamp with time zone,
	"submitted_at" timestamp with time zone,
	"acknowledgement_required" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "team_members" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"team_id" uuid NOT NULL,
	"person_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "teams" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"name" text NOT NULL,
	"lead_id" uuid,
	"archived" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "weekly_plans" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"week_start" text NOT NULL,
	"status" "weekly_plan_status" DEFAULT 'draft' NOT NULL,
	"created_by" uuid NOT NULL,
	"published_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "work_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"person_id" uuid NOT NULL,
	"work_date" text NOT NULL,
	"checked_in_at" timestamp with time zone NOT NULL,
	"day_closed_at" timestamp with time zone,
	"checked_out_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "activity_events" ADD CONSTRAINT "activity_events_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "activity_events" ADD CONSTRAINT "activity_events_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "activity_events" ADD CONSTRAINT "activity_events_task_id_tasks_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."tasks"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "activity_events" ADD CONSTRAINT "activity_events_actor_id_people_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."people"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_runs" ADD CONSTRAINT "ai_runs_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_runs" ADD CONSTRAINT "ai_runs_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "blockers" ADD CONSTRAINT "blockers_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "blockers" ADD CONSTRAINT "blockers_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "blockers" ADD CONSTRAINT "blockers_task_id_tasks_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."tasks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "blockers" ADD CONSTRAINT "blockers_opened_by_people_id_fk" FOREIGN KEY ("opened_by") REFERENCES "public"."people"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "blockers" ADD CONSTRAINT "blockers_waiting_on_person_id_people_id_fk" FOREIGN KEY ("waiting_on_person_id") REFERENCES "public"."people"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "break_sessions" ADD CONSTRAINT "break_sessions_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "break_sessions" ADD CONSTRAINT "break_sessions_person_id_people_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."people"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "client_messages" ADD CONSTRAINT "client_messages_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "client_messages" ADD CONSTRAINT "client_messages_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "client_messages" ADD CONSTRAINT "client_messages_client_id_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."clients"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "client_messages" ADD CONSTRAINT "client_messages_sent_by_people_id_fk" FOREIGN KEY ("sent_by") REFERENCES "public"."people"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "clients" ADD CONSTRAINT "clients_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commitments" ADD CONSTRAINT "commitments_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commitments" ADD CONSTRAINT "commitments_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commitments" ADD CONSTRAINT "commitments_task_id_tasks_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."tasks"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commitments" ADD CONSTRAINT "commitments_owner_id_people_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."people"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "external_events" ADD CONSTRAINT "external_events_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "external_events" ADD CONSTRAINT "external_events_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "imported_knowledge" ADD CONSTRAINT "imported_knowledge_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "imported_knowledge" ADD CONSTRAINT "imported_knowledge_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "imported_knowledge" ADD CONSTRAINT "imported_knowledge_import_id_project_imports_id_fk" FOREIGN KEY ("import_id") REFERENCES "public"."project_imports"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_person_id_people_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."people"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organization_invites" ADD CONSTRAINT "organization_invites_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organization_invites" ADD CONSTRAINT "organization_invites_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organization_invites" ADD CONSTRAINT "organization_invites_invited_by_people_id_fk" FOREIGN KEY ("invited_by") REFERENCES "public"."people"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "people" ADD CONSTRAINT "people_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_assignments" ADD CONSTRAINT "project_assignments_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_assignments" ADD CONSTRAINT "project_assignments_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_assignments" ADD CONSTRAINT "project_assignments_person_id_people_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."people"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_assignments" ADD CONSTRAINT "project_assignments_assigned_by_people_id_fk" FOREIGN KEY ("assigned_by") REFERENCES "public"."people"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_facts" ADD CONSTRAINT "project_facts_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_facts" ADD CONSTRAINT "project_facts_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_facts" ADD CONSTRAINT "project_facts_added_by_people_id_fk" FOREIGN KEY ("added_by") REFERENCES "public"."people"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_imports" ADD CONSTRAINT "project_imports_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_imports" ADD CONSTRAINT "project_imports_client_id_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."clients"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_imports" ADD CONSTRAINT "project_imports_uploaded_by_people_id_fk" FOREIGN KEY ("uploaded_by") REFERENCES "public"."people"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_imports" ADD CONSTRAINT "project_imports_review_reviewed_by_people_id_fk" FOREIGN KEY ("review_reviewed_by") REFERENCES "public"."people"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_imports" ADD CONSTRAINT "project_imports_resulting_project_id_projects_id_fk" FOREIGN KEY ("resulting_project_id") REFERENCES "public"."projects"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_integrations" ADD CONSTRAINT "project_integrations_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_integrations" ADD CONSTRAINT "project_integrations_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "projects" ADD CONSTRAINT "projects_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "projects" ADD CONSTRAINT "projects_client_id_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."clients"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "projects" ADD CONSTRAINT "projects_primary_owner_id_people_id_fk" FOREIGN KEY ("primary_owner_id") REFERENCES "public"."people"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "qa_task_attachments" ADD CONSTRAINT "qa_task_attachments_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "qa_task_attachments" ADD CONSTRAINT "qa_task_attachments_qa_task_id_qa_tasks_id_fk" FOREIGN KEY ("qa_task_id") REFERENCES "public"."qa_tasks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "qa_task_attachments" ADD CONSTRAINT "qa_task_attachments_uploaded_by_people_id_fk" FOREIGN KEY ("uploaded_by") REFERENCES "public"."people"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "qa_tasks" ADD CONSTRAINT "qa_tasks_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "qa_tasks" ADD CONSTRAINT "qa_tasks_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "qa_tasks" ADD CONSTRAINT "qa_tasks_source_task_id_tasks_id_fk" FOREIGN KEY ("source_task_id") REFERENCES "public"."tasks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "qa_tasks" ADD CONSTRAINT "qa_tasks_created_by_people_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."people"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "qa_tasks" ADD CONSTRAINT "qa_tasks_assigned_to_people_id_fk" FOREIGN KEY ("assigned_to") REFERENCES "public"."people"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reply_drafts" ADD CONSTRAINT "reply_drafts_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reply_drafts" ADD CONSTRAINT "reply_drafts_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reply_drafts" ADD CONSTRAINT "reply_drafts_inbound_message_id_client_messages_id_fk" FOREIGN KEY ("inbound_message_id") REFERENCES "public"."client_messages"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reply_drafts" ADD CONSTRAINT "reply_drafts_developer_id_people_id_fk" FOREIGN KEY ("developer_id") REFERENCES "public"."people"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_attachments" ADD CONSTRAINT "task_attachments_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_attachments" ADD CONSTRAINT "task_attachments_task_id_tasks_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."tasks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_attachments" ADD CONSTRAINT "task_attachments_uploaded_by_people_id_fk" FOREIGN KEY ("uploaded_by") REFERENCES "public"."people"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_context_links" ADD CONSTRAINT "task_context_links_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_context_links" ADD CONSTRAINT "task_context_links_task_id_tasks_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."tasks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_context_links" ADD CONSTRAINT "task_context_links_created_by_people_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."people"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_state" ADD CONSTRAINT "task_state_task_id_tasks_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."tasks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_state" ADD CONSTRAINT "task_state_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_state" ADD CONSTRAINT "task_state_open_blocker_id_blockers_id_fk" FOREIGN KEY ("open_blocker_id") REFERENCES "public"."blockers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_updates" ADD CONSTRAINT "task_updates_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_updates" ADD CONSTRAINT "task_updates_task_id_tasks_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."tasks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_updates" ADD CONSTRAINT "task_updates_person_id_people_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."people"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_updates" ADD CONSTRAINT "task_updates_waiting_on_person_id_people_id_fk" FOREIGN KEY ("waiting_on_person_id") REFERENCES "public"."people"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_assigned_to_people_id_fk" FOREIGN KEY ("assigned_to") REFERENCES "public"."people"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_created_by_people_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."people"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_members" ADD CONSTRAINT "team_members_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_members" ADD CONSTRAINT "team_members_person_id_people_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."people"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teams" ADD CONSTRAINT "teams_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teams" ADD CONSTRAINT "teams_lead_id_people_id_fk" FOREIGN KEY ("lead_id") REFERENCES "public"."people"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "weekly_plans" ADD CONSTRAINT "weekly_plans_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "weekly_plans" ADD CONSTRAINT "weekly_plans_created_by_people_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."people"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "work_sessions" ADD CONSTRAINT "work_sessions_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "work_sessions" ADD CONSTRAINT "work_sessions_person_id_people_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."people"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "activity_events_project_time_idx" ON "activity_events" USING btree ("project_id","occurred_at");--> statement-breakpoint
CREATE INDEX "activity_events_task_time_idx" ON "activity_events" USING btree ("task_id","occurred_at");--> statement-breakpoint
CREATE INDEX "activity_events_org_type_idx" ON "activity_events" USING btree ("org_id","event_type");--> statement-breakpoint
CREATE INDEX "events_task_type_time_idx" ON "activity_events" USING btree ("task_id","event_type","occurred_at");--> statement-breakpoint
CREATE INDEX "ai_runs_org_idx" ON "ai_runs" USING btree ("org_id");--> statement-breakpoint
CREATE INDEX "blockers_task_idx" ON "blockers" USING btree ("task_id");--> statement-breakpoint
CREATE INDEX "blockers_org_status_idx" ON "blockers" USING btree ("org_id","status");--> statement-breakpoint
CREATE INDEX "blockers_project_status_idx" ON "blockers" USING btree ("project_id","status");--> statement-breakpoint
CREATE INDEX "break_sessions_person_idx" ON "break_sessions" USING btree ("person_id");--> statement-breakpoint
CREATE INDEX "break_sessions_org_person_idx" ON "break_sessions" USING btree ("org_id","person_id");--> statement-breakpoint
CREATE INDEX "client_messages_project_time_idx" ON "client_messages" USING btree ("project_id","occurred_at");--> statement-breakpoint
CREATE INDEX "client_messages_inbound_idx" ON "client_messages" USING btree ("inbound_message_id");--> statement-breakpoint
CREATE INDEX "client_messages_org_idx" ON "client_messages" USING btree ("org_id");--> statement-breakpoint
CREATE INDEX "clients_org_idx" ON "clients" USING btree ("org_id");--> statement-breakpoint
CREATE INDEX "commitments_project_status_idx" ON "commitments" USING btree ("project_id","status");--> statement-breakpoint
CREATE INDEX "commitments_owner_status_idx" ON "commitments" USING btree ("owner_id","status");--> statement-breakpoint
CREATE INDEX "commitments_org_status_idx" ON "commitments" USING btree ("org_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "external_events_source_event_idx" ON "external_events" USING btree ("source","external_event_id");--> statement-breakpoint
CREATE INDEX "imported_knowledge_project_idx" ON "imported_knowledge" USING btree ("project_id");--> statement-breakpoint
CREATE INDEX "imported_knowledge_org_idx" ON "imported_knowledge" USING btree ("org_id");--> statement-breakpoint
CREATE INDEX "notifications_person_status_idx" ON "notifications" USING btree ("person_id","status");--> statement-breakpoint
CREATE INDEX "notifications_person_time_idx" ON "notifications" USING btree ("person_id","created_at");--> statement-breakpoint
CREATE INDEX "org_invites_org_idx" ON "organization_invites" USING btree ("org_id");--> statement-breakpoint
CREATE INDEX "org_invites_org_email_idx" ON "organization_invites" USING btree ("org_id","email");--> statement-breakpoint
CREATE UNIQUE INDEX "org_invites_token_idx" ON "organization_invites" USING btree ("token_hash");--> statement-breakpoint
CREATE UNIQUE INDEX "organizations_slug_idx" ON "organizations" USING btree ("slug");--> statement-breakpoint
CREATE INDEX "people_org_idx" ON "people" USING btree ("org_id");--> statement-breakpoint
CREATE UNIQUE INDEX "people_email_idx" ON "people" USING btree ("email");--> statement-breakpoint
CREATE INDEX "people_auth_user_idx" ON "people" USING btree ("auth_user_id");--> statement-breakpoint
CREATE INDEX "people_org_role_idx" ON "people" USING btree ("org_id","role");--> statement-breakpoint
CREATE UNIQUE INDEX "project_assignments_project_person_idx" ON "project_assignments" USING btree ("project_id","person_id");--> statement-breakpoint
CREATE INDEX "project_assignments_person_idx" ON "project_assignments" USING btree ("person_id");--> statement-breakpoint
CREATE INDEX "project_assignments_org_idx" ON "project_assignments" USING btree ("org_id");--> statement-breakpoint
CREATE INDEX "project_facts_project_idx" ON "project_facts" USING btree ("project_id");--> statement-breakpoint
CREATE INDEX "project_imports_org_status_idx" ON "project_imports" USING btree ("org_id","status");--> statement-breakpoint
CREATE INDEX "project_imports_client_idx" ON "project_imports" USING btree ("client_id");--> statement-breakpoint
CREATE INDEX "project_integrations_org_idx" ON "project_integrations" USING btree ("org_id");--> statement-breakpoint
CREATE INDEX "project_integrations_project_idx" ON "project_integrations" USING btree ("project_id");--> statement-breakpoint
CREATE INDEX "project_integrations_provider_repo_idx" ON "project_integrations" USING btree ("provider","repository_owner","repository_name");--> statement-breakpoint
CREATE UNIQUE INDEX "project_integrations_installation_repo_idx" ON "project_integrations" USING btree ("org_id","installation_id","external_repo_id");--> statement-breakpoint
CREATE UNIQUE INDEX "project_integrations_project_unique_idx" ON "project_integrations" USING btree ("project_id");--> statement-breakpoint
CREATE INDEX "projects_org_idx" ON "projects" USING btree ("org_id");--> statement-breakpoint
CREATE INDEX "projects_org_status_idx" ON "projects" USING btree ("org_id","status");--> statement-breakpoint
CREATE INDEX "projects_client_idx" ON "projects" USING btree ("client_id");--> statement-breakpoint
CREATE INDEX "projects_owner_idx" ON "projects" USING btree ("primary_owner_id");--> statement-breakpoint
CREATE UNIQUE INDEX "projects_org_slug_idx" ON "projects" USING btree ("org_id","slug");--> statement-breakpoint
CREATE INDEX "qa_task_attachments_qa_task_idx" ON "qa_task_attachments" USING btree ("qa_task_id");--> statement-breakpoint
CREATE INDEX "qa_task_attachments_org_idx" ON "qa_task_attachments" USING btree ("org_id");--> statement-breakpoint
CREATE INDEX "qa_tasks_org_status_idx" ON "qa_tasks" USING btree ("org_id","status");--> statement-breakpoint
CREATE INDEX "qa_tasks_assignee_status_idx" ON "qa_tasks" USING btree ("assigned_to","status");--> statement-breakpoint
CREATE INDEX "qa_tasks_source_task_idx" ON "qa_tasks" USING btree ("source_task_id");--> statement-breakpoint
CREATE INDEX "reply_drafts_message_idx" ON "reply_drafts" USING btree ("inbound_message_id");--> statement-breakpoint
CREATE INDEX "reply_drafts_current_idx" ON "reply_drafts" USING btree ("inbound_message_id","superseded_at");--> statement-breakpoint
CREATE INDEX "reply_drafts_org_status_idx" ON "reply_drafts" USING btree ("org_id","status");--> statement-breakpoint
CREATE INDEX "task_attachments_task_idx" ON "task_attachments" USING btree ("task_id");--> statement-breakpoint
CREATE INDEX "task_attachments_org_idx" ON "task_attachments" USING btree ("org_id");--> statement-breakpoint
CREATE INDEX "task_context_links_task_idx" ON "task_context_links" USING btree ("task_id");--> statement-breakpoint
CREATE INDEX "task_context_links_org_idx" ON "task_context_links" USING btree ("org_id");--> statement-breakpoint
CREATE UNIQUE INDEX "task_state_pk" ON "task_state" USING btree ("task_id");--> statement-breakpoint
CREATE INDEX "task_state_org_status_idx" ON "task_state" USING btree ("org_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "task_updates_task_date_idx" ON "task_updates" USING btree ("task_id","work_date");--> statement-breakpoint
CREATE INDEX "task_updates_person_date_idx" ON "task_updates" USING btree ("person_id","work_date");--> statement-breakpoint
CREATE INDEX "task_updates_org_date_idx" ON "task_updates" USING btree ("org_id","work_date");--> statement-breakpoint
CREATE INDEX "tasks_project_idx" ON "tasks" USING btree ("project_id");--> statement-breakpoint
CREATE INDEX "tasks_assignee_idx" ON "tasks" USING btree ("assigned_to");--> statement-breakpoint
CREATE INDEX "tasks_org_idx" ON "tasks" USING btree ("org_id");--> statement-breakpoint
CREATE INDEX "tasks_org_week_idx" ON "tasks" USING btree ("org_id","planned_week");--> statement-breakpoint
CREATE INDEX "tasks_assignee_seen_idx" ON "tasks" USING btree ("assigned_to","seen_at");--> statement-breakpoint
CREATE INDEX "tasks_assignee_started_idx" ON "tasks" USING btree ("assigned_to","started_at");--> statement-breakpoint
CREATE INDEX "tasks_org_execution_idx" ON "tasks" USING btree ("org_id","assigned_to");--> statement-breakpoint
CREATE UNIQUE INDEX "team_members_team_person_idx" ON "team_members" USING btree ("team_id","person_id");--> statement-breakpoint
CREATE INDEX "team_members_person_idx" ON "team_members" USING btree ("person_id");--> statement-breakpoint
CREATE INDEX "teams_org_idx" ON "teams" USING btree ("org_id");--> statement-breakpoint
CREATE INDEX "teams_org_name_idx" ON "teams" USING btree ("org_id","name");--> statement-breakpoint
CREATE INDEX "teams_lead_idx" ON "teams" USING btree ("lead_id");--> statement-breakpoint
CREATE UNIQUE INDEX "weekly_plans_org_week_idx" ON "weekly_plans" USING btree ("org_id","week_start");--> statement-breakpoint
CREATE UNIQUE INDEX "work_sessions_person_date_idx" ON "work_sessions" USING btree ("person_id","work_date");--> statement-breakpoint
CREATE INDEX "work_sessions_org_date_idx" ON "work_sessions" USING btree ("org_id","work_date");--> statement-breakpoint
CREATE INDEX "projects_search_vector_idx" ON "projects" USING GIN ("search_vector");--> statement-breakpoint
CREATE INDEX "clients_search_vector_idx" ON "clients" USING GIN ("search_vector");--> statement-breakpoint
CREATE INDEX "people_search_vector_idx" ON "people" USING GIN ("search_vector");--> statement-breakpoint
CREATE INDEX "tasks_search_vector_idx" ON "tasks" USING GIN ("search_vector");--> statement-breakpoint
CREATE INDEX "imported_knowledge_search_vector_idx" ON "imported_knowledge" USING GIN ("search_vector");--> statement-breakpoint
CREATE TABLE "organization_ai_providers" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "org_id" uuid NOT NULL,
  "provider" text NOT NULL,
  "label" text NOT NULL,
  "credentials_encrypted" jsonb NOT NULL,
  "credential_mask" text NOT NULL,
  "provider_config" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "is_active" boolean DEFAULT true NOT NULL,
  "last_test_status" text,
  "last_test_message" text,
  "last_tested_at" timestamp with time zone,
  "created_by" uuid,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "organization_ai_providers_org_provider_label_unique" UNIQUE ("org_id","provider","label")
);--> statement-breakpoint
ALTER TABLE "organization_ai_providers" ADD CONSTRAINT "organization_ai_providers_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organization_ai_providers" ADD CONSTRAINT "organization_ai_providers_created_by_people_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."people"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "organization_ai_providers_org_idx" ON "organization_ai_providers" USING btree ("org_id");--> statement-breakpoint
CREATE INDEX "organization_ai_providers_org_active_idx" ON "organization_ai_providers" USING btree ("org_id","is_active");--> statement-breakpoint
CREATE TABLE "organization_ai_routing" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "org_id" uuid NOT NULL,
  "primary_provider_id" uuid NOT NULL,
  "primary_model" text NOT NULL,
  "fallbacks" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "enabled" boolean DEFAULT true NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "organization_ai_routing_org_unique" UNIQUE ("org_id")
);--> statement-breakpoint
ALTER TABLE "organization_ai_routing" ADD CONSTRAINT "organization_ai_routing_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organization_ai_routing" ADD CONSTRAINT "organization_ai_routing_primary_provider_fk" FOREIGN KEY ("primary_provider_id") REFERENCES "public"."organization_ai_providers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE TABLE "project_overviews" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "org_id" uuid NOT NULL REFERENCES "organizations"("id") ON DELETE cascade,
  "project_id" uuid NOT NULL REFERENCES "projects"("id") ON DELETE cascade,
  "content" text NOT NULL,
  "model" text,
  "prompt_version" text,
  "sources" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "project_overviews_org_project_idx" UNIQUE ("org_id","project_id")
);--> statement-breakpoint
CREATE INDEX "project_overviews_project_idx" ON "project_overviews" USING btree ("project_id");--> statement-breakpoint
CREATE TABLE "source_files" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "org_id" uuid NOT NULL REFERENCES "organizations"("id") ON DELETE cascade,
  "project_id" uuid NOT NULL REFERENCES "projects"("id") ON DELETE cascade,
  "source_type" text DEFAULT 'zip' NOT NULL,
  "path" text NOT NULL,
  "content_hash" text NOT NULL,
  "repository_id" text,
  "repository_owner" text,
  "repository_name" text,
  "branch" text,
  "blob_sha" text,
  "commit_sha" text,
  "status" text DEFAULT 'pending' NOT NULL,
  "last_processed_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "source_files_project_source_path_idx" UNIQUE ("org_id","project_id","source_type","path")
);--> statement-breakpoint
CREATE INDEX "source_files_project_idx" ON "source_files" USING btree ("project_id");--> statement-breakpoint
CREATE INDEX "source_files_project_status_idx" ON "source_files" USING btree ("project_id","status");--> statement-breakpoint
CREATE TABLE "imported_knowledge_sources" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "org_id" uuid NOT NULL REFERENCES "organizations"("id") ON DELETE cascade,
  "knowledge_id" uuid NOT NULL REFERENCES "imported_knowledge"("id") ON DELETE cascade,
  "source_file_id" uuid NOT NULL REFERENCES "source_files"("id") ON DELETE cascade,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "imported_knowledge_sources_unique_idx" UNIQUE ("knowledge_id","source_file_id")
);--> statement-breakpoint
CREATE INDEX "imported_knowledge_sources_source_idx" ON "imported_knowledge_sources" USING btree ("source_file_id");--> statement-breakpoint
CREATE INDEX "imported_knowledge_sources_org_idx" ON "imported_knowledge_sources" USING btree ("org_id");--> statement-breakpoint
CREATE TABLE "project_fact_sources" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "org_id" uuid NOT NULL REFERENCES "organizations"("id") ON DELETE cascade,
  "fact_id" uuid NOT NULL REFERENCES "project_facts"("id") ON DELETE cascade,
  "source_file_id" uuid NOT NULL REFERENCES "source_files"("id") ON DELETE cascade,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "project_fact_sources_unique_idx" UNIQUE ("fact_id","source_file_id")
);--> statement-breakpoint
CREATE INDEX "project_fact_sources_source_idx" ON "project_fact_sources" USING btree ("source_file_id");--> statement-breakpoint
CREATE INDEX "project_fact_sources_org_idx" ON "project_fact_sources" USING btree ("org_id");--> statement-breakpoint
CREATE TABLE "github_installations" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "org_id" uuid NOT NULL REFERENCES "organizations"("id") ON DELETE cascade,
  "installation_id" text NOT NULL,
  "account_login" text NOT NULL,
  "account_type" text,
  "account_id" text,
  "avatar_url" text,
  "status" text DEFAULT 'active' NOT NULL,
  "created_by" uuid REFERENCES "people"("id"),
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "github_installations_org_installation_idx" UNIQUE ("org_id","installation_id")
);--> statement-breakpoint
CREATE INDEX "github_installations_org_idx" ON "github_installations" USING btree ("org_id");--> statement-breakpoint
CREATE TABLE "github_sync_jobs" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "org_id" uuid NOT NULL REFERENCES "organizations"("id") ON DELETE cascade,
  "project_id" uuid NOT NULL REFERENCES "projects"("id") ON DELETE cascade,
  "installation_id" text NOT NULL,
  "repository_id" text NOT NULL,
  "repository_owner" text NOT NULL,
  "repository_name" text NOT NULL,
  "branch" text,
  "before_sha" text,
  "after_sha" text NOT NULL,
  "forced" boolean DEFAULT false NOT NULL,
  "status" text DEFAULT 'pending' NOT NULL,
  "attempts" integer DEFAULT 0 NOT NULL,
  "next_attempt_at" timestamp with time zone,
  "last_error" text,
  "claimed_at" timestamp with time zone,
  "claimed_worker" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE INDEX "github_sync_jobs_org_project_idx" ON "github_sync_jobs" USING btree ("org_id","project_id");--> statement-breakpoint
CREATE INDEX "github_sync_jobs_status_attempt_idx" ON "github_sync_jobs" USING btree ("status","next_attempt_at");--> statement-breakpoint
CREATE INDEX "github_sync_jobs_repo_idx" ON "github_sync_jobs" USING btree ("installation_id","repository_id");--> statement-breakpoint
CREATE TABLE "knowledge_proposals" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "org_id" uuid NOT NULL REFERENCES "organizations"("id") ON DELETE cascade,
  "project_id" uuid NOT NULL REFERENCES "projects"("id") ON DELETE cascade,
  "change_type" text NOT NULL,
  "kind" text NOT NULL,
  "target_fact_id" uuid,
  "target_knowledge_id" uuid,
  "proposed_fact_type" text,
  "proposed_fact" text,
  "proposed_topic" text,
  "proposed_content" text,
  "provenance" jsonb NOT NULL,
  "rationale" text,
  "confidence" integer DEFAULT 70 NOT NULL,
  "status" text DEFAULT 'pending' NOT NULL,
  "reviewed_by" uuid REFERENCES "people"("id"),
  "reviewed_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE INDEX "knowledge_proposals_project_status_idx" ON "knowledge_proposals" USING btree ("project_id","status");--> statement-breakpoint
CREATE INDEX "knowledge_proposals_org_idx" ON "knowledge_proposals" USING btree ("org_id");