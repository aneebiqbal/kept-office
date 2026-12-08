-- 0004: Task model redesign
-- responsibilities -> tasks, responsibility_state -> task_state, daily_checkpoints -> task_updates
-- New tables: weekly_plans, project_assignments, task_context_links
-- Philosophy change: imports create knowledge only, never work.

-- ===== Enums =====
ALTER TYPE "responsibility_type" RENAME TO "task_type"
--> statement-breakpoint
ALTER TYPE "responsibility_status" RENAME TO "task_status"
--> statement-breakpoint
ALTER TYPE "responsibility_priority" RENAME TO "task_priority"
--> statement-breakpoint
ALTER TYPE "checkpoint_choice" RENAME TO "update_choice"
--> statement-breakpoint
ALTER TYPE "task_status" ADD VALUE IF NOT EXISTS 'planned' BEFORE 'active'
--> statement-breakpoint
ALTER TYPE "task_status" ADD VALUE IF NOT EXISTS 'cancelled' AFTER 'completed'
--> statement-breakpoint
DO $$ BEGIN
  CREATE TYPE "task_source" AS ENUM ('manual', 'client_message', 'weekly_plan', 'ai_suggestion', 'import');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint
DO $$ BEGIN
  CREATE TYPE "weekly_plan_status" AS ENUM ('draft', 'published');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint
DO $$ BEGIN
  CREATE TYPE "project_assignment_role" AS ENUM ('owner', 'contributor');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint
DO $$ BEGIN
  CREATE TYPE "task_context_link_kind" AS ENUM ('knowledge', 'client_message', 'fact', 'url', 'pr');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint

-- ===== Table renames =====
ALTER TABLE "responsibilities" RENAME TO "tasks"
--> statement-breakpoint
ALTER TABLE "responsibility_state" RENAME TO "task_state"
--> statement-breakpoint
ALTER TABLE "daily_checkpoints" RENAME TO "task_updates"
--> statement-breakpoint

-- ===== tasks columns =====
ALTER TABLE "tasks" RENAME COLUMN "owner_id" TO "assigned_to"
--> statement-breakpoint
ALTER TABLE "tasks" RENAME COLUMN "description" TO "context"
--> statement-breakpoint
ALTER TABLE "tasks" RENAME COLUMN "requires_daily_checkpoint" TO "requires_daily_update"
--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "created_by" uuid REFERENCES "people"("id")
--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "source" "task_source" NOT NULL DEFAULT 'manual'
--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "planned_week" text
--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "start_date" text
--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "due_date" text
--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "checklist" jsonb DEFAULT '[]'::jsonb NOT NULL
--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "completed_at" timestamp with time zone
--> statement-breakpoint

-- ===== task_state columns =====
ALTER TABLE "task_state" RENAME COLUMN "responsibility_id" TO "task_id"
--> statement-breakpoint
ALTER TABLE "task_state" RENAME COLUMN "last_checkpoint_at" TO "last_update_at"
--> statement-breakpoint
ALTER TABLE "task_state" RENAME COLUMN "last_checkpoint_note" TO "last_update_note"
--> statement-breakpoint

-- ===== task_updates / blockers / commitments / activity_events columns =====
ALTER TABLE "task_updates" RENAME COLUMN "responsibility_id" TO "task_id"
--> statement-breakpoint
ALTER TABLE "blockers" RENAME COLUMN "responsibility_id" TO "task_id"
--> statement-breakpoint
ALTER TABLE "commitments" RENAME COLUMN "responsibility_id" TO "task_id"
--> statement-breakpoint
ALTER TABLE "activity_events" RENAME COLUMN "responsibility_id" TO "task_id"
--> statement-breakpoint
-- Org-level events (weekly plans, day close) have no project
ALTER TABLE "activity_events" ALTER COLUMN "project_id" DROP NOT NULL
--> statement-breakpoint

-- ===== Rebuild indexes with new names =====
DROP INDEX IF EXISTS "responsibilities_project_idx"
--> statement-breakpoint
DROP INDEX IF EXISTS "responsibilities_owner_idx"
--> statement-breakpoint
DROP INDEX IF EXISTS "responsibilities_org_idx"
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "tasks_project_idx" ON "tasks" ("project_id")
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "tasks_assignee_idx" ON "tasks" ("assigned_to")
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "tasks_org_idx" ON "tasks" ("org_id")
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "tasks_org_week_idx" ON "tasks" ("org_id", "planned_week")
--> statement-breakpoint
DROP INDEX IF EXISTS "responsibility_state_pk"
--> statement-breakpoint
DROP INDEX IF EXISTS "responsibility_state_org_status_idx"
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "task_state_pk" ON "task_state" ("task_id")
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "task_state_org_status_idx" ON "task_state" ("org_id", "status")
--> statement-breakpoint
DROP INDEX IF EXISTS "checkpoints_resp_date_idx"
--> statement-breakpoint
DROP INDEX IF EXISTS "checkpoints_person_date_idx"
--> statement-breakpoint
DROP INDEX IF EXISTS "checkpoints_org_date_idx"
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "task_updates_task_date_idx" ON "task_updates" ("task_id", "work_date")
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "task_updates_person_date_idx" ON "task_updates" ("person_id", "work_date")
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "task_updates_org_date_idx" ON "task_updates" ("org_id", "work_date")
--> statement-breakpoint
DROP INDEX IF EXISTS "blockers_resp_idx"
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "blockers_task_idx" ON "blockers" ("task_id")
--> statement-breakpoint
DROP INDEX IF EXISTS "activity_events_resp_time_idx"
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "activity_events_task_time_idx" ON "activity_events" ("task_id", "occurred_at")
--> statement-breakpoint

-- ===== Data migration =====
UPDATE "task_state" SET "status" = 'cancelled' WHERE "status" = 'paused'
--> statement-breakpoint
UPDATE "tasks" t SET "completed_at" = ts."updated_at"
FROM "task_state" ts
WHERE ts."task_id" = t."id" AND ts."status" = 'completed' AND t."completed_at" IS NULL
--> statement-breakpoint
-- Mark work that was auto-created by the old importer so admins can review/archive it.
UPDATE "tasks" t SET "source" = 'import'
WHERE EXISTS (
  SELECT 1 FROM "project_imports" pi
  WHERE pi."resulting_project_id" = t."project_id" AND pi."status" = 'approved'
)
AND t."created_at" <= (
  SELECT p."created_at" FROM "projects" p WHERE p."id" = t."project_id"
) + interval '10 minutes'
--> statement-breakpoint

-- ===== New tables =====
CREATE TABLE IF NOT EXISTS "weekly_plans" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "org_id" uuid NOT NULL REFERENCES "organizations"("id") ON DELETE CASCADE,
  "week_start" text NOT NULL,
  "status" "weekly_plan_status" DEFAULT 'draft' NOT NULL,
  "created_by" uuid NOT NULL REFERENCES "people"("id"),
  "published_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
)
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "weekly_plans_org_week_idx" ON "weekly_plans" ("org_id", "week_start")
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "project_assignments" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "org_id" uuid NOT NULL REFERENCES "organizations"("id") ON DELETE CASCADE,
  "project_id" uuid NOT NULL REFERENCES "projects"("id") ON DELETE CASCADE,
  "person_id" uuid NOT NULL REFERENCES "people"("id") ON DELETE CASCADE,
  "role" "project_assignment_role" DEFAULT 'contributor' NOT NULL,
  "assigned_by" uuid REFERENCES "people"("id"),
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
)
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "project_assignments_project_person_idx" ON "project_assignments" ("project_id", "person_id")
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "project_assignments_person_idx" ON "project_assignments" ("person_id")
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "project_assignments_org_idx" ON "project_assignments" ("org_id")
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "task_context_links" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "org_id" uuid NOT NULL REFERENCES "organizations"("id") ON DELETE CASCADE,
  "task_id" uuid NOT NULL REFERENCES "tasks"("id") ON DELETE CASCADE,
  "kind" "task_context_link_kind" NOT NULL,
  "target_id" uuid,
  "label" text NOT NULL,
  "url" text,
  "created_by" uuid REFERENCES "people"("id"),
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
)
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "task_context_links_task_idx" ON "task_context_links" ("task_id")
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "task_context_links_org_idx" ON "task_context_links" ("org_id")
--> statement-breakpoint

-- Backfill project assignments from existing primary owners
INSERT INTO "project_assignments" ("org_id", "project_id", "person_id", "role", "assigned_by")
SELECT p."org_id", p."id", p."primary_owner_id", 'owner', p."primary_owner_id"
FROM "projects" p
WHERE p."primary_owner_id" IS NOT NULL
ON CONFLICT ("project_id", "person_id") DO NOTHING
--> statement-breakpoint

-- ===== RLS: drop legacy-named policies on renamed tables, recreate with new names =====
DROP POLICY IF EXISTS "responsibilities_read" ON "tasks"
--> statement-breakpoint
DROP POLICY IF EXISTS "responsibilities_insert" ON "tasks"
--> statement-breakpoint
DROP POLICY IF EXISTS "responsibilities_update" ON "tasks"
--> statement-breakpoint
CREATE POLICY "tasks_read" ON "tasks" FOR SELECT USING (org_id = public.auth_get_current_org_id())
--> statement-breakpoint
CREATE POLICY "tasks_insert" ON "tasks" FOR INSERT WITH CHECK (org_id = public.auth_get_current_org_id())
--> statement-breakpoint
CREATE POLICY "tasks_update" ON "tasks" FOR UPDATE USING (org_id = public.auth_get_current_org_id())
--> statement-breakpoint
DROP POLICY IF EXISTS "responsibility_state_read" ON "task_state"
--> statement-breakpoint
DROP POLICY IF EXISTS "responsibility_state_insert" ON "task_state"
--> statement-breakpoint
DROP POLICY IF EXISTS "responsibility_state_update" ON "task_state"
--> statement-breakpoint
CREATE POLICY "task_state_read" ON "task_state" FOR SELECT USING (org_id = public.auth_get_current_org_id())
--> statement-breakpoint
CREATE POLICY "task_state_insert" ON "task_state" FOR INSERT WITH CHECK (org_id = public.auth_get_current_org_id())
--> statement-breakpoint
CREATE POLICY "task_state_update" ON "task_state" FOR UPDATE USING (org_id = public.auth_get_current_org_id())
--> statement-breakpoint
DROP POLICY IF EXISTS "daily_checkpoints_read" ON "task_updates"
--> statement-breakpoint
DROP POLICY IF EXISTS "daily_checkpoints_insert" ON "task_updates"
--> statement-breakpoint
CREATE POLICY "task_updates_read" ON "task_updates" FOR SELECT USING (org_id = public.auth_get_current_org_id())
--> statement-breakpoint
CREATE POLICY "task_updates_insert" ON "task_updates" FOR INSERT WITH CHECK (org_id = public.auth_get_current_org_id())
--> statement-breakpoint

-- RLS for new tables
ALTER TABLE "weekly_plans" ENABLE ROW LEVEL SECURITY
--> statement-breakpoint
ALTER TABLE "weekly_plans" FORCE ROW LEVEL SECURITY
--> statement-breakpoint
CREATE POLICY "weekly_plans_read" ON "weekly_plans" FOR SELECT USING (org_id = public.auth_get_current_org_id())
--> statement-breakpoint
CREATE POLICY "weekly_plans_insert" ON "weekly_plans" FOR INSERT WITH CHECK (org_id = public.auth_get_current_org_id())
--> statement-breakpoint
CREATE POLICY "weekly_plans_update" ON "weekly_plans" FOR UPDATE USING (org_id = public.auth_get_current_org_id())
--> statement-breakpoint
ALTER TABLE "project_assignments" ENABLE ROW LEVEL SECURITY
--> statement-breakpoint
ALTER TABLE "project_assignments" FORCE ROW LEVEL SECURITY
--> statement-breakpoint
CREATE POLICY "project_assignments_read" ON "project_assignments" FOR SELECT USING (org_id = public.auth_get_current_org_id())
--> statement-breakpoint
CREATE POLICY "project_assignments_insert" ON "project_assignments" FOR INSERT WITH CHECK (org_id = public.auth_get_current_org_id())
--> statement-breakpoint
CREATE POLICY "project_assignments_update" ON "project_assignments" FOR UPDATE USING (org_id = public.auth_get_current_org_id())
--> statement-breakpoint
CREATE POLICY "project_assignments_delete" ON "project_assignments" FOR DELETE USING (org_id = public.auth_get_current_org_id())
--> statement-breakpoint
ALTER TABLE "task_context_links" ENABLE ROW LEVEL SECURITY
--> statement-breakpoint
ALTER TABLE "task_context_links" FORCE ROW LEVEL SECURITY
--> statement-breakpoint
CREATE POLICY "task_context_links_read" ON "task_context_links" FOR SELECT USING (org_id = public.auth_get_current_org_id())
--> statement-breakpoint
CREATE POLICY "task_context_links_insert" ON "task_context_links" FOR INSERT WITH CHECK (org_id = public.auth_get_current_org_id())
--> statement-breakpoint
CREATE POLICY "task_context_links_delete" ON "task_context_links" FOR DELETE USING (org_id = public.auth_get_current_org_id())
--> statement-breakpoint

-- Grants for the app role
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "weekly_plans" TO kept_app
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "project_assignments" TO kept_app
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "task_context_links" TO kept_app
