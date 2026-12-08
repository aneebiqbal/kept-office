# Kept — Feature & Route Inventory (QA)

Derived from `src/app/**/page.tsx`, `src/app/api/**/route.ts`, and `src/application/authorization.ts`.

## Roles

`owner`, `ceo`, `admin`, `manager`, `team_lead`, `developer`, `qa`, `bd`.
Canonical permissions: `src/application/authorization.ts` (`rolePermissions`).
Docs: `docs/user/{admin-setup,people,tasks,projects,trust,faq}.md`.

## Pages

| Area | Routes |
|---|---|
| Marketing | `/`, `/pricing`, `/docs`, `/docs/[slug]` |
| Auth | `/login`, `/signup`, `/forgot-password`, `/reset-password`, `/onboarding`, `/invite/[token]`, `/auth/accept-invitation` |
| Shell / command centre | `/overview`, `/team-overview`, `/today`, `/this-week`, `/inbox`, `/people`, `/people/[personId]`, `/qa-dashboard` |
| Delivery | `/projects`, `/projects/new`, `/projects/[projectId]`, `…/work`, `…/client`, `…/knowledge`, `…/activity` |
| Planning / knowledge | `/weekly-plan`, `/imports`, `/imports/[importId]` |
| Account | `/settings`, `/settings/billing`, `/billing-required` |
| Tasks | `/tasks/[taskId]` |
| Dev | `/dev/ui` |

## API routes (selected)

- Auth: `mock-signin`, `signin`, `signup`, `signout`, `status`, `forgot-password`, `reset-password`, `google`, `google/callback`
- Org/people: `organizations`, `people`, `people/[personId]`, `people/[personId]/work-check`, `invites`, `invites/accept`, `invites/[inviteId]/revoke`, `invites/neon*`
- Delivery: `projects`, `projects/[projectId]`, `…/assignments`, `…/facts`, `tasks`, `tasks/[taskId]`, `…/seen`, `…/acknowledge`, `…/escalate`, `…/timeline`, `…/attachments`, `tasks/bulk`, `task-updates`, `task-suggestions`, `qa-tasks`, `qa-tasks/[qaTaskId]`, `…/attachments`
- Planning/knowledge: `weekly-plan`, `imports`, `imports/[importId]`, `search`, `commitments`, `clients`
- Work: `work-session`, `work-session/resolve`, `day-start`, `day-close`, `break`, `break/summary`
- Oversight: `execution/overview`, `execution/escalations`, `execution/escalation-brief`, `execution/escalation-evaluate`
- Admin: `teams`, `teams/[teamId]`, `teams/[teamId]/members`, `notifications`, `settings` (page), `billing`, `check-out`, `ai/*`, `webhooks/github`, `webhooks/stripe`, `health`, `health/detailed`

## Permission matrix (canonical, `rolePermissions`)

| Permission | owner | ceo | admin | manager | team_lead | developer | qa | bd |
|---|---|---|---|---|---|---|---|---|
| organization:manage/delete | ✓(delete owner only) | ✓ | ✓ | ✓ | — | — | — | — |
| billing:manage, settings:manage | ✓ | ✓ | ✓ | ✓ | — | — | — | — |
| members:invite/manage/deactivate | ✓ | ✓ | ✓ | ✓ (no deactivate) | — | — | — | — |
| teams:manage | ✓ | ✓ | ✓ | ✓ | ✓ | — | — | — |
| project:create/edit/assign_team | ✓ | ✓ | ✓ | ✓ | — | — | — | create |
| task:create/assign/edit_any | ✓ | ✓ | ✓ | ✓ | ✓ | — | — | — |
| task:edit_own/update_own | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | — |
| task:assign_qa | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | — | — |
| weekly_plan:manage | ✓ | ✓ | ✓ | ✓ | ✓ | — | — | — |
| client:manage / import:manage | ✓ | ✓ | ✓ | ✓ | — | — | — | client:manage |
| people:manage | ✓ | ✓ | ✓ | ✓ | — | — | — | — |

> Implementation deviates from this matrix — see `bug-report.md` BUG-001, BUG-009, BUG-010.
