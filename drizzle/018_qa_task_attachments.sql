-- QA Task Attachments: evidence files for QA results

CREATE TABLE qa_task_attachments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  qa_task_id uuid NOT NULL REFERENCES qa_tasks(id) ON DELETE CASCADE,
  uploaded_by uuid NOT NULL REFERENCES people(id),
  file_name text NOT NULL,
  file_size integer NOT NULL,
  file_type text NOT NULL,
  storage_key text NOT NULL,
  description text,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

CREATE INDEX qa_task_attachments_qa_task_idx ON qa_task_attachments(qa_task_id);
CREATE INDEX qa_task_attachments_org_idx ON qa_task_attachments(org_id);

ALTER TABLE qa_task_attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE qa_task_attachments FORCE ROW LEVEL SECURITY;

CREATE POLICY qa_task_attachments_read ON qa_task_attachments
  FOR SELECT USING (org_id = public.auth_get_current_org_id());
CREATE POLICY qa_task_attachments_insert ON qa_task_attachments
  FOR INSERT WITH CHECK (org_id = public.auth_get_current_org_id());
CREATE POLICY qa_task_attachments_delete ON qa_task_attachments
  FOR DELETE USING (org_id = public.auth_get_current_org_id());

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE qa_task_attachments TO kept_app;
