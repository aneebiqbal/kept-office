# Kept — Bug Report (QA)

Environment: isolated Neon QA database `ep-gentle-queen-bdl23ow8`, `APP_DATA_MODE=postgres`,
`AUTH_PROVIDER=mock`, port 3100. Application version: Next.js 16.4.3 / React 19.
Test user: `x@x.test` rows described below are QA-database artifacts only.

Status key: **Confirmed** (reproduced), **Observation** (seen, needs dev confirmation), **Fixed** (test-only).

---

## BUG-001 — Owner (and manager) denied admin-only operations — **Critical / Confirmed**

**Where:** `src/lib/auth/api-auth.ts:52` (`requireAdmin`) and hardcoded guards in
`api/imports/[importId]/route.ts:69`, `api/clients/route.ts:58`, `api/projects/[projectId]/route.ts:25,57`,
`api/projects/[projectId]/facts`, `.../assignments`, `api/ai/*`, `api/commitments`, `api/messages`,
`api/draft-reply*`, `api/task-suggestions`, `api/tasks/[taskId]/attachments`, `api/search` (filter).

**Expected (docs + canonical matrix):** `rolePermissions` in `src/application/authorization.ts`
grants `owner` every permission; `faq.md` / `trust.md` / `admin-setup.md` state owners can do everything,
including importing projects and managing clients.

**Actual:** routes check `role !== "admin" && role !== "ceo"`, so `owner` and `manager` get 403.

**Reproduction (live API, empty body = authz check fires first):**

| Endpoint | owner | manager | team_lead | developer | qa |
|---|---|---|---|---|---|
| `POST /api/clients` | **403** | **403** | 403 | 403 | 403 |
| `POST /api/projects` | 400 (allowed) | 400 (allowed) | 400 (allowed) | 403 | 403 |
| import approve (`POST /api/imports/[id]`) | **403 Forbidden: Admin only** | — | — | — | — |

Full-flow E2E fails at “Approve and create project” with `?error=Forbidden: Admin only` for Aneeb (owner).
**Impact:** owners cannot import/create projects, manage clients, or use other admin routes. Blocks core flows.

---

## BUG-002 — Authenticated pages and APIs are extremely slow — **High / Confirmed**

**Measured (production build, QA DB):**

| Page | domcontentloaded | networkidle |
|---|---|---|
| `/` | 2.9s | — |
| `/login` | 1.7s | — |
| `/today` | 38.8s | 39.4s |
| `/projects` | 41.7s | 42.4s |
| `/overview` | 38.6s | 125.9s |
| `/people` | 43.0s | — |
| `/inbox` | 42.3s | — |

Server log: `GET /today 200 … application-code: 37.3s`. APIs: `GET /api/execution/overview` 13–16s,
`POST /api/projects` 2.8–8.5s, `GET /api/people` 4.4s.

**Likely cause (hypothesis, not optimised):** `createOrgScopedClient` (`src/infrastructure/db/index.ts`)
wraps **every** query in `base.begin()` + `set_config('app.current_org_id', …, true)`, i.e. one
transaction per statement over a remote Neon connection. Unauthenticated pages are fast; all
authenticated pages are ~40s.

---

## BUG-003 — `pnpm db:migrate` references 12 missing migration files — **High / Confirmed**

`scripts/db-setup.ts` applies a hard-coded list; 12 files do not exist in `drizzle/`:
`0005_performance_indexes`, `0006_full_text_search`, `0007_notifications`, `0009_task_enhancements`,
`010_task_updates_enhanced`, `011_blocker_waiting_type`, `0010_qa_tasks`, `012_owner_role`, `013_teams`,
`014_invites`, `015_fix_person_role_enum`, `0011_trial_tracking`. It fails at `0007_notifications.sql` (ENOENT).
`drizzle/meta/_journal.json` is also stale. Existing but unreferenced: `019`, `020`, `021`, `022`.
`0006_full_text_search` is the migration that would add the `search_vector` column (see BUG-009).

---

## BUG-004 — `execution-visibility.spec.ts` selectors do not match the UI — **Medium / Confirmed (test)**

- `getByText('This Week', { exact: true })` never matches; the UI renders `"This Week · Nov 29 – Dec 5"`.
- `getByText('My Team')` → strict-mode violation (4 elements).
- `getByRole('link', { name: 'Relay', exact: false }).first()` matches the **Mythos** card via its client
  “Relay Labs”, not the Relay project — ambiguous selector.

---

## BUG-005 — Shell suite default timeout (30s) < page load (~40s) — **Medium / Confirmed (test)**

All shell tests fail with “Test timeout of 30000ms exceeded”. Needs a per-suite timeout (e.g. 120s)
once BUG-002 is understood; raising it now only makes the suite slower.

---

## BUG-006 — Date range and counter render with no separator — **Low / Confirmed**

Project page shows `This Week · Nov 29 – Dec 50 / 0 completed` (date `Dec 5` + counter `0 / 0` run together).

---

## BUG-007 — Intermittent hydration mismatch — **Low / Observation**

“Hydration failed because the server rendered HTML didn't match the client” appeared in the browser
console during cold dev compilation (landing + full-flow runs). Not reproduced on warm production builds.
Needs a stable reproduction.

---

## BUG-008 — Landing anchor test flaked on cold start — **Fixed (test-only)**

Lenis `preventDefault` could fire before its rAF loop was animating, leaving `scrollY = 0`. Added a 400ms
settle after the `lenis` class appears. Verified 18/18 with `--repeat-each=2`.

---

## BUG-009 — Search returns 500 for every role — **High / Confirmed**

`GET /api/search?q=x` → `500 {"error":"column \"search_vector\" does not exist"}` for owner, manager,
team_lead, developer and qa. Cause: the full-text-search migration (`0006_full_text_search.sql`) is missing
(BUG-003). Additionally the visibility filter at `api/search/route.ts:39` treats `owner` as a non-manager
(`role !== admin && !== ceo && !== manager`), so owners would be scoped despite the canonical matrix.

---

## BUG-010 — Team lead can create projects (over-permissive) — **Medium / Confirmed**

`POST /api/projects {}` → team_lead `400 Project name is required` (authz passed). Canonical
`rolePermissions.team_lead` has no `project:create`; `faq.md` says only owner/CEO/admin/manager create projects.
Route uses `isManager` (which includes team_lead).

---

## BUG-011 — Manager persona cannot use mock sign-in — **Medium / Confirmed (test infra)**

`mock-signin` accepts only 6 hardcoded ids (`src/app/api/auth/mock-signin/route.ts`). Sara Malik
(`a0000000-…-000000000018`, manager) is not among them and collides with `EXTRA_MOCK_PERSONAS` “Demo Admin”
(id `…018`), which is only valid when `APP_DATA_MODE=mock`. Result: manager returns 401 on every endpoint
unless a session cookie is crafted manually.

---

## BUG-012 — Mock mode still calls the production Neon Auth provider — **High / Confirmed (isolation gap)**

**Incident:** with `AUTH_PROVIDER=mock`, `POST /api/auth/signup` and `/api/auth/signin` still use
`process.env.NEON_AUTH_BASE_URL`, which Next loaded from `.env.local` (production). A QA test created a real
user `x@x.test` in the **production Neon Auth project** (Neon user id `150faa78-40ac-4181-bbe5-d380150854ff`)
and provisioned a person in the QA DB. **Action needed:** delete `x@x.test` from the production Neon Auth
project. QA env now sets `NEON_AUTH_BASE_URL=` / `NEON_AUTH_JWKS_URL=` / `NEXT_PUBLIC_NEON_AUTH_BASE_URL=` to
prevent recurrence. Root cause for dev: the signup/signin routes do not gate on `AUTH_PROVIDER=mock`.

---

## BUG-013 — `/api/auth/status` reports `authed:true` for an invalid cookie — **Low / Observation**

`GET /api/auth/status` with `kept_session=garbage` → `{"authed":true}`. Documented as “cookie presence only”;
protected routes still return 401. Misleading for client UI; no security bypass observed.

---

## BUG-014 — Cross-org page reads return HTTP 200 — **Low / Observation (by design)**

Gated pages render the custom “Page not found” body with status 200 (confirmed no data leak). Not a bug,
but worth noting for API clients that key off status codes.
