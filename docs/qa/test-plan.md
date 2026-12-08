# Kept — QA Test Plan & Cases

## Approach

1. Isolated QA Neon database + mock auth (see `docs/qa/checklist.md`).
2. Feature inventory first (`feature-inventory.md`), then role/API matrix, then module tests.
3. API-level checks for authorisation/RLS (fast, deterministic); UI checks for journeys and layout.
4. Every result recorded as Pass / Fail / Blocked / Not tested / N/A. No skipped test counted as passed.

## Environment

- App: `next start` / `next dev` on port 3100, `E2E_DIST_DIR=.next-e2e`.
- DB: QA Neon `ep-gentle-queen-bdl23ow8`; owner `neondb_owner`; app role `kept_e2e_app`.
- Auth: mock personas via `/api/auth/mock-signin` (6 seeded ids). Manager via crafted session cookie.

## Executed cases (summary)

| # | Area | Case | Result |
|---|---|---|---|
| 1 | Setup | QA DB empty, owner BYPASSRLS, host matches | Pass |
| 2 | Setup | Baseline + security + 019–022 applied | Pass |
| 3 | Setup | Demo seed org + 9 personas | Pass |
| 4 | Setup | `kept_e2e_app` created, not bypassrls, connects | Pass |
| 5 | Auth | `/login` shows mock personas | Pass |
| 6 | Auth | mock-signin sets session; `/today` works | Pass |
| 7 | Auth | protected page redirects anon → `/login?redirect=` | Pass |
| 8 | Auth | unauth API → 401 | Pass |
| 9 | Auth | forgot-password validation + success | Pass |
| 10 | Auth | signup/signin validation | Pass (400s) |
| 11 | Auth | signup/signin valid | **Fail/incident** (BUG-012: production Auth) |
| 12 | Auth | Google invite redirect | Not tested (code review only) |
| 13 | Roles | owner/manager denied admin routes | **Fail** (BUG-001) |
| 14 | Roles | team_lead project:create | **Fail** (BUG-010) |
| 15 | Roles | developer/qa denied task/team创建 | Pass |
| 16 | RLS | two-org DB isolation | Pass |
| 17 | RLS | cross-org API update/delete | Pass (404, no change) |
| 18 | RLS | cross-org page read | Pass (200 not-found, no leak) |
| 19 | Search | `/api/search` | **Fail** (BUG-009 500) |
| 20 | Projects | list page renders | Pass (slow) |
| 21 | UI | public pages desktop/tablet/mobile, no console errors/broken images | Pass |
| 22 | Perf | page/API timings | **Fail** (BUG-002) |
| 23 | E2E | landing.spec.ts | Pass (18/18 after BUG-008 fix) |
| 24 | E2E | full-flow.spec.ts | **Blocked** by BUG-001 |
| 25 | E2E | execution-visibility.spec.ts | **Fail** (BUG-004) |
| 26 | E2E | shell.spec.ts | **Fail** (BUG-005) |
| 27 | E2E | production-smoke.spec.ts | Not tested (needs deployed env) |

## Commands

See `docs/qa/checklist.md` §3.

## Priorities

1. BUG-001 (owner/manager admin access) — unblocks core journeys.
2. BUG-012 (mock mode → production Auth) — isolation/safety.
3. BUG-002 (performance) — makes all UI QA impractical.
4. BUG-009 (search), BUG-003 (migrations).
5. Test-only: BUG-004, BUG-005, BUG-011.
