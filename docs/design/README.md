# Design

`kept-studio.html` is the visual source of truth for the UI redesign (branch `ui-redesign`).

## Phase plan

1. Tokens, font, Tailwind config (done)
2. UI primitives + `/dev/ui` gallery (in progress)
3. App shell (sidebar, top bar, drawer, command palette)
4. Pages
5. Auth and onboarding
6. New endpoints (only after explicit confirmation)
7. Cleanup: delete legacy alias tokens listed below
8. After Phase 4: delete the old `src/components/ui/*` primitives that `kit/` replaces, then move `kit/` to `ui/` (or update imports) so there is one component set.

Known issue (separate task, not this branch): `npm run lint` fails on a pre-existing eslint-plugin incompatibility (`@next/next/no-duplicate-head` uses `context.getAncestors`, broken under the installed eslint 9). Lint should work again before Phase 4, but keep the fix out of this branch's UI commits.

## Legacy alias tokens (delete after Phase 4)

Kept in `src/app/globals.css` (`:root`) and mirrored in `tailwind.config.js` so existing components and the marketing theme keep compiling while pages are migrated one by one. Once no call site uses them (grep the class name and the CSS var), remove both the CSS alias and the matching Tailwind entry.

CSS custom properties:

- `--surface-elevated` (use `--surface`)
- `--surface-muted` (use `--surface-2`)
- `--surface-sunken` (use `--surface-3`)
- `--border` (use `--line`)
- `--border-subtle` (use `--line`)
- `--border-strong` (use `--line-strong`)
- `--text` (use `--fg`)
- `--text-secondary` (use `--fg-muted`)
- `--text-muted` (use `--fg-muted`)
- `--text-faint` (use `--fg-faint`)
- `--primary-hover` (use `--primary`)
- `--primary-foreground` (use `--primary-fg`)
- `--primary-subtle` (use `--surface-2`)
- `--success-bg` (use `--success-soft`)
- `--success-border` (use `--line`)
- `--warning-bg` (use `--warning-soft`)
- `--warning-border` (use `--line`)
- `--danger-bg` (use `--danger-soft`)
- `--danger-border` (use `--line`)
- `--info-bg` (use `--info-soft`)
- `--info-border` (use `--line`)
- `--shadow-sm` (use `--shadow-card`)
- `--shadow-md` (use `--shadow-card`)
- `--shadow-lg` (use `--shadow-overlay`)
- `--shadow-xl` (use `--shadow-overlay`)
- `--background`, `--foreground`, `--card`, `--card-foreground`, `--secondary`, `--secondary-foreground`, `--muted`, `--muted-foreground`, `--accent`, `--accent-foreground`, `--destructive`, `--destructive-foreground`, `--input`, `--radius` (shadcn-style aliases; remove when no shadcn-derived component depends on them)

Tailwind class aliases (in `tailwind.config.js`):

- `border`, `border-subtle`, `border-strong` (use `line`, `line-strong`)
- `text`, `text-secondary`, `text-muted`, `text-faint` (use `fg`, `fg-muted`, `fg-faint`)
- `surface-elevated`, `surface-muted`, `surface-sunken` (use `surface-2`, `surface-3`)
- `primary-hover`, `primary-foreground`, `primary-subtle` (use `primary-fg`, `surface-2`)
- `success-bg`, `success-border`, `warning-bg`, `warning-border`, `danger-bg`, `danger-border`, `info-bg`, `info-border` (use `*-soft`, `line`)

`.marketing-theme` in `globals.css` still re-declares both old and new names; trim the old names from it in the same cleanup pass.
