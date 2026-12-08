-- Execution OS: Row Level Security Policies
-- Run this AFTER the Drizzle migrations

-- Enable + force RLS on all tenant tables
ALTER TABLE organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE people ENABLE ROW LEVEL SECURITY;
ALTER TABLE clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE project_facts ENABLE ROW LEVEL SECURITY;
ALTER TABLE project_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE task_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE task_updates ENABLE ROW LEVEL SECURITY;
ALTER TABLE task_context_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE weekly_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE blockers ENABLE ROW LEVEL SECURITY;
ALTER TABLE commitments ENABLE ROW LEVEL SECURITY;
ALTER TABLE client_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE reply_drafts ENABLE ROW LEVEL SECURITY;
ALTER TABLE activity_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE external_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE project_imports ENABLE ROW LEVEL SECURITY;
ALTER TABLE imported_knowledge ENABLE ROW LEVEL SECURITY;

ALTER TABLE organizations FORCE ROW LEVEL SECURITY;
ALTER TABLE people FORCE ROW LEVEL SECURITY;
ALTER TABLE clients FORCE ROW LEVEL SECURITY;
ALTER TABLE projects FORCE ROW LEVEL SECURITY;
ALTER TABLE project_facts FORCE ROW LEVEL SECURITY;
ALTER TABLE project_assignments FORCE ROW LEVEL SECURITY;
ALTER TABLE tasks FORCE ROW LEVEL SECURITY;
ALTER TABLE task_state FORCE ROW LEVEL SECURITY;
ALTER TABLE task_updates FORCE ROW LEVEL SECURITY;
ALTER TABLE task_context_links FORCE ROW LEVEL SECURITY;
ALTER TABLE weekly_plans FORCE ROW LEVEL SECURITY;
ALTER TABLE blockers FORCE ROW LEVEL SECURITY;
ALTER TABLE commitments FORCE ROW LEVEL SECURITY;
ALTER TABLE client_messages FORCE ROW LEVEL SECURITY;
ALTER TABLE reply_drafts FORCE ROW LEVEL SECURITY;
ALTER TABLE activity_events FORCE ROW LEVEL SECURITY;
ALTER TABLE external_events FORCE ROW LEVEL SECURITY;
ALTER TABLE ai_runs FORCE ROW LEVEL SECURITY;
ALTER TABLE project_imports FORCE ROW LEVEL SECURITY;
ALTER TABLE imported_knowledge FORCE ROW LEVEL SECURITY;

-- New tables (teams, team_members, organization_invites, notifications, work_sessions, qa_tasks, project_integrations)
ALTER TABLE teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE teams FORCE ROW LEVEL SECURITY;
ALTER TABLE team_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE team_members FORCE ROW LEVEL SECURITY;
ALTER TABLE organization_invites ENABLE ROW LEVEL SECURITY;
ALTER TABLE organization_invites FORCE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications FORCE ROW LEVEL SECURITY;
ALTER TABLE work_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE work_sessions FORCE ROW LEVEL SECURITY;
ALTER TABLE qa_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE qa_tasks FORCE ROW LEVEL SECURITY;
ALTER TABLE qa_task_attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE qa_task_attachments FORCE ROW LEVEL SECURITY;
ALTER TABLE project_integrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE project_integrations FORCE ROW LEVEL SECURITY;

-- AI provider configuration
ALTER TABLE organization_ai_providers ENABLE ROW LEVEL SECURITY;
ALTER TABLE organization_ai_providers FORCE ROW LEVEL SECURITY;
ALTER TABLE organization_ai_routing ENABLE ROW LEVEL SECURITY;
ALTER TABLE organization_ai_routing FORCE ROW LEVEL SECURITY;

-- Create helper function to get the current org_id from the transaction-local setting
-- The app sets this via set_config('app.current_org_id', org_id, true) before each mutation
CREATE OR REPLACE FUNCTION public.auth_get_current_org_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT nullif(current_setting('app.current_org_id', true), '')::uuid;
$$;

REVOKE EXECUTE ON FUNCTION public.auth_get_current_org_id() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.auth_get_current_org_id() TO authenticated;
GRANT EXECUTE ON FUNCTION public.auth_get_current_org_id() TO kept_app;

-- Organizations
CREATE POLICY organizations_read ON organizations
  FOR SELECT USING (id = public.auth_get_current_org_id());

-- People
CREATE POLICY people_read ON people
  FOR SELECT USING (org_id = public.auth_get_current_org_id());
CREATE POLICY people_insert ON people
  FOR INSERT WITH CHECK (org_id = public.auth_get_current_org_id());
CREATE POLICY people_update ON people
  FOR UPDATE USING (org_id = public.auth_get_current_org_id());

-- Clients
CREATE POLICY clients_read ON clients
  FOR SELECT USING (org_id = public.auth_get_current_org_id());
CREATE POLICY clients_insert ON clients
  FOR INSERT WITH CHECK (org_id = public.auth_get_current_org_id());
CREATE POLICY clients_update ON clients
  FOR UPDATE USING (org_id = public.auth_get_current_org_id());

-- Projects
CREATE POLICY projects_read ON projects
  FOR SELECT USING (org_id = public.auth_get_current_org_id());
CREATE POLICY projects_insert ON projects
  FOR INSERT WITH CHECK (org_id = public.auth_get_current_org_id());
CREATE POLICY projects_update ON projects
  FOR UPDATE USING (org_id = public.auth_get_current_org_id());

-- Project Facts
CREATE POLICY project_facts_read ON project_facts
  FOR SELECT USING (org_id = public.auth_get_current_org_id());
CREATE POLICY project_facts_insert ON project_facts
  FOR INSERT WITH CHECK (org_id = public.auth_get_current_org_id());

-- Project Assignments (project ownership: owner + contributors)
CREATE POLICY project_assignments_read ON project_assignments
  FOR SELECT USING (org_id = public.auth_get_current_org_id());
CREATE POLICY project_assignments_insert ON project_assignments
  FOR INSERT WITH CHECK (org_id = public.auth_get_current_org_id());
CREATE POLICY project_assignments_update ON project_assignments
  FOR UPDATE USING (org_id = public.auth_get_current_org_id());
CREATE POLICY project_assignments_delete ON project_assignments
  FOR DELETE USING (org_id = public.auth_get_current_org_id());

-- Tasks
CREATE POLICY tasks_read ON tasks
  FOR SELECT USING (org_id = public.auth_get_current_org_id());
CREATE POLICY tasks_insert ON tasks
  FOR INSERT WITH CHECK (org_id = public.auth_get_current_org_id());
CREATE POLICY tasks_update ON tasks
  FOR UPDATE USING (org_id = public.auth_get_current_org_id());

-- Task State
CREATE POLICY task_state_read ON task_state
  FOR SELECT USING (org_id = public.auth_get_current_org_id());
CREATE POLICY task_state_insert ON task_state
  FOR INSERT WITH CHECK (org_id = public.auth_get_current_org_id());
CREATE POLICY task_state_update ON task_state
  FOR UPDATE USING (org_id = public.auth_get_current_org_id());

-- Task Updates (daily status per task)
CREATE POLICY task_updates_read ON task_updates
  FOR SELECT USING (org_id = public.auth_get_current_org_id());
CREATE POLICY task_updates_insert ON task_updates
  FOR INSERT WITH CHECK (org_id = public.auth_get_current_org_id());

-- Task Context Links
CREATE POLICY task_context_links_read ON task_context_links
  FOR SELECT USING (org_id = public.auth_get_current_org_id());
CREATE POLICY task_context_links_insert ON task_context_links
  FOR INSERT WITH CHECK (org_id = public.auth_get_current_org_id());
CREATE POLICY task_context_links_delete ON task_context_links
  FOR DELETE USING (org_id = public.auth_get_current_org_id());

-- Task Attachments
CREATE POLICY task_attachments_read ON task_attachments
  FOR SELECT USING (org_id = public.auth_get_current_org_id());
CREATE POLICY task_attachments_insert ON task_attachments
  FOR INSERT WITH CHECK (org_id = public.auth_get_current_org_id());
CREATE POLICY task_attachments_update ON task_attachments
  FOR UPDATE USING (org_id = public.auth_get_current_org_id());
CREATE POLICY task_attachments_delete ON task_attachments
  FOR DELETE USING (org_id = public.auth_get_current_org_id());

-- Weekly Plans
CREATE POLICY weekly_plans_read ON weekly_plans
  FOR SELECT USING (org_id = public.auth_get_current_org_id());
CREATE POLICY weekly_plans_insert ON weekly_plans
  FOR INSERT WITH CHECK (org_id = public.auth_get_current_org_id());
CREATE POLICY weekly_plans_update ON weekly_plans
  FOR UPDATE USING (org_id = public.auth_get_current_org_id());

-- Blockers
CREATE POLICY blockers_read ON blockers
  FOR SELECT USING (org_id = public.auth_get_current_org_id());
CREATE POLICY blockers_insert ON blockers
  FOR INSERT WITH CHECK (org_id = public.auth_get_current_org_id());
CREATE POLICY blockers_update ON blockers
  FOR UPDATE USING (org_id = public.auth_get_current_org_id());

-- Commitments
CREATE POLICY commitments_read ON commitments
  FOR SELECT USING (org_id = public.auth_get_current_org_id());
CREATE POLICY commitments_insert ON commitments
  FOR INSERT WITH CHECK (org_id = public.auth_get_current_org_id());
CREATE POLICY commitments_update ON commitments
  FOR UPDATE USING (org_id = public.auth_get_current_org_id());

-- Client Messages
CREATE POLICY client_messages_read ON client_messages
  FOR SELECT USING (org_id = public.auth_get_current_org_id());
CREATE POLICY client_messages_insert ON client_messages
  FOR INSERT WITH CHECK (org_id = public.auth_get_current_org_id());

-- Reply Drafts
CREATE POLICY reply_drafts_read ON reply_drafts
  FOR SELECT USING (org_id = public.auth_get_current_org_id());
CREATE POLICY reply_drafts_insert ON reply_drafts
  FOR INSERT WITH CHECK (org_id = public.auth_get_current_org_id());
CREATE POLICY reply_drafts_update ON reply_drafts
  FOR UPDATE USING (org_id = public.auth_get_current_org_id());

-- Activity Events
CREATE POLICY activity_events_read ON activity_events
  FOR SELECT USING (org_id = public.auth_get_current_org_id());
CREATE POLICY activity_events_insert ON activity_events
  FOR INSERT WITH CHECK (org_id = public.auth_get_current_org_id());

-- External Events
CREATE POLICY external_events_read ON external_events
  FOR SELECT USING (org_id = public.auth_get_current_org_id());
CREATE POLICY external_events_insert ON external_events
  FOR INSERT WITH CHECK (org_id = public.auth_get_current_org_id());
CREATE POLICY external_events_update ON external_events
  FOR UPDATE USING (org_id = public.auth_get_current_org_id());

-- AI Runs
CREATE POLICY ai_runs_read ON ai_runs
  FOR SELECT USING (org_id = public.auth_get_current_org_id());
CREATE POLICY ai_runs_insert ON ai_runs
  FOR INSERT WITH CHECK (org_id = public.auth_get_current_org_id());

-- Project Imports
CREATE POLICY project_imports_read ON project_imports
  FOR SELECT USING (org_id = public.auth_get_current_org_id());
CREATE POLICY project_imports_insert ON project_imports
  FOR INSERT WITH CHECK (org_id = public.auth_get_current_org_id());
CREATE POLICY project_imports_update ON project_imports
  FOR UPDATE USING (org_id = public.auth_get_current_org_id());

-- Imported Knowledge
CREATE POLICY imported_knowledge_read ON imported_knowledge
  FOR SELECT USING (org_id = public.auth_get_current_org_id());
CREATE POLICY imported_knowledge_insert ON imported_knowledge
  FOR INSERT WITH CHECK (org_id = public.auth_get_current_org_id());

-- Teams
CREATE POLICY teams_read ON teams
  FOR SELECT USING (org_id = public.auth_get_current_org_id());
CREATE POLICY teams_insert ON teams
  FOR INSERT WITH CHECK (org_id = public.auth_get_current_org_id());
CREATE POLICY teams_update ON teams
  FOR UPDATE USING (org_id = public.auth_get_current_org_id());
CREATE POLICY teams_delete ON teams
  FOR DELETE USING (org_id = public.auth_get_current_org_id());

-- Team Members
CREATE POLICY team_members_read ON team_members
  FOR SELECT USING (team_id IN (SELECT id FROM teams WHERE org_id = public.auth_get_current_org_id()));
CREATE POLICY team_members_insert ON team_members
  FOR INSERT WITH CHECK (team_id IN (SELECT id FROM teams WHERE org_id = public.auth_get_current_org_id()));
CREATE POLICY team_members_delete ON team_members
  FOR DELETE USING (team_id IN (SELECT id FROM teams WHERE org_id = public.auth_get_current_org_id()));

-- Organization Invites
CREATE POLICY org_invites_read ON organization_invites
  FOR SELECT USING (org_id = public.auth_get_current_org_id());
CREATE POLICY org_invites_insert ON organization_invites
  FOR INSERT WITH CHECK (org_id = public.auth_get_current_org_id());
CREATE POLICY org_invites_update ON organization_invites
  FOR UPDATE USING (org_id = public.auth_get_current_org_id());

-- Notifications
CREATE POLICY notifications_read ON notifications
  FOR SELECT USING (org_id = public.auth_get_current_org_id());
CREATE POLICY notifications_insert ON notifications
  FOR INSERT WITH CHECK (org_id = public.auth_get_current_org_id());
CREATE POLICY notifications_update ON notifications
  FOR UPDATE USING (org_id = public.auth_get_current_org_id());

-- Work Sessions
CREATE POLICY work_sessions_read ON work_sessions
  FOR SELECT USING (org_id = public.auth_get_current_org_id());
CREATE POLICY work_sessions_insert ON work_sessions
  FOR INSERT WITH CHECK (org_id = public.auth_get_current_org_id());
CREATE POLICY work_sessions_update ON work_sessions
  FOR UPDATE USING (org_id = public.auth_get_current_org_id());

-- QA Task Attachments
CREATE POLICY qa_task_attachments_read ON qa_task_attachments
  FOR SELECT USING (org_id = public.auth_get_current_org_id());
CREATE POLICY qa_task_attachments_insert ON qa_task_attachments
  FOR INSERT WITH CHECK (org_id = public.auth_get_current_org_id());
CREATE POLICY qa_task_attachments_delete ON qa_task_attachments
  FOR DELETE USING (org_id = public.auth_get_current_org_id());

-- QA Tasks
CREATE POLICY qa_tasks_read ON qa_tasks
  FOR SELECT USING (org_id = public.auth_get_current_org_id());
CREATE POLICY qa_tasks_insert ON qa_tasks
  FOR INSERT WITH CHECK (org_id = public.auth_get_current_org_id());
CREATE POLICY qa_tasks_update ON qa_tasks
  FOR UPDATE USING (org_id = public.auth_get_current_org_id());

-- Project Integrations
CREATE POLICY project_integrations_read ON project_integrations
  FOR SELECT USING (org_id = public.auth_get_current_org_id());
CREATE POLICY project_integrations_insert ON project_integrations
  FOR INSERT WITH CHECK (org_id = public.auth_get_current_org_id());
CREATE POLICY project_integrations_update ON project_integrations
  FOR UPDATE USING (org_id = public.auth_get_current_org_id());

-- AI provider configuration
CREATE POLICY organization_ai_providers_read ON organization_ai_providers
  FOR SELECT USING (org_id = public.auth_get_current_org_id());
CREATE POLICY organization_ai_providers_insert ON organization_ai_providers
  FOR INSERT WITH CHECK (org_id = public.auth_get_current_org_id());
CREATE POLICY organization_ai_providers_update ON organization_ai_providers
  FOR UPDATE USING (org_id = public.auth_get_current_org_id());
CREATE POLICY organization_ai_providers_delete ON organization_ai_providers
  FOR DELETE USING (org_id = public.auth_get_current_org_id());

CREATE POLICY organization_ai_routing_read ON organization_ai_routing
  FOR SELECT USING (org_id = public.auth_get_current_org_id());
CREATE POLICY organization_ai_routing_insert ON organization_ai_routing
  FOR INSERT WITH CHECK (org_id = public.auth_get_current_org_id());
CREATE POLICY organization_ai_routing_update ON organization_ai_routing
  FOR UPDATE USING (org_id = public.auth_get_current_org_id());
CREATE POLICY organization_ai_routing_delete ON organization_ai_routing
  FOR DELETE USING (org_id = public.auth_get_current_org_id());

-- ---------------------------------------------------------------------------
-- GitHub integration + project knowledge tables
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'project_overviews','source_files','imported_knowledge_sources',
    'project_fact_sources','github_installations','github_sync_jobs',
    'knowledge_proposals'
  ]
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON %I', t || '_read', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON %I', t || '_insert', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON %I', t || '_update', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON %I', t || '_delete', t);
    EXECUTE format('CREATE POLICY %I ON %I FOR SELECT USING (org_id = public.auth_get_current_org_id())', t || '_read', t);
    EXECUTE format('CREATE POLICY %I ON %I FOR INSERT WITH CHECK (org_id = public.auth_get_current_org_id())', t || '_insert', t);
    EXECUTE format('CREATE POLICY %I ON %I FOR UPDATE USING (org_id = public.auth_get_current_org_id())', t || '_update', t);
    EXECUTE format('CREATE POLICY %I ON %I FOR DELETE USING (org_id = public.auth_get_current_org_id())', t || '_delete', t);
  END LOOP;
END
$$;
