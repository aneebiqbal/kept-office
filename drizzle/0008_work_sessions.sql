-- Work sessions for daily check-in / check-out tracking

CREATE TABLE IF NOT EXISTS work_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  person_id UUID NOT NULL REFERENCES people(id) ON DELETE CASCADE,
  work_date TEXT NOT NULL,
  checked_in_at TIMESTAMPTZ NOT NULL,
  day_closed_at TIMESTAMPTZ,
  checked_out_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_work_sessions_person_date ON work_sessions (person_id, work_date);
CREATE INDEX IF NOT EXISTS idx_work_sessions_org_date ON work_sessions (org_id, work_date);

-- RLS policies for work_sessions
ALTER TABLE work_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE work_sessions FORCE ROW LEVEL SECURITY;

CREATE POLICY work_sessions_select ON work_sessions
  FOR SELECT USING (org_id::text = current_setting('app.current_org_id', true));

CREATE POLICY work_sessions_insert ON work_sessions
  FOR INSERT WITH CHECK (org_id::text = current_setting('app.current_org_id', true));

CREATE POLICY work_sessions_update ON work_sessions
  FOR UPDATE USING (org_id::text = current_setting('app.current_org_id', true));
