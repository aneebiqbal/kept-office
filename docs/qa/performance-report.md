# Kept — Performance Report (QA)

All measurements on the isolated QA database, production build (`next start`), Chromium.
No code was optimised; this report only records and hypothesises.

## Page timings

| Page | domcontentloaded | networkidle | server note |
|---|---|---|---|
| `/` | 2.9s | — | fast (unauthenticated) |
| `/login` | 1.7s | — | fast (unauthenticated) |
| `/today` | 38.8s | 39.4s | `application-code: 37.3s` |
| `/projects` | 41.7s | 42.4s | slow |
| `/overview` | 38.6s | 125.9s | slow |
| `/people` | 43.0s | — | slow |
| `/inbox` | 42.3s | — | slow |

Pattern: unauthenticated pages are fast; **every authenticated page is ~40s**.

## API timings

| Endpoint | owner | manager | team_lead | developer/qa |
|---|---|---|---|---|
| `GET /api/execution/overview` | 16.5s | 13.7s | 13.5s | 403 (2.8s) |
| `POST /api/projects {}` | 3.8s | 8.5s | 2.8s | 403 (2.8s) |
| `GET /api/people` | 4.7s | — | 4.4s | 4.4s |
| `GET /api/notifications` | 4.5s | — | 4.5s | 7.1s |
| `GET /api/search` | 8.0s (500) | 4.4s (500) | 7.7s (500) | 10.4s (500) |
| `POST /api/clients {}` | 3.8s (403) | 2.8s (403) | 2.8s (403) | 2.8s (403) |

Even 403 responses take ~2.8s, so a large share is fixed per-request overhead, not result size.

## Confirmed vs hypothesis

**Confirmed:** authenticated routes are ~40s; unauthenticated routes are ~2s; the cost is server-side
(`application-code`), not browser navigation or asset loading.

**Hypothesis (not optimised):** `createOrgScopedClient` in `src/infrastructure/db/index.ts` wraps every
query in `base.begin()` and issues `set_config('app.current_org_id', …, true)` per statement. Over a remote
Neon connection this multiplies round-trips. The 2.8s floor on 403s is consistent with auth/session +
`get_auth_user()` lookups before the 403 is returned.

**Next steps for devs (not done here):** batch queries per request, set the org context once per
transaction/request instead of per statement, and profile `GET /api/execution/overview`.

## Test-infrastructure impact

- Shell suite (BUG-005) times out at the default 30s test timeout.
- Long E2E flows need generous timeouts; `full-flow` took 5.1m before failing.
