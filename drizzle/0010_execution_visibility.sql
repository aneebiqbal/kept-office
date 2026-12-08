-- Execution Visibility Command Center
-- Adds execution tracking columns to tasks table and supporting indexes

ALTER TABLE tasks
  ADD COLUMN IF NOT EXISTS seen_at timestamptz,
  ADD COLUMN IF NOT EXISTS acknowledged_at timestamptz,
  ADD COLUMN IF NOT EXISTS started_at timestamptz,
  ADD COLUMN IF NOT EXISTS submitted_at timestamptz,
  ADD COLUMN IF NOT EXISTS acknowledgement_required boolean NOT NULL DEFAULT false;

-- Indexes for execution state derivation
CREATE INDEX IF NOT EXISTS tasks_assignee_seen_idx ON tasks (assigned_to, seen_at);
CREATE INDEX IF NOT EXISTS tasks_assignee_started_idx ON tasks (assigned_to, started_at);
CREATE INDEX IF NOT EXISTS tasks_org_execution_idx ON tasks (org_id, assigned_to) WHERE assigned_to IS NOT NULL;

-- Activity events already has task_time_idx on (task_id, occurred_at)
-- Add index for event type + time for timeline queries
CREATE INDEX IF NOT EXISTS events_task_type_time_idx ON activity_events (task_id, event_type, occurred_at);

-- Blocker index for open blockers by task
CREATE INDEX IF NOT EXISTS blockers_task_status_idx ON blockers (task_id, status) WHERE status = 'active';
