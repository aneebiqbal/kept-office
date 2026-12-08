# Architecture

## Philosophy

Execution OS is built on clean architecture principles. Business rules are isolated from infrastructure and framework concerns.

## Layers

### Domain Layer (`src/domain/`)

Pure TypeScript types and interfaces. No external dependencies.

- Entity types (Organization, Person, Client, Project, etc.)
- Value objects and type unions
- No framework imports

### Application Layer (`src/application/`)

Use cases that orchestrate domain objects. Knows about repository interfaces, not implementations.

- `ApplicationService` — day close, checkpoint creation, eligibility checks
- Services emit events after mutations
- Zero framework dependencies

### Infrastructure Layer (`src/infrastructure/`)

Adapters that implement repository and service contracts.

- **Repositories**: Mock and Postgres adapters implement the same interfaces
- **Auth**: `AuthService` interface with `MockAuthService` for development
- **AI**: `AiService` interface with `MockAiService` for development
- **DB Schema**: Drizzle ORM schema definitions

### Presentation Layer (`src/app/`)

Next.js App Router pages and API routes. Thin controllers that delegate to application services.

- Server components by default
- Client components only for interactive features
- No business logic in JSX

## Data Flow

```
Page (server component)
  → calls ApplicationService
    → calls Repository interface
      → Mock adapter (Week 1)
      → Postgres adapter (Week 2+)
  → passes data to client component (if interactive)
```

## Event Architecture

Every business mutation emits an `ActivityEvent`. This provides:

1. Audit history
2. Future AI context for summarization
3. Timeline/recent activity feeds
4. Integration normalization (external events map to activity events)

Events are append-only. Canonical tables remain source of truth for current state.

## Provider Boundaries

All external dependencies are behind interfaces:

| Interface                | Mock                         | Future                           |
| ------------------------ | ---------------------------- | -------------------------------- |
| `OrganizationRepository` | `MockOrganizationRepository` | `PostgresOrganizationRepository` |
| `AuthService`            | `MockAuthService`            | Neon Auth server routes          |
| `AiService`              | `MockAiService`              | `RouterAiService` (organisation runtime) |
| `MessageRepository`      | `MockMessageRepository`      | `PostgresMessageRepository`      |

Switching providers requires zero changes to application or domain code.
