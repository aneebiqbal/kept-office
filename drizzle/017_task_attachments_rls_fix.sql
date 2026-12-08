-- Fix: Add RLS policies for task_attachments table
-- The table had FORCE RLS enabled but no policies, making it inaccessible.

CREATE POLICY task_attachments_read ON task_attachments
  FOR SELECT USING (org_id = public.auth_get_current_org_id());
CREATE POLICY task_attachments_insert ON task_attachments
  FOR INSERT WITH CHECK (org_id = public.auth_get_current_org_id());
CREATE POLICY task_attachments_update ON task_attachments
  FOR UPDATE USING (org_id = public.auth_get_current_org_id());
CREATE POLICY task_attachments_delete ON task_attachments
  FOR DELETE USING (org_id = public.auth_get_current_org_id());

-- Grant kept_app access (was missing from setup)
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE task_attachments TO kept_app;
