# Kept — Security & RLS Report (QA)

Scope: isolated QA database, restricted app role `kept_e2e_app` (`NOBYPASSRLS`), owner `neondb_owner`.
No security policies or permissions were modified. Two test organisations were used:

- **Org A** `a0000000-…-0001` “Northbeam Studio” (demo seed) — 5 projects, 10 tasks.
- **Org B** `d0000000-…-000b1` “QA Isolation Org” — 1 project, 1 task, one `owner` and one `admin`.

## Database-level RLS — PASS

| Check | Result |
|---|---|
| Org A context sees own projects | 5 (correct) |
| Org B context sees own projects | 1 (correct) |
| Org A sees Org B project | **no** |
| Org B sees Org A projects | **no** |
| Org A tasks / Org B tasks | 10 / 1 (correct) |
| `kept_e2e_app` without org context | 0 rows (RLS enforced) |
| `kept_e2e_app` `rolbypassrls` | false |

The owner connection was used only to set up data, never to claim RLS works.

## API-level authorisation

| Check | Result |
|---|---|
| Unauthenticated `GET /api/projects` | 401 |
| Unauthenticated `GET /api/tasks` | 401 |
| Unauthenticated `POST /api/tasks` | 401 |
| Unauthenticated `GET /projects/:id` page | 307 → `/login?redirect=…` |
| Org B **admin** `PATCH` Org A project | 404 “Project not found” (RLS) |
| Org B **admin** `DELETE` Org A project | 404 (RLS) |
| Org A project name after cross-org PATCH | unchanged (`Mythos`) |
| Org B admin `GET /projects/<orgA>` page | 200 “Page not found”, no data leak |
| Org A owner `GET /projects/<orgB>` page | 200 “Page not found”, no data leak |

## Role behaviour vs the canonical matrix (`src/application/authorization.ts`)

The canonical matrix and `docs/user/{faq,trust,admin-setup}.md` agree: `owner` has every permission;
`manager` has `client:manage`/`import:manage`; `team_lead` has no `project:create`.

| Endpoint | owner | manager | team_lead | developer | qa | Canonical expectation |
|---|---|---|---|---|---|---|
| `POST /api/projects` | allowed | allowed | **allowed (BUG-010)** | 403 | 403 | owner/manager allowed; team_lead **denied** |
| `POST /api/clients` | **403 (BUG-001)** | **403 (BUG-001)** | 403 | 403 | 403 | owner/manager allowed |
| `POST /api/teams` | allowed | allowed | allowed | 403 | 403 | owner/manager/team_lead allowed |
| `POST /api/tasks` | allowed | allowed | allowed | 403 | 403 | owner/manager/team_lead allowed |
| `GET /api/execution/overview` | 200 | 200 | 200 | 403 | 403 | managers allowed |
| `POST /api/weekly-plan` | allowed | allowed | allowed | 403 | 403 | managers allowed |
| `GET /api/people` | 200 | 200 | 200 | 200 | 200 | all roles |
| `GET /api/search` | 500 | 500 | 500 | 500 | 500 | BUG-009; role filter also wrong for owner |

## Findings

1. **BUG-001 (Critical):** `owner`/`manager` denied admin routes — contradicts docs and the canonical matrix.
2. **BUG-009 (High):** search is broken for all roles and its visibility filter mis-scopes `owner`.
3. **BUG-010 (Medium):** `team_lead` is over-permissive for project creation.
4. **BUG-012 (High):** mock mode can reach the production Neon Auth provider (isolation gap). A production
   Auth user `x@x.test` was created during QA — **requires separate remediation**.
5. **BUG-013 (Low):** `/api/auth/status` reports `authed:true` for an invalid cookie (cookie-presence only).
6. Cross-organisation reads/writes are correctly blocked at both the API and DB layers.

## Not tested

- Google sign-in end-to-end (needs real Neon Auth + Google credentials). Code review of
  `src/infrastructure/auth/neon/google.ts` shows the invite/redirect destination is stored in the
  `kept_post_auth_redirect` cookie and restored by `postAuthPath`; a non-64-hex invite token would be dropped
  (`redirectPath` requires `/^[a-f0-9]{64}$/`). Demo seed invite tokens (`demo-token-hash-1`) are not 64-hex.
- Role `bd` and `ceo` end-to-end (no seeded persona; matrix reviewed only).
- Invitation accept/expiry flows (covered by unit tests, not E2E here).
