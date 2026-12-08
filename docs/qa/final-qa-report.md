# Kept — Final QA Report

Date: 2026-12-01 · Environment: isolated Neon QA project `ep-gentle-queen-bdl23ow8` ·
App: Next.js 16.4.3 / React 19, `APP_DATA_MODE=postgres`, `AUTH_PROVIDER=mock`, port 3100.

## 1. Total features identified

~30 page routes and ~65 API routes across marketing, auth, shell, delivery, planning,
work-tracking, oversight and admin. Roles: owner, ceo, admin, manager, team_lead, developer, qa, bd.
See `feature-inventory.md`.

## 2–4. Coverage

| Coverage | Areas |
|---|---|
| **Fully tested** | QA DB setup/migrations/seed; mock login; protected-route redirect; unauth API 401; two-org DB RLS; cross-org API update/delete; public pages at 3 viewports; role matrix (5 roles × 12 endpoints) |
| **Partially tested** | Auth (signup/signin blocked by BUG-012; forgot-password OK); projects list (slow); search (broken); shell nav (blocked by BUG-005); execution lifecycle (BUG-004) |
| **Not tested** | signup/signin against real Neon Auth, Google sign-in, invitation accept/expiry, weekly plan, commitments, blockers, notifications, settings, billing, integrations, reports, task detail, mobile authenticated pages, Firefox/WebKit |

## 5–6. Test execution counts

- Executed: **27 documented cases** + 5 Playwright specs.
- Playwright: landing **18/18 pass** (after test-only fix); full-flow 1 pass / 1 blocked;
  execution-visibility 0/2; shell 0/13 (stopped); production-smoke skipped.
- Passed: 19 · Failed: 16 · Blocked: 1 · Skipped: 1 · Not tested: remaining modules.

## 7. Confirmed application bugs

BUG-001 (Critical, owner/manager admin access), BUG-002 (High, ~40s pages),
BUG-003 (High, broken `db:migrate`), BUG-009 (High, search 500),
BUG-012 (High, mock mode → production Auth), BUG-010 (Medium, team_lead project:create),
BUG-006 (Low, date separator), BUG-013/014 (Low observations). Details in `bug-report.md`.

## 8. Test-infrastructure issues

BUG-004 (selectors), BUG-005 (shell timeout), BUG-011 (manager mock login),
BUG-008 (landing flake, fixed). These are separate from application bugs.

## 9. Security findings

Two-org RLS **passes** at DB and API layers; restricted role cannot bypass RLS; unauth → 401;
cross-org reads return a 200 “Page not found” with no data leak. Failures: BUG-001/009/010/012.
See `security-report.md`.

## 10. Performance findings

Authenticated pages ~40s (unauthenticated ~2s); APIs 2.8–16.5s. Likely cause: per-statement
transactions in `createOrgScopedClient`. See `performance-report.md`.

## 11. UI / compatibility findings

Public pages clean at desktop/tablet/mobile (no console errors, no broken images).
Authenticated pages render but are slow; BUG-006 separator; BUG-007 hydration observation.
See `compatibility-report.md`.

## 12. Known vulnerabilities requiring separate remediation

- **Next.js 16.4.3 security advisory** (Next’s own nudge). Per instruction, no upgrade was performed.
  Record only; needs a separate security task.
- **BUG-012 production Neon Auth user `x@x.test`** created during QA — delete from the production
  Neon Auth project.

## 13. Remaining QA gaps

Real auth (Neon/Google), invitations, weekly plan, commitments/blockers, notifications, settings,
billing, integrations, reports, task detail, mobile authenticated UI, cross-browser, load/concurrency,
API cross-org mutation matrix, and a green run of the full Playwright suite.

## 14. Overall readiness

**Not ready for release.** Security fundamentals (RLS, tenant isolation) are solid, and the QA
environment is reliable. However a critical authorisation defect (BUG-001), a severe performance
regression (BUG-002), a broken search endpoint (BUG-009) and a mock-mode production-auth gap
(BUG-012) must be fixed and re-tested before release. The existing E2E suite cannot be relied on
until BUG-002 and the test-only issues are addressed.
