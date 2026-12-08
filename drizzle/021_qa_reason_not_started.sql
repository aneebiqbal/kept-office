-- Older installations may lack this nullable column already present in the dev baseline.
-- No backfill; existing QA assignments and their statuses remain unchanged.
ALTER TABLE public.qa_tasks ADD COLUMN IF NOT EXISTS reason_not_started text;
