-- Organisation-level AI provider credentials and routing.
-- Idempotent: fresh databases already have these tables from db/dev/0000 and
-- db/dev/0001; existing databases add them here.
CREATE TABLE IF NOT EXISTS "organization_ai_providers" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "org_id" uuid NOT NULL REFERENCES "organizations"("id") ON DELETE cascade,
  "provider" text NOT NULL,
  "label" text NOT NULL,
  "credentials_encrypted" jsonb NOT NULL,
  "credential_mask" text NOT NULL,
  "provider_config" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "is_active" boolean DEFAULT true NOT NULL,
  "last_test_status" text,
  "last_test_message" text,
  "last_tested_at" timestamp with time zone,
  "created_by" uuid REFERENCES "people"("id"),
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "organization_ai_providers_org_provider_label_unique" UNIQUE ("org_id","provider","label")
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "organization_ai_providers_org_idx" ON "organization_ai_providers" USING btree ("org_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "organization_ai_providers_org_active_idx" ON "organization_ai_providers" USING btree ("org_id","is_active");--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "organization_ai_routing" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "org_id" uuid NOT NULL REFERENCES "organizations"("id") ON DELETE cascade,
  "primary_provider_id" uuid NOT NULL REFERENCES "organization_ai_providers"("id") ON DELETE cascade,
  "primary_model" text NOT NULL,
  "fallbacks" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "enabled" boolean DEFAULT true NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "organization_ai_routing_org_unique" UNIQUE ("org_id")
);--> statement-breakpoint
ALTER TABLE "organization_ai_providers" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "organization_ai_providers" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "organization_ai_routing" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "organization_ai_routing" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
DROP POLICY IF EXISTS "organization_ai_providers_read" ON "organization_ai_providers";--> statement-breakpoint
DROP POLICY IF EXISTS "organization_ai_providers_insert" ON "organization_ai_providers";--> statement-breakpoint
DROP POLICY IF EXISTS "organization_ai_providers_update" ON "organization_ai_providers";--> statement-breakpoint
DROP POLICY IF EXISTS "organization_ai_providers_delete" ON "organization_ai_providers";--> statement-breakpoint
CREATE POLICY "organization_ai_providers_read" ON "organization_ai_providers" FOR SELECT USING (org_id = public.auth_get_current_org_id());--> statement-breakpoint
CREATE POLICY "organization_ai_providers_insert" ON "organization_ai_providers" FOR INSERT WITH CHECK (org_id = public.auth_get_current_org_id());--> statement-breakpoint
CREATE POLICY "organization_ai_providers_update" ON "organization_ai_providers" FOR UPDATE USING (org_id = public.auth_get_current_org_id());--> statement-breakpoint
CREATE POLICY "organization_ai_providers_delete" ON "organization_ai_providers" FOR DELETE USING (org_id = public.auth_get_current_org_id());--> statement-breakpoint
DROP POLICY IF EXISTS "organization_ai_routing_read" ON "organization_ai_routing";--> statement-breakpoint
DROP POLICY IF EXISTS "organization_ai_routing_insert" ON "organization_ai_routing";--> statement-breakpoint
DROP POLICY IF EXISTS "organization_ai_routing_update" ON "organization_ai_routing";--> statement-breakpoint
DROP POLICY IF EXISTS "organization_ai_routing_delete" ON "organization_ai_routing";--> statement-breakpoint
CREATE POLICY "organization_ai_routing_read" ON "organization_ai_routing" FOR SELECT USING (org_id = public.auth_get_current_org_id());--> statement-breakpoint
CREATE POLICY "organization_ai_routing_insert" ON "organization_ai_routing" FOR INSERT WITH CHECK (org_id = public.auth_get_current_org_id());--> statement-breakpoint
CREATE POLICY "organization_ai_routing_update" ON "organization_ai_routing" FOR UPDATE USING (org_id = public.auth_get_current_org_id());--> statement-breakpoint
CREATE POLICY "organization_ai_routing_delete" ON "organization_ai_routing" FOR DELETE USING (org_id = public.auth_get_current_org_id());--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "organization_ai_providers", "organization_ai_routing" TO kept_app;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "organization_ai_providers", "organization_ai_routing" TO authenticated;
