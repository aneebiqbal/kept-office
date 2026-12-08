-- An import that targets an existing project must not silently become a
-- new-project import when the target project is deleted. Restrict the delete
-- instead of nulling the reference.
ALTER TABLE "project_imports" DROP CONSTRAINT "project_imports_target_project_id_projects_id_fk";--> statement-breakpoint
ALTER TABLE "project_imports" ADD CONSTRAINT "project_imports_target_project_id_projects_id_fk" FOREIGN KEY ("target_project_id") REFERENCES "public"."projects"("id") ON DELETE no action ON UPDATE no action;
