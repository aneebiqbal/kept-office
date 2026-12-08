# V1 Decisions

## Why Mock Mode First

Week 1 focuses on proving the UX and domain model work before introducing infrastructure dependencies. The entire app runs with `APP_DATA_MODE=mock` using in-memory repositories.

## Repository Pattern Over Direct DB Access

UI pages call application services. Services call repository interfaces. Mock adapters can be swapped for Postgres adapters without touching application code.

## Event Emission in Application Layer

Events are emitted by application services, not repositories. This ensures events are always created regardless of storage backend.

## Time Handling

All timestamps stored in UTC. Work dates derived from organization timezone using `Intl.DateTimeFormat`. No reliance on server local time.

## Claim Safety

AI-generated replies include claim flags classified as:

- **informational**: No verification needed
- **verifiable**: Can be checked against facts
- **commitment**: Creates obligation, must be tracked

Human must approve any draft before sending.

## Auth Boundary

`MockAuthService` allows switching between seeded users in dev. Production auth via Neon replaces the mock adapter without domain changes.

## No Real AI Yet

`MockAiService` generates deterministic responses for development and tests. Production AI runs through organisation-managed providers configured in Settings → AI providers; there is no environment-based provider selection.

## No Redux/Zustand

React state is minimal. Server components fetch data at request time. Client state limited to form inputs and UI toggles.

## Drizzle Without Database

Schema is fully defined but not required to connect. Postgres adapters will use Drizzle when `APP_DATA_MODE=postgres` is set.

## RLS Strategy (Future)

Row-level security will be enforced at the database level when auth is wired. Each query will include `org_id` filtering. Until then, application-level org filtering is used.
