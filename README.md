# Kept

An AI-native execution OS for software teams.

Kept connects what the client asked, what the team committed to, who owns what, and what actually happened. It is NOT Jira, Linear, or a generic task manager.

## What It Is

A system of record for team delivery that tracks:

- **Clients** and their communication
- **Projects** with imported knowledge and context
- **Tasks** that individuals own
- **Daily Updates** that create accountability without surveillance
- **Commitments** made to clients, tracked until met
- **Blockers** surfaced immediately
- **AI-assisted replies** with claim safety and source transparency

## Architecture

```
domain/           → Pure business types and rules. No framework deps.
   ↓
application/      → Use cases: day close, task updates, weekly planning, AI context.
   ↓
infrastructure/   → Repositories, auth, AI adapters, DB schema.
   ↓
src/app/          → Next.js App Router pages. Thin, delegate to application layer.
```

### Key Principles

1. **Domain code has zero framework dependencies.** Next.js can be replaced without touching business rules.
2. **Repository pattern** with interface/adapter. Mock mode runs the entire app without external services.
3. **UI never queries repositories directly.** Pages call application services.
4. **Event emission** on every mutation. `activity_events` is audit history and timeline.
5. **Server-derived `org_id`.** Browser-supplied tenant IDs are never trusted.
6. **RLS stays enabled.** All tenant tables have FORCE ROW LEVEL SECURITY.
7. **AI never owns canonical state.** Suggestions require human confirmation.

## Getting Started

```bash
pnpm install
pnpm dev
```

The app runs fully in `APP_DATA_MODE=mock` with seeded demo data.

### Environment Variables

```bash
APP_DATA_MODE=mock       # mock | postgres
AUTH_PROVIDER=mock       # mock | neon
AI_MOCK_MODE=false       # dev/test only; AI runs through organisation providers
```

See `.env.example` for all available variables.

### Scripts

```bash
pnpm dev                  # Start dev server
pnpm build                # Production build
pnpm start                # Start production server
pnpn lint                 # ESLint
pnpm typecheck            # TypeScript type checking
pnpm test                 # Run Vitest unit tests
pnpm test:integration     # Run integration tests (requires DATABASE_URL)
pnpm test:e2e             # Run Playwright E2E tests

# Database
pnpm db:generate          # Generate a Drizzle migration from the schema
pnpm db:migrate           # Initialise a FRESH database (baseline + forward migrations)
pnpm db:setup:dev         # Same fresh init, guarded to approved dev/QA hosts
pnpm db:seed:demo         # Seed the demo org (idempotent)
pnpm db:seed              # Seed the legacy sample org
pnpm db:studio            # Open Drizzle Studio
```

Forward migrations for an **existing** database are applied one at a time:

```bash
pnpm exec tsx scripts/apply-migration.ts drizzle/023_search_vectors.sql
```

## Database safety

Two kinds of database change live in this repo, and they must not be confused.

**Fresh-database baseline (`db/dev/`).** `pnpm db:migrate` and `pnpm db:setup:dev` both
call `scripts/db-init.ts`, which builds an **empty** database from
`db/dev/0000_full_schema_baseline.sql` (schema, including search vectors) and
`db/dev/0001_local_security.sql` (roles, `auth_get_current_org_id()`, `get_auth_user()`,
RLS policies, grants), then applies the reviewed forward migrations `019`–`027`. Every
step is recorded in the `kept_schema_migrations` ledger. Initialisation refuses to run
against a non-empty database or one that already has ledger entries — it never resets or
modifies existing data.

**Forward migrations (`drizzle/`).** Files `019` onwards are reviewed, additive changes
for **existing** databases. Apply them individually with
`pnpm exec tsx scripts/apply-migration.ts drizzle/<file>.sql`; the run is recorded in the
same ledger and is safe to repeat. `drizzle/0000_baseline.sql` is the Drizzle generation
baseline used by `pnpm db:generate`; it is not applied by the initialiser, and the
authoritative fresh-database schema is `db/dev/0000_full_schema_baseline.sql`. Production
schema changes are reviewed separately and must go through a reviewed migration plan —
never applied by hand against production.

> The historical files `0005`–`015` were never checked in and are not reconstructed.
> They are not referenced by the current runner.

### The shared guard

Every destructive or schema-changing script — `db:migrate`, `db:setup:dev`, `db:seed`,
`db:seed:demo`, `apply-migration` — calls `assertDevDatabase()` (`scripts/dev-db-guard.ts`)
before opening any connection. It exits non-zero unless **all** of the following hold:

- `ALLOW_DEV_DB=1`
- `DEV_DB_HOST` is set and matches the host of a configured connection
  (`DATABASE_URL_OWNER`, `DATABASE_URL_UNPOOLED`, `DATABASE_URL`, or
  `DATABASE_URL_APP`, with the Neon pooler hostname canonicalised to its direct host)
  or the host is `localhost`/`127.0.0.1`/`::1`. A `*.neon.tech` wildcard is never
  allowed, so a production Neon host cannot pass by accident.
- `NODE_ENV` is not `production`
- `VERCEL_ENV` is not `production` or `preview`

Set these in `.env.local` (git-ignored) when working against a local or dev Neon database.
Never set `ALLOW_DEV_DB=1` in CI or production.

The `build`, `postbuild`, `prebuild`, `postinstall`, and `vercel-build` scripts do not
touch the database. The Vercel build runs `next build` only.

## Domain Model

Core entities: `Organization`, `Person`, `Client`, `Project`, `Task`, `TaskUpdate`, `Blocker`, `Commitment`, `ClientMessage`, `ActivityEvent`, `WeeklyPlan`, `ProjectAssignment`, `ImportedKnowledge`.

### Product Model

```
KNOWLEDGE      → What Kept knows about the project
OWNERSHIP      → Who is assigned to the project
WORK           → What someone needs to deliver
DAILY ACCOUNTABILITY → What changed today
CLIENT COMMITMENTS   → What we told the client
EVIDENCE       → What actually happened
```

### Project Visibility

- **Admin/CEO/Manager**: Can see all org projects
- **Developer/QA**: Can only see projects they are explicitly assigned to
- Enforced at UI, API, application-service, repository, and RLS layers

## Running with Postgres

Local development can run against a real Postgres database (Neon or any Postgres 15+).

```bash
# .env.local  (overrides .env; git-ignored)
APP_DATA_MODE=postgres
AUTH_PROVIDER=mock
AI_MOCK_MODE=true
DATABASE_URL=postgresql://user:password@host/db?sslmode=require

# DATABASE_URL_APP is required: the restricted, non-owner application connection.
# One-time setup on an EMPTY database: schema, RLS policies, auth function, forward migrations
pnpm db:migrate

# Seed the demo org (Northbeam Studio). Safe to re-run: it wipes and
# re-creates only that org.
pnpm db:seed:demo

# Run the app and sign in with a mock persona
pnpm dev
```

`pnpm db:migrate` builds a fresh database from `db/dev/0000_full_schema_baseline.sql`
and `db/dev/0001_local_security.sql`, then applies the reviewed forward migrations
`019`–`027`, recording each in `kept_schema_migrations`. It refuses to run against a
non-empty database. To change an existing database, apply a single forward migration
with `scripts/apply-migration.ts`.

In Postgres mode with `AUTH_PROVIDER=mock`, use the persona buttons on `/login`. Mock
sessions are signed and are only honoured outside production (QA opts in with
`ALLOW_DEV_DB=1`). Verified Neon sessions are unaffected.

### Authentication

- `AUTH_PROVIDER=mock`: Dev mode with user switcher (default). Works against Postgres too, resolving the persona through `get_auth_user()`.
- `AUTH_PROVIDER=neon`: Neon Auth with email/password and Google sign-in

### Row Level Security

All tenant tables have RLS enabled with `FORCE ROW LEVEL SECURITY`. Policies use `auth_get_current_org_id()` which reads the transaction-local `app.current_org_id` session variable. This ensures:

- Users can only access their own organization's data at the database level
- Even if application code has a bug, RLS prevents cross-tenant leakage
- The `kept_app` role cannot bypass RLS; only the owner role can

## Features

### AI-Assisted Client Communication

- Paste a client message and Kept builds context from project facts, active tasks, commitments, and history
- Generates a concise, human-sounding reply draft
- Classifies claims (informational/verifiable/commitment) with evidence requirements
- Suggests or links tasks from client messages
- All AI output requires human approval before sending

### Weekly Planning

- Create, draft, and publish weekly plans
- Bulk assign tasks to team members
- Copy unfinished work to next week
- Respects workspace week-start preference (Monday/Sunday)

### Daily Updates

- Developers update each active task before closing their day
- Day Close requires all eligible tasks to have updates
- Blocked status creates trackable blockers with source categorization
- Blocker age is visible for prioritization

### Project Knowledge

- Import project handover ZIPs (docs, markdown, code, PDFs)
- AI extracts structured facts, decisions, completed work, and context
- Knowledge items can be marked as Current, Historical, or Superseded
- Full-text search across all project knowledge

### GitHub Integration

- Webhook receiver for PR and push events
- Events normalized and linked to projects
- Evidence appears on project activity feeds

## Security

- Server-side auth with session cookies
- RLS on all tenant tables
- Security headers (X-Content-Type-Options, X-Frame-Options, Referrer-Policy)
- HMAC-verified GitHub webhooks
- Secret redaction in imported files
- Signed URLs for object storage
- No SQL injection (parameterized queries via Drizzle)
- No XSS (React escapes by default)

## Tech Stack

- Next.js 15 (App Router)
- React 19
- TypeScript (strict)
- Tailwind CSS 3.4 with design tokens
- Drizzle ORM
- Neon Postgres with RLS
- Neon Auth
- Zod for validation
- React Hook Form
- Vitest + Playwright for testing
- LongCat AI (OpenAI-compatible)

## Organization billing

See [Billing setup and policies](docs/billing.md) for packages, local mocks, migration safety, Stripe configuration, webhook operation, and unresolved product decisions.

## Testing

- 109+ unit tests covering authorization, domain logic, AI context, and security
- Integration tests for RLS cross-org isolation and transaction safety
- E2E tests for full admin and developer workflows
- Mock mode enables full testing without external services

## Directory Structure

```
src/
  app/              → Next.js pages and API routes
  components/       → React UI components
    app-shell/      → Navigation and layout
    theme/          → Dark mode provider and switcher
    ui/             → Design system primitives
  domain/           → Pure business types
  application/      → Use cases / services
    ai/             → AI context building
  infrastructure/   → Repositories, auth, AI adapters
    db/             → Drizzle schema, connections, migrations
    repositories/   → Mock + Postgres adapters
  lib/              → Utilities (dates, env, result types)
  mocks/            → Seed data and fixtures
  tests/            → Vitest tests
docs/               → Architecture and operational docs
drizzle/            → Database migrations
```

## License

Private.
