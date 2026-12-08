-- Local/dev + production security baseline generated for a fresh database.
-- Covers: app roles, get_auth_user() security-definer function, RLS on all tenant tables.
-- Targets: PostgreSQL 15+ (Neon). Idempotent where practical.

-- ---------------------------------------------------------------------------
-- Roles
-- ---------------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'kept_app') THEN
    CREATE ROLE kept_app NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    CREATE ROLE authenticated NOLOGIN;
  END IF;
END
$$;

GRANT USAGE ON SCHEMA public TO kept_app;
GRANT USAGE ON SCHEMA public TO authenticated;

-- ---------------------------------------------------------------------------
-- helper: current org id from transaction-local setting
-- ---------------------------------------------------------------------------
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

-- ---------------------------------------------------------------------------
-- helper: resolve the signed-in user by auth user id (bypasses RLS)
-- Returns the columns consumed by src/lib/auth/session.ts and neon-auth.ts.
-- Matches on people.auth_user_id only. Mock sign-in resolves its signed
-- persona cookie through application code, never through this function.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_auth_user(p_auth_user_id text)
RETURNS TABLE (
  person_id uuid,
  org_id uuid,
  person_name text,
  person_email text,
  person_role text,
  person_active boolean,
  org_name text,
  org_timezone text,
  trial_started_at timestamptz,
  trial_ends_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    p.id,
    p.org_id,
    p.name,
    p.email,
    p.role::text,
    p.active,
    o.name,
    o.timezone,
    o.trial_started_at,
    o.trial_ends_at
  FROM people p
  JOIN organizations o ON o.id = p.org_id
  WHERE p.auth_user_id = p_auth_user_id
  LIMIT 1;
$$;

REVOKE EXECUTE ON FUNCTION public.get_auth_user(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_auth_user(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_auth_user(text) TO kept_app;

-- ---------------------------------------------------------------------------
-- Enable + force RLS on every tenant table
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'organizations','people','clients','projects','project_facts',
    'project_assignments','tasks','task_state','task_updates',
    'task_context_links','task_attachments','weekly_plans','blockers',
    'commitments','client_messages','reply_drafts','activity_events',
    'external_events','ai_runs','project_imports','imported_knowledge',
    'teams','team_members','organization_invites','notifications',
    'work_sessions','break_sessions','qa_tasks','qa_task_attachments',
    'project_integrations','organization_ai_providers','organization_ai_routing',
    'project_overviews','source_files','imported_knowledge_sources',
    'project_fact_sources','github_installations','github_sync_jobs',
    'knowledge_proposals'
  ]
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
  END LOOP;
END
$$;

-- ---------------------------------------------------------------------------
-- Policies: single org_id scoping for most tables, plus team_members special case
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  t text;
  org_tables text[] := ARRAY[
    'people','clients','projects','project_facts','project_assignments',
    'tasks','task_state','task_updates','task_context_links','task_attachments',
    'weekly_plans','blockers','commitments','client_messages','reply_drafts',
    'activity_events','external_events','ai_runs','project_imports',
    'imported_knowledge','teams','organization_invites','notifications',
    'work_sessions','break_sessions','qa_tasks','qa_task_attachments',
    'project_integrations','organization_ai_providers','organization_ai_routing',
    'project_overviews','source_files','imported_knowledge_sources',
    'project_fact_sources','github_installations','github_sync_jobs',
    'knowledge_proposals'
  ];
BEGIN
  -- organizations: id doubles as the org id
  EXECUTE 'DROP POLICY IF EXISTS organizations_read ON organizations';
  EXECUTE 'CREATE POLICY organizations_read ON organizations FOR SELECT USING (id = public.auth_get_current_org_id())';

  FOREACH t IN ARRAY org_tables
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON %I', t || '_read', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON %I', t || '_insert', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON %I', t || '_update', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON %I', t || '_delete', t);

    EXECUTE format(
      'CREATE POLICY %I ON %I FOR SELECT USING (org_id = public.auth_get_current_org_id())',
      t || '_read', t);
    EXECUTE format(
      'CREATE POLICY %I ON %I FOR INSERT WITH CHECK (org_id = public.auth_get_current_org_id())',
      t || '_insert', t);
    EXECUTE format(
      'CREATE POLICY %I ON %I FOR UPDATE USING (org_id = public.auth_get_current_org_id())',
      t || '_update', t);
    EXECUTE format(
      'CREATE POLICY %I ON %I FOR DELETE USING (org_id = public.auth_get_current_org_id())',
      t || '_delete', t);
  END LOOP;

  -- team_members scopes through its parent team
  EXECUTE 'DROP POLICY IF EXISTS team_members_read ON team_members';
  EXECUTE 'DROP POLICY IF EXISTS team_members_insert ON team_members';
  EXECUTE 'DROP POLICY IF EXISTS team_members_delete ON team_members';
  EXECUTE 'CREATE POLICY team_members_read ON team_members FOR SELECT USING (team_id IN (SELECT id FROM teams WHERE org_id = public.auth_get_current_org_id()))';
  EXECUTE 'CREATE POLICY team_members_insert ON team_members FOR INSERT WITH CHECK (team_id IN (SELECT id FROM teams WHERE org_id = public.auth_get_current_org_id()))';
  EXECUTE 'CREATE POLICY team_members_delete ON team_members FOR DELETE USING (team_id IN (SELECT id FROM teams WHERE org_id = public.auth_get_current_org_id()))';
END
$$;

-- ---------------------------------------------------------------------------
-- Grants for the app role (RLS still applies; FORCE keeps owner honest too)
-- ---------------------------------------------------------------------------
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO kept_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO kept_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated;
