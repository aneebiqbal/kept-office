CREATE TYPE "public"."import_file_type" AS ENUM('markdown', 'text', 'json', 'yaml', 'code', 'image', 'other');--> statement-breakpoint
CREATE TYPE "public"."import_status" AS ENUM('pending', 'processing', 'ready_for_review', 'approved', 'rejected', 'failed');--> statement-breakpoint
CREATE TABLE "imported_knowledge" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"import_id" uuid,
	"topic" text NOT NULL,
	"content" text NOT NULL,
	"source_file" text,
	"tags" jsonb DEFAULT '[]'::jsonb,
	"embedding" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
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
ALTER TABLE "imported_knowledge" ADD CONSTRAINT "imported_knowledge_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "imported_knowledge" ADD CONSTRAINT "imported_knowledge_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "imported_knowledge" ADD CONSTRAINT "imported_knowledge_import_id_project_imports_id_fk" FOREIGN KEY ("import_id") REFERENCES "public"."project_imports"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_imports" ADD CONSTRAINT "project_imports_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_imports" ADD CONSTRAINT "project_imports_client_id_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."clients"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_imports" ADD CONSTRAINT "project_imports_uploaded_by_people_id_fk" FOREIGN KEY ("uploaded_by") REFERENCES "public"."people"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_imports" ADD CONSTRAINT "project_imports_review_reviewed_by_people_id_fk" FOREIGN KEY ("review_reviewed_by") REFERENCES "public"."people"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_imports" ADD CONSTRAINT "project_imports_resulting_project_id_projects_id_fk" FOREIGN KEY ("resulting_project_id") REFERENCES "public"."projects"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "imported_knowledge_project_idx" ON "imported_knowledge" USING btree ("project_id");--> statement-breakpoint
CREATE INDEX "imported_knowledge_org_idx" ON "imported_knowledge" USING btree ("org_id");--> statement-breakpoint
CREATE INDEX "project_imports_org_status_idx" ON "project_imports" USING btree ("org_id","status");--> statement-breakpoint
CREATE INDEX "project_imports_client_idx" ON "project_imports" USING btree ("client_id");