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
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "project_integrations" ADD CONSTRAINT "project_integrations_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_integrations" ADD CONSTRAINT "project_integrations_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "project_integrations_org_idx" ON "project_integrations" USING btree ("org_id");--> statement-breakpoint
CREATE INDEX "project_integrations_project_idx" ON "project_integrations" USING btree ("project_id");--> statement-breakpoint
CREATE INDEX "project_integrations_provider_repo_idx" ON "project_integrations" USING btree ("provider","repository_owner","repository_name");--> statement-breakpoint
CREATE UNIQUE INDEX "project_integrations_unique_repo_idx" ON "project_integrations" USING btree ("org_id","provider","repository_owner","repository_name");