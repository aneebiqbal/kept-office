-- Import into an existing project: persist the target project on the import
-- record so the review/approval lifecycle knows where approved knowledge goes.
ALTER TABLE "project_imports" ADD COLUMN IF NOT EXISTS "target_project_id" uuid;--> statement-breakpoint
ALTER TABLE "project_imports" ADD CONSTRAINT "project_imports_target_project_id_projects_id_fk" FOREIGN KEY ("target_project_id") REFERENCES "public"."projects"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "project_imports_target_project_idx" ON "project_imports" USING btree ("target_project_id");
