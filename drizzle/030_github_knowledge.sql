-- GitHub project integration + project knowledge system.
-- Idempotent: fresh databases already have these objects from db/dev/0000 and
-- db/dev/0001; existing databases add them here.

-- ---------------------------------------------------------------------------
-- project_integrations: add GitHub sync state and tighten the unique keys.
-- ---------------------------------------------------------------------------
ALTER TABLE "project_integrations" ADD COLUMN IF NOT EXISTS "default_branch" text;--> statement-breakpoint
ALTER TABLE "project_integrations" ADD COLUMN IF NOT EXISTS "detection_enabled" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "project_integrations" ADD COLUMN IF NOT EXISTS "event_types" jsonb DEFAULT '["push","pull_request"]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "project_integrations" ADD COLUMN IF NOT EXISTS "last_detected_sha" text;--> statement-breakpoint
ALTER TABLE "project_integrations" ADD COLUMN IF NOT EXISTS "last_synced_sha" text;--> statement-breakpoint
ALTER TABLE "project_integrations" ADD COLUMN IF NOT EXISTS "last_detected_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "project_integrations" ADD COLUMN IF NOT EXISTS "last_synced_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "project_integrations" ADD COLUMN IF NOT EXISTS "last_sync_status" text;--> statement-breakpoint
ALTER TABLE "project_integrations" ADD COLUMN IF NOT EXISTS "last_sync_error" text;--> statement-breakpoint
DROP INDEX IF EXISTS "project_integrations_unique_repo_idx";--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "project_integrations_installation_repo_idx" ON "project_integrations" USING btree ("org_id","installation_id","external_repo_id");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "project_integrations_project_unique_idx" ON "project_integrations" USING btree ("project_id");

-- ---------------------------------------------------------------------------
-- Knowledge source typing + update timestamps.
-- ---------------------------------------------------------------------------
ALTER TABLE "project_facts" ADD COLUMN IF NOT EXISTS "source_type" text DEFAULT 'manual' NOT NULL;--> statement-breakpoint
ALTER TABLE "project_facts" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "imported_knowledge" ADD COLUMN IF NOT EXISTS "source_type" text DEFAULT 'import' NOT NULL;--> statement-breakpoint
ALTER TABLE "imported_knowledge" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;

-- ---------------------------------------------------------------------------
-- project_overviews
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS "project_overviews" (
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
CREATE INDEX IF NOT EXISTS "project_overviews_project_idx" ON "project_overviews" USING btree ("project_id");

-- ---------------------------------------------------------------------------
-- source_files
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS "source_files" (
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
CREATE INDEX IF NOT EXISTS "source_files_project_idx" ON "source_files" USING btree ("project_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "source_files_project_status_idx" ON "source_files" USING btree ("project_id","status");

-- ---------------------------------------------------------------------------
-- imported_knowledge_sources
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS "imported_knowledge_sources" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "org_id" uuid NOT NULL REFERENCES "organizations"("id") ON DELETE cascade,
  "knowledge_id" uuid NOT NULL REFERENCES "imported_knowledge"("id") ON DELETE cascade,
  "source_file_id" uuid NOT NULL REFERENCES "source_files"("id") ON DELETE cascade,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "imported_knowledge_sources_unique_idx" UNIQUE ("knowledge_id","source_file_id")
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "imported_knowledge_sources_source_idx" ON "imported_knowledge_sources" USING btree ("source_file_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "imported_knowledge_sources_org_idx" ON "imported_knowledge_sources" USING btree ("org_id");

-- ---------------------------------------------------------------------------
-- project_fact_sources
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS "project_fact_sources" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "org_id" uuid NOT NULL REFERENCES "organizations"("id") ON DELETE cascade,
  "fact_id" uuid NOT NULL REFERENCES "project_facts"("id") ON DELETE cascade,
  "source_file_id" uuid NOT NULL REFERENCES "source_files"("id") ON DELETE cascade,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "project_fact_sources_unique_idx" UNIQUE ("fact_id","source_file_id")
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "project_fact_sources_source_idx" ON "project_fact_sources" USING btree ("source_file_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "project_fact_sources_org_idx" ON "project_fact_sources" USING btree ("org_id");

-- ---------------------------------------------------------------------------
-- github_installations
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS "github_installations" (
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
CREATE INDEX IF NOT EXISTS "github_installations_org_idx" ON "github_installations" USING btree ("org_id");

-- ---------------------------------------------------------------------------
-- github_sync_jobs
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS "github_sync_jobs" (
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
CREATE INDEX IF NOT EXISTS "github_sync_jobs_org_project_idx" ON "github_sync_jobs" USING btree ("org_id","project_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "github_sync_jobs_status_attempt_idx" ON "github_sync_jobs" USING btree ("status","next_attempt_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "github_sync_jobs_repo_idx" ON "github_sync_jobs" USING btree ("installation_id","repository_id");

-- ---------------------------------------------------------------------------
-- RLS: enable + force on every new table.
-- ---------------------------------------------------------------------------
ALTER TABLE "project_overviews" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "project_overviews" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "source_files" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "source_files" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "imported_knowledge_sources" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "imported_knowledge_sources" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "project_fact_sources" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "project_fact_sources" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "github_installations" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "github_installations" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "github_sync_jobs" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "github_sync_jobs" FORCE ROW LEVEL SECURITY;

-- ---------------------------------------------------------------------------
-- RLS policies (org_id scoping).
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "project_overviews_read" ON "project_overviews";--> statement-breakpoint
DROP POLICY IF EXISTS "project_overviews_insert" ON "project_overviews";--> statement-breakpoint
DROP POLICY IF EXISTS "project_overviews_update" ON "project_overviews";--> statement-breakpoint
DROP POLICY IF EXISTS "project_overviews_delete" ON "project_overviews";--> statement-breakpoint
CREATE POLICY "project_overviews_read" ON "project_overviews" FOR SELECT USING (org_id = public.auth_get_current_org_id());--> statement-breakpoint
CREATE POLICY "project_overviews_insert" ON "project_overviews" FOR INSERT WITH CHECK (org_id = public.auth_get_current_org_id());--> statement-breakpoint
CREATE POLICY "project_overviews_update" ON "project_overviews" FOR UPDATE USING (org_id = public.auth_get_current_org_id());--> statement-breakpoint
CREATE POLICY "project_overviews_delete" ON "project_overviews" FOR DELETE USING (org_id = public.auth_get_current_org_id());--> statement-breakpoint
DROP POLICY IF EXISTS "source_files_read" ON "source_files";--> statement-breakpoint
DROP POLICY IF EXISTS "source_files_insert" ON "source_files";--> statement-breakpoint
DROP POLICY IF EXISTS "source_files_update" ON "source_files";--> statement-breakpoint
DROP POLICY IF EXISTS "source_files_delete" ON "source_files";--> statement-breakpoint
CREATE POLICY "source_files_read" ON "source_files" FOR SELECT USING (org_id = public.auth_get_current_org_id());--> statement-breakpoint
CREATE POLICY "source_files_insert" ON "source_files" FOR INSERT WITH CHECK (org_id = public.auth_get_current_org_id());--> statement-breakpoint
CREATE POLICY "source_files_update" ON "source_files" FOR UPDATE USING (org_id = public.auth_get_current_org_id());--> statement-breakpoint
CREATE POLICY "source_files_delete" ON "source_files" FOR DELETE USING (org_id = public.auth_get_current_org_id());--> statement-breakpoint
DROP POLICY IF EXISTS "imported_knowledge_sources_read" ON "imported_knowledge_sources";--> statement-breakpoint
DROP POLICY IF EXISTS "imported_knowledge_sources_insert" ON "imported_knowledge_sources";--> statement-breakpoint
DROP POLICY IF EXISTS "imported_knowledge_sources_delete" ON "imported_knowledge_sources";--> statement-breakpoint
CREATE POLICY "imported_knowledge_sources_read" ON "imported_knowledge_sources" FOR SELECT USING (org_id = public.auth_get_current_org_id());--> statement-breakpoint
CREATE POLICY "imported_knowledge_sources_insert" ON "imported_knowledge_sources" FOR INSERT WITH CHECK (org_id = public.auth_get_current_org_id());--> statement-breakpoint
CREATE POLICY "imported_knowledge_sources_delete" ON "imported_knowledge_sources" FOR DELETE USING (org_id = public.auth_get_current_org_id());--> statement-breakpoint
DROP POLICY IF EXISTS "project_fact_sources_read" ON "project_fact_sources";--> statement-breakpoint
DROP POLICY IF EXISTS "project_fact_sources_insert" ON "project_fact_sources";--> statement-breakpoint
DROP POLICY IF EXISTS "project_fact_sources_delete" ON "project_fact_sources";--> statement-breakpoint
CREATE POLICY "project_fact_sources_read" ON "project_fact_sources" FOR SELECT USING (org_id = public.auth_get_current_org_id());--> statement-breakpoint
CREATE POLICY "project_fact_sources_insert" ON "project_fact_sources" FOR INSERT WITH CHECK (org_id = public.auth_get_current_org_id());--> statement-breakpoint
CREATE POLICY "project_fact_sources_delete" ON "project_fact_sources" FOR DELETE USING (org_id = public.auth_get_current_org_id());--> statement-breakpoint
DROP POLICY IF EXISTS "github_installations_read" ON "github_installations";--> statement-breakpoint
DROP POLICY IF EXISTS "github_installations_insert" ON "github_installations";--> statement-breakpoint
DROP POLICY IF EXISTS "github_installations_update" ON "github_installations";--> statement-breakpoint
DROP POLICY IF EXISTS "github_installations_delete" ON "github_installations";--> statement-breakpoint
CREATE POLICY "github_installations_read" ON "github_installations" FOR SELECT USING (org_id = public.auth_get_current_org_id());--> statement-breakpoint
CREATE POLICY "github_installations_insert" ON "github_installations" FOR INSERT WITH CHECK (org_id = public.auth_get_current_org_id());--> statement-breakpoint
CREATE POLICY "github_installations_update" ON "github_installations" FOR UPDATE USING (org_id = public.auth_get_current_org_id());--> statement-breakpoint
CREATE POLICY "github_installations_delete" ON "github_installations" FOR DELETE USING (org_id = public.auth_get_current_org_id());--> statement-breakpoint
DROP POLICY IF EXISTS "github_sync_jobs_read" ON "github_sync_jobs";--> statement-breakpoint
DROP POLICY IF EXISTS "github_sync_jobs_insert" ON "github_sync_jobs";--> statement-breakpoint
DROP POLICY IF EXISTS "github_sync_jobs_update" ON "github_sync_jobs";--> statement-breakpoint
DROP POLICY IF EXISTS "github_sync_jobs_delete" ON "github_sync_jobs";--> statement-breakpoint
CREATE POLICY "github_sync_jobs_read" ON "github_sync_jobs" FOR SELECT USING (org_id = public.auth_get_current_org_id());--> statement-breakpoint
CREATE POLICY "github_sync_jobs_insert" ON "github_sync_jobs" FOR INSERT WITH CHECK (org_id = public.auth_get_current_org_id());--> statement-breakpoint
CREATE POLICY "github_sync_jobs_update" ON "github_sync_jobs" FOR UPDATE USING (org_id = public.auth_get_current_org_id());--> statement-breakpoint
CREATE POLICY "github_sync_jobs_delete" ON "github_sync_jobs" FOR DELETE USING (org_id = public.auth_get_current_org_id());--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "project_overviews", "source_files", "imported_knowledge_sources", "project_fact_sources", "github_installations", "github_sync_jobs" TO kept_app;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "project_overviews", "source_files", "imported_knowledge_sources", "project_fact_sources", "github_installations", "github_sync_jobs" TO authenticated;

-- ---------------------------------------------------------------------------
-- knowledge_proposals
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS "knowledge_proposals" (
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
CREATE INDEX IF NOT EXISTS "knowledge_proposals_project_status_idx" ON "knowledge_proposals" USING btree ("project_id","status");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "knowledge_proposals_org_idx" ON "knowledge_proposals" USING btree ("org_id");--> statement-breakpoint
ALTER TABLE "knowledge_proposals" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "knowledge_proposals" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
DROP POLICY IF EXISTS "knowledge_proposals_read" ON "knowledge_proposals";--> statement-breakpoint
DROP POLICY IF EXISTS "knowledge_proposals_insert" ON "knowledge_proposals";--> statement-breakpoint
DROP POLICY IF EXISTS "knowledge_proposals_update" ON "knowledge_proposals";--> statement-breakpoint
DROP POLICY IF EXISTS "knowledge_proposals_delete" ON "knowledge_proposals";--> statement-breakpoint
CREATE POLICY "knowledge_proposals_read" ON "knowledge_proposals" FOR SELECT USING (org_id = public.auth_get_current_org_id());--> statement-breakpoint
CREATE POLICY "knowledge_proposals_insert" ON "knowledge_proposals" FOR INSERT WITH CHECK (org_id = public.auth_get_current_org_id());--> statement-breakpoint
CREATE POLICY "knowledge_proposals_update" ON "knowledge_proposals" FOR UPDATE USING (org_id = public.auth_get_current_org_id());--> statement-breakpoint
CREATE POLICY "knowledge_proposals_delete" ON "knowledge_proposals" FOR DELETE USING (org_id = public.auth_get_current_org_id());--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "knowledge_proposals" TO kept_app;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "knowledge_proposals" TO authenticated;
