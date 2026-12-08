# Kept Operational Runbook

## Login Failure

**Symptom:** Users cannot sign in.

**Diagnosis:**

1. Check `AUTH_PROVIDER` env var matches intended mode (mock/neon)
2. For Neon Auth: verify `NEON_AUTH_BASE_URL` and `NEON_AUTH_JWKS_URL` are reachable
3. Check browser console for CORS errors on auth requests
4. Verify `kept_session` cookie is being set (Application > Cookies)

**Resolution:**

- Mock mode: ensure `kept_dev_user` localStorage key is set on client
- Neon mode: verify JWKS endpoint is accessible from server
- Check Neon Auth project configuration allows the redirect URI

## Database Outage

**Symptom:** API returns 500 errors, pages fail to load.

**Diagnosis:**

1. Check Neon console for connection limits and paused status
2. Run `SELECT 1` via `psql $DATABASE_URL` to verify connectivity
3. Check `DATABASE_URL_APP` and `DATABASE_URL_OWNER` are both set

**Resolution:**

- If compute is suspended: resume via Neon console
- If connection pool exhausted: reduce `max` in connection config or scale up
- If branch is in read-only: check for active migrations or PITR locks

## AI Outage

**Symptom:** AI reply generation fails or returns errors.

**Diagnosis:**

1. Open Settings → AI providers and confirm the organisation has a connected primary provider and routing enabled
2. Use **Test** on each connection to confirm the credential and model work
3. Check the `ai_runs` table for provider, model and error type
4. Confirm the provider account has quota and the model name is correct

**Resolution:**

- AI failures never block core functionality; users can continue manually
- Reconnect or rotate the affected provider credential in Settings → AI providers
- Check the provider dashboard for quota/billing issues
- For local development only, set `AI_MOCK_MODE=true` to bypass organisation AI configuration

## GitHub Outage

**Symptom:** GitHub webhook events not appearing in activity.

**Diagnosis:**

1. Check `GITHUB_WEBHOOK_SECRET` matches GitHub config
2. Verify webhook URL is reachable from GitHub
3. Check `external_events` table for raw events
4. Look for signature verification failures in logs

**Resolution:**

- Webhooks are idempotent; re-delivery will retry
- If secret mismatch, update both GitHub and env var
- Unknown repos are silently ignored by design

## Import Stuck

**Symptom:** Import status stays "processing" indefinitely.

**Diagnosis:**

1. Check worker logs for errors
2. Verify `NEON_STORAGE_URL` is accessible
3. Check ZIP file size and validity
4. Look for AI extraction timeouts

**Resolution:**

- Failed imports show status "failed" with error message
- Retry by re-uploading the ZIP
- For large ZIPs, ensure timeout is sufficient (30s max)

## RLS Denial

**Symptom:** Queries return empty results unexpectedly.

**Diagnosis:**

1. Verify `setOrgContext(orgId)` was called before queries
2. Check `app.current_org_id` session variable in Postgres
3. Verify user's `orgId` matches the project's `orgId`
4. Check that RLS policies exist: `\dt+` in psql

**Resolution:**

- RLS denials return empty results (safe default)
- Ensure middleware correctly resolves auth user
- Check that `people.auth_user_id` is linked correctly

## Migration Failure

**Symptom:** `pnpm db:migrate` fails or schema is inconsistent.

**Diagnosis:**

1. Check the ledger: `SELECT * FROM kept_schema_migrations ORDER BY applied_at`
2. Check whether the database is empty. `pnpm db:migrate` only initialises an **empty**
   database; it refuses non-empty databases.
3. For an existing database, apply the missing forward migration directly:
   `pnpm exec tsx scripts/apply-migration.ts drizzle/<file>.sql`
4. Verify the forward migration file exists in `drizzle/` and is recorded in the ledger.

**Resolution:**

- Never edit or re-run migrations that are already recorded
- For failed migration: fix forward with a new reviewed migration
- For schema drift: update `src/infrastructure/db/schema/index.ts`, regenerate the
  Drizzle baseline snapshot (`pnpm db:generate`), and add a reviewed forward migration
