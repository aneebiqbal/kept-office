# Kept — QA Documentation

Isolated QA environment and test evidence for Kept. **Never run against production.**

## Files

| File | Contents |
|---|---|
| `checklist.md` | Environment setup, commands, reusable checklist |
| `feature-inventory.md` | Routes, APIs, roles, canonical permission matrix |
| `test-plan.md` | Scope, approach, executed cases and results |
| `bug-report.md` | Confirmed defects (BUG-001 … BUG-014) |
| `security-report.md` | RLS, cross-org, role-authorisation findings |
| `performance-report.md` | Page/API timings and likely bottleneck |
| `compatibility-report.md` | Responsive/browser findings |
| `final-qa-report.md` | Overall assessment and readiness |

## Quick start

```powershell
# 1. QA env file (git-ignored) — see checklist.md
# 2. Database (one-time, fresh database only)
pnpm db:setup:dev
pnpm db:seed:demo
# 3. Tests (port 3100, mock auth, isolated .next-e2e)
pnpm test:e2e
```

## Current status (2026-12-01)

Environment is isolated and working; RLS verified with two organisations. The existing
Playwright suite is **not green**: one critical authorisation bug (BUG-001), a severe
performance problem (BUG-002), a broken search endpoint (BUG-009) and a mock-mode
production-auth isolation gap (BUG-012). See `final-qa-report.md`.
