-- Full-text search: stored generated tsvector columns + GIN indexes.
-- The columns are maintained by PostgreSQL, so existing and future rows are
-- searchable without application changes. Applied to existing databases with
-- a reviewed migration; fresh databases get the same objects from the baseline.
ALTER TABLE projects ADD COLUMN IF NOT EXISTS search_vector tsvector
  GENERATED ALWAYS AS (
    to_tsvector('english', coalesce(name, '') || ' ' || coalesce(description, ''))
  ) STORED;--> statement-breakpoint
ALTER TABLE clients ADD COLUMN IF NOT EXISTS search_vector tsvector
  GENERATED ALWAYS AS (
    to_tsvector('english', coalesce(name, '') || ' ' || coalesce(contact_name, '') || ' ' || coalesce(email, '') || ' ' || coalesce(notes, ''))
  ) STORED;--> statement-breakpoint
ALTER TABLE people ADD COLUMN IF NOT EXISTS search_vector tsvector
  GENERATED ALWAYS AS (
    to_tsvector('english', coalesce(name, '') || ' ' || coalesce(email, ''))
  ) STORED;--> statement-breakpoint
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS search_vector tsvector
  GENERATED ALWAYS AS (
    to_tsvector('english', coalesce(title, '') || ' ' || coalesce(context, ''))
  ) STORED;--> statement-breakpoint
ALTER TABLE imported_knowledge ADD COLUMN IF NOT EXISTS search_vector tsvector
  GENERATED ALWAYS AS (
    to_tsvector('english', coalesce(topic, '') || ' ' || coalesce(content, ''))
  ) STORED;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS projects_search_vector_idx ON projects USING GIN (search_vector);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS clients_search_vector_idx ON clients USING GIN (search_vector);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS people_search_vector_idx ON people USING GIN (search_vector);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS tasks_search_vector_idx ON tasks USING GIN (search_vector);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS imported_knowledge_search_vector_idx ON imported_knowledge USING GIN (search_vector);
