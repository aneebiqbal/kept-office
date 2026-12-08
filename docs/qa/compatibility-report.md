# Kept — UI & Compatibility Report (QA)

Browser: Playwright Chromium 153 (headless shell) — the only project configured.
Viewports: desktop 1440×900, tablet 820×1180, mobile 390×844.

## Public pages — PASS (all viewports)

| Page | desktop | tablet | mobile | broken images | console errors |
|---|---|---|---|---|---|
| `/` | 200 | 200 | 200 | 0 | 0 |
| `/login` | 200 | 200 | 200 | 0 | 0 |
| `/signup` | 200 | 200 | 200 | 0 | 0 |
| `/forgot-password` | 200 | 200 | 200 | 0 | 0 |
| `/pricing` | 200 | 200 | 200 | 0 | 0 |

Mobile nav collapses to a menu (covered by `landing.spec.ts`, passing).

## Authenticated pages

- Render correctly but take ~40s (BUG-002); no console errors on warm production builds.
- `BUG-007`: intermittent hydration mismatch during cold dev compilation only.
- `BUG-006`: project page date/counter separator missing.
- Shell responsive screenshot suite (`e2e/shell.spec.ts`) could not complete: its 30s default test
  timeout is shorter than the ~40s page loads (BUG-005). Screenshots for phone/tablet/desktop were
  not captured.

## Not tested

- Firefox / WebKit (not configured).
- Real mobile devices, touch gestures, pinch zoom.
- Forced-colours / high-contrast, screen-reader walkthrough (only basic semantics used by Playwright).
- Full keyboard-navigation audit.
- Tablet/mobile for authenticated pages (blocked by BUG-002/BUG-005).
