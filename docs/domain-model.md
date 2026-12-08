# Domain Model

## Core Entities

### Organization
Top-level tenant. Has timezone for work-date derivation.

### Person
Team member within an organization. Has a role (ceo, developer, bd, admin).

### Client
Customer organization. Has communication preferences and technical level.

### Project
Engagement with a client. Has status (active, paused, completed, archived).

### Responsibility
Something a person owns within a project. Types: project, feature, support, bug, investigation, maintenance, recurring.

### ResponsibilityState
Current status of a responsibility. Tracks last checkpoint and open blocker.

### DailyCheckpoint
Daily update on a responsibility. Unique per responsibility per work date.

Choices: progress, blocked, no_activity, completed.

### Blocker
Something preventing progress. Linked to a responsibility.

### Commitment
Promise made to a client. Must be confirmed by human to become canonical.

### ClientMessage
Communication with a client (inbound/outbound).

### ActivityEvent
Append-only record of business mutations. Powers timeline and audit.

### ExternalEvent
Normalized record from external systems (GitHub, email, webhook).

## Relationships

```
Organization
  ├── Person[]
  ├── Client[]
  │     └── Project[]
  │           ├── Responsibility[]
  │           │     ├── ResponsibilityState
  │           │     ├── DailyCheckpoint[]
  │           │     ├── Blocker[]
  │           │     └── Commitment[]
  │           ├── ClientMessage[]
  │           ├── ActivityEvent[]
  │           └── ProjectFact[]
  └── ExternalEvent[]
```

## Business Rules

1. Day close requires all active responsibilities with `requires_daily_checkpoint` to have today's checkpoint
2. Blocked checkpoint creates/updates an active blocker
3. Completed responsibility no longer requires checkpoints
4. No-activity is a valid checkpoint (intentional)
5. Commitments require human confirmation
6. Work dates derived from organization timezone
