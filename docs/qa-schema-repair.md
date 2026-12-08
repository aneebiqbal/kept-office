# QA dashboard schema compatibility

React error 441 hides a server-rendering failure in production. On the inspected production database, the QA repository SELECT failed with PostgreSQL 42703 because `qa_tasks.reason_not_started` was absent. The other dashboard repository SELECTs succeeded. This column already exists in the checked-in development baseline and Drizzle schema, but older production installations may lack its incremental migration.

`drizzle/021_qa_reason_not_started.sql` adds the nullable text column with `IF NOT EXISTS`. Existing QA assignments, statuses, policies, and grants are preserved. There is no row backfill or default. Apply it only to an explicitly approved database, in a transaction with `lock_timeout='3s'` and `statement_timeout='30s'`; abort and retry at a quieter time if the lock cannot be acquired. It requires a brief table lock. No deployment is required when the running app already expects the column.

Before and after applying, compare QA row counts and all existing-column fingerprints, plus RLS flags, policies, and grants. Verify the actual QA SELECT through the restricted application connection using the authenticated organization scope. Do not export task messages or bypass authentication in the live UI. The embedded regression tests reproduce the repository failure on the old schema, apply the migration, check preservation and repeat safety, and exercise reason updates without connecting to any remote database.

The separately approved billing migrations 019 and 020 do not reference or alter `qa_tasks`. Do not run the historical full migration runner to repair this single column.
