# Kept — QA Checklist & Test Runbook

Reusable process for running Kept E2E QA against the isolated Neon QA database.
Never run this against production. Credentials live only in the git-ignored
`.env.e2e.local`.

## 1. Environment

| Item | Value |
|---|---|
| Env file | `.env.e2e.local` (git-ignored, matched by `.env*`) |
| Data mode | `APP_DATA_MODE=postgres` |
| Auth | `AUTH_PROVIDER=mock`, `NEXT_PUBLIC_AUTH_PROVIDER=mock` |
| AI / Billing | `AI_MOCK_MODE=true`, `BILLING_PROVIDER=mock` |
| QA port | `E2E_PORT=3100` |
| Isolated build dir | `E2E_DIST_DIR=.next-e2e` (avoids the Next 16 single dev-server lock) |
| Agent nudge | `E2E_DISABLE_AGENT_NUDGE=1` (stops `next dev` exiting under an agent) |
| DB roles | `DATABASE_URL`/`_UNPOOLED`/`_OWNER` = Neon owner; `DATABASE_URL_APP` = restricted `kept_e2e_app` |
| Guard | `ALLOW_DEV_DB=1`, `DEV_DB_HOST` = host of `DATABASE_URL` |

`.env.local` and production are never modified.

## 2. One-time database setup

```powershell
# from the repo root; .env.e2e.local is loaded automatically by the scripts.
# Fresh-database initialisation only: baseline + security + forward migrations
# 019-027, recorded in kept_schema_migrations. Refuses a non-empty database.
KEPT_DB_ENV=e2e pnpm db:setup:dev
KEPT_DB_ENV=e2e pnpm db:seed:demo
```

To apply a single forward migration to an existing database instead:

```powershell
KEPT_DB_ENV=e2e pnpm exec tsx scripts/apply-migration.ts drizzle/<file>.sql
```

`KEPT_DB_ENV` (or `--env=`) is explicit: `local` (the default) loads
`.env.local` only, while `e2e` also loads `.env.e2e.local` and targets the QA
database. The dev-database guard still has to pass (`ALLOW_DEV_DB=1` and a
matching `DEV_DB_HOST`).

`kept_e2e_app` is created once (member of `kept_app`, `NOBYPASSRLS`). Verify:
`select rolcanlogin, rolbypassrls from pg_roles where rolname='kept_e2e_app';`

## 3. Running tests

```powershell
# let Playwright start the QA server (port 3100)
pnpm test:e2e                                       # all main specs
pnpm exec playwright test src/tests/e2e/landing.spec.ts
pnpm exec playwright test src/tests/e2e/full-flow.spec.ts
pnpm exec playwright test src/tests/e2e/execution-visibility.spec.ts

# shell/navigation suite (production build on 3457)
pnpm build
pnpm test:e2e:shell

# debugging / reporting
pnpm exec playwright test --headed --slow-mo=1000
pnpm exec playwright test --debug
pnpm exec playwright test --trace on
pnpm exec playwright test --reporter=html
pnpm exec playwright show-report
```

`production-smoke.spec.ts` stays skipped unless `RUN_INTEGRATION_TESTS=true`
and a real deployed instance is available. Do not enable it for local QA.

## 4. QA checklist

- [ ] Auth: login, signup, logout, forgot/reset password, session persistence, invalid credentials, unauthenticated access
- [ ] Invitations: send, accept, invalid/expired, email mismatch, role assignment
- [ ] Projects/tasks: create, view, update, delete, assign, status, progress, QA submit/request-changes/approve/complete, persistence after refresh
- [ ] Roles: owner, CEO, team lead, developer, QA permitted/denied actions
- [ ] Modules: overview, today, weekly plan, inbox, people, imports, commitments/blockers, notifications, settings, billing, integrations, search, reports
- [ ] Negative/edge: empty forms, invalid input, duplicates, missing fields, bad ids, unauthorised requests, network failure, refresh persistence
- [ ] RLS: two orgs isolated at API and DB layer; restricted role cannot bypass RLS
- [ ] UI: desktop/tablet/mobile, nav, forms/validation, loading/error/empty states, dialogs, console errors, broken links/images
- [ ] Performance: login, dashboard, projects, API timings; separate navigation vs server time

## 5. Known issues (see latest report)

- Owner role is denied admin-only routes (`requireAdmin` / hardcoded `admin`|`ceo` checks. Docs say owners can do everything).
- Authenticated pages take ~40s+ (per-query transaction wrapping in `createOrgScopedClient` is the likely cause).
- `execution-visibility.spec.ts` uses ambiguous/exact selectors that do not match the current UI.
- Shell suite default 30s test timeout is shorter than the ~40s page loads.
