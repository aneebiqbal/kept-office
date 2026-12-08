-- AI provider runtime telemetry: which provider/model actually served a call,
-- whether it was a fallback, and the classified outcome.
ALTER TABLE "ai_runs" ADD COLUMN IF NOT EXISTS "provider" text;--> statement-breakpoint
ALTER TABLE "ai_runs" ADD COLUMN IF NOT EXISTS "fallback_from" text;--> statement-breakpoint
ALTER TABLE "ai_runs" ADD COLUMN IF NOT EXISTS "status" text;--> statement-breakpoint
ALTER TABLE "ai_runs" ADD COLUMN IF NOT EXISTS "error_type" text;
