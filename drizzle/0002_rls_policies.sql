-- Execution OS: Row Level Security Policies
-- Run this AFTER the Drizzle migration (0000_*.sql) and seed

-- Enable RLS on all tenant tables
ALTER TABLE organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE people ENABLE ROW LEVEL SECURITY;
ALTER TABLE clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE project_facts ENABLE ROW LEVEL SECURITY;
ALTER TABLE responsibilities ENABLE ROW LEVEL SECURITY;
ALTER TABLE responsibility_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE daily_checkpoints ENABLE ROW LEVEL SECURITY;
ALTER TABLE blockers ENABLE ROW LEVEL SECURITY;
ALTER TABLE commitments ENABLE ROW LEVEL SECURITY;
ALTER TABLE client_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE reply_drafts ENABLE ROW LEVEL SECURITY;
ALTER TABLE activity_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE external_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE project_integrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE project_imports ENABLE ROW LEVEL SECURITY;
ALTER TABLE imported_knowledge ENABLE ROW LEVEL SECURITY;

-- Force RLS for table owners too
ALTER TABLE organizations FORCE ROW LEVEL SECURITY;
ALTER TABLE people FORCE ROW LEVEL SECURITY;
ALTER TABLE clients FORCE ROW LEVEL SECURITY;
ALTER TABLE projects FORCE ROW LEVEL SECURITY;
ALTER TABLE project_facts FORCE ROW LEVEL SECURITY;
ALTER TABLE responsibilities FORCE ROW LEVEL SECURITY;
ALTER TABLE responsibility_state FORCE ROW LEVEL SECURITY;
ALTER TABLE daily_checkpoints FORCE ROW LEVEL SECURITY;
ALTER TABLE blockers FORCE ROW LEVEL SECURITY;
ALTER TABLE commitments FORCE ROW LEVEL SECURITY;
ALTER TABLE client_messages FORCE ROW LEVEL SECURITY;
ALTER TABLE reply_drafts FORCE ROW LEVEL SECURITY;
ALTER TABLE activity_events FORCE ROW LEVEL SECURITY;
ALTER TABLE external_events FORCE ROW LEVEL SECURITY;
ALTER TABLE ai_runs FORCE ROW LEVEL SECURITY;
ALTER TABLE project_integrations FORCE ROW LEVEL SECURITY;
ALTER TABLE project_imports FORCE ROW LEVEL SECURITY;
ALTER TABLE imported_knowledge FORCE ROW LEVEL SECURITY;

-- Helper function to get the current org_id from the session
-- The application sets this via set_config('app.current_org_id', org_id) before queries
-- Drop old function if exists
DROP FUNCTION IF EXISTS public.current_org_id();

-- Create a simpler function
CREATE FUNCTION public.current_org_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT NULLIF(current_setting('app.current_org_id', true), '')::uuid;
$$;

-- Grant execute to all roles that need it
GRANT EXECUTE ON FUNCTION public.current_org_id() TO PUBLIC;

-- Organizations
CREATE POLICY organizations_read ON organizations
  FOR SELECT USING (id = public.current_org_id());
CREATE POLICY organizations_insert ON organizations
  FOR INSERT WITH CHECK (id = public.current_org_id());
CREATE POLICY organizations_update ON organizations
  FOR UPDATE USING (id = public.current_org_id());

-- People
CREATE POLICY people_read ON people
  FOR SELECT USING (org_id = public.current_org_id());
CREATE POLICY people_insert ON people
  FOR INSERT WITH CHECK (org_id = public.current_org_id());
CREATE POLICY people_update ON people
  FOR UPDATE USING (org_id = public.current_org_id());

-- Clients
CREATE POLICY clients_read ON clients
  FOR SELECT USING (org_id = public.current_org_id());
CREATE POLICY clients_insert ON clients
  FOR INSERT WITH CHECK (org_id = public.current_org_id());
CREATE POLICY clients_update ON clients
  FOR UPDATE USING (org_id = public.current_org_id());

-- Projects
CREATE POLICY projects_read ON projects
  FOR SELECT USING (org_id = public.current_org_id());
CREATE POLICY projects_insert ON projects
  FOR INSERT WITH CHECK (org_id = public.current_org_id());
CREATE POLICY projects_update ON projects
  FOR UPDATE USING (org_id = public.current_org_id());

-- Project Facts
CREATE POLICY project_facts_read ON project_facts
  FOR SELECT USING (org_id = public.current_org_id());
CREATE POLICY project_facts_insert ON project_facts
  FOR INSERT WITH CHECK (org_id = public.current_org_id());

-- Responsibilities
CREATE POLICY responsibilities_read ON responsibilities
  FOR SELECT USING (org_id = public.current_org_id());
CREATE POLICY responsibilities_insert ON responsibilities
  FOR INSERT WITH CHECK (org_id = public.current_org_id());
CREATE POLICY responsibilities_update ON responsibilities
  FOR UPDATE USING (org_id = public.current_org_id());

-- Responsibility State
CREATE POLICY responsibility_state_read ON responsibility_state
  FOR SELECT USING (org_id = public.current_org_id());
CREATE POLICY responsibility_state_insert ON responsibility_state
  FOR INSERT WITH CHECK (org_id = public.current_org_id());
CREATE POLICY responsibility_state_update ON responsibility_state
  FOR UPDATE USING (org_id = public.current_org_id());

-- Daily Checkpoints
CREATE POLICY daily_checkpoints_read ON daily_checkpoints
  FOR SELECT USING (org_id = public.current_org_id());
CREATE POLICY daily_checkpoints_insert ON daily_checkpoints
  FOR INSERT WITH CHECK (org_id = public.current_org_id());

-- Blockers
CREATE POLICY blockers_read ON blockers
  FOR SELECT USING (org_id = public.current_org_id());
CREATE POLICY blockers_insert ON blockers
  FOR INSERT WITH CHECK (org_id = public.current_org_id());
CREATE POLICY blockers_update ON blockers
  FOR UPDATE USING (org_id = public.current_org_id());

-- Commitments
CREATE POLICY commitments_read ON commitments
  FOR SELECT USING (org_id = public.current_org_id());
CREATE POLICY commitments_insert ON commitments
  FOR INSERT WITH CHECK (org_id = public.current_org_id());
CREATE POLICY commitments_update ON commitments
  FOR UPDATE USING (org_id = public.current_org_id());

-- Client Messages
CREATE POLICY client_messages_read ON client_messages
  FOR SELECT USING (org_id = public.current_org_id());
CREATE POLICY client_messages_insert ON client_messages
  FOR INSERT WITH CHECK (org_id = public.current_org_id());

-- Reply Drafts
CREATE POLICY reply_drafts_read ON reply_drafts
  FOR SELECT USING (org_id = public.current_org_id());
CREATE POLICY reply_drafts_insert ON reply_drafts
  FOR INSERT WITH CHECK (org_id = public.current_org_id());
CREATE POLICY reply_drafts_update ON reply_drafts
  FOR UPDATE USING (org_id = public.current_org_id());

-- Activity Events
CREATE POLICY activity_events_read ON activity_events
  FOR SELECT USING (org_id = public.current_org_id());
CREATE POLICY activity_events_insert ON activity_events
  FOR INSERT WITH CHECK (org_id = public.current_org_id());

-- External Events
CREATE POLICY external_events_read ON external_events
  FOR SELECT USING (org_id = public.current_org_id());
CREATE POLICY external_events_insert ON external_events
  FOR INSERT WITH CHECK (org_id = public.current_org_id());
CREATE POLICY external_events_update ON external_events
  FOR UPDATE USING (org_id = public.current_org_id());

-- AI Runs
CREATE POLICY ai_runs_read ON ai_runs
  FOR SELECT USING (org_id = public.current_org_id());
CREATE POLICY ai_runs_insert ON ai_runs
  FOR INSERT WITH CHECK (org_id = public.current_org_id());

-- Project Integrations
CREATE POLICY project_integrations_read ON project_integrations
  FOR SELECT USING (org_id = public.current_org_id());
CREATE POLICY project_integrations_insert ON project_integrations
  FOR INSERT WITH CHECK (org_id = public.current_org_id());
CREATE POLICY project_integrations_update ON project_integrations
  FOR UPDATE USING (org_id = public.current_org_id());

-- Project Imports
CREATE POLICY project_imports_read ON project_imports
  FOR SELECT USING (org_id = public.current_org_id());
CREATE POLICY project_imports_insert ON project_imports
  FOR INSERT WITH CHECK (org_id = public.current_org_id());
CREATE POLICY project_imports_update ON project_imports
  FOR UPDATE USING (org_id = public.current_org_id());

-- Imported Knowledge
CREATE POLICY imported_knowledge_read ON imported_knowledge
  FOR SELECT USING (org_id = public.current_org_id());
CREATE POLICY imported_knowledge_insert ON imported_knowledge
  FOR INSERT WITH CHECK (org_id = public.current_org_id());
CREATE POLICY imported_knowledge_update ON imported_knowledge
  FOR UPDATE USING (org_id = public.current_org_id());
