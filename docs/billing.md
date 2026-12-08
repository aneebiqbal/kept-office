# Organization subscriptions

All work is local on `stripe-payment`, based on `ui-redesign`. No migration is run automatically, at install, or at build. No credentials or price/currency assumptions are included.

## Packages and pricing configuration

Starter includes 10 active members, Growth 30, Scale an integer capacity from 50 through 200 inclusive. 31–49 members require Scale at 50. Active members of every role count, including owners. Unexpired, unaccepted, unrevoked invitations reserve seats (case-insensitive email; invitations for active members do not consume additional seats). Deactivation frees capacity; reactivation requires capacity.

Create three Stripe recurring Prices with actual product-approved amounts and currency. Starter and Growth are flat package prices, quantity 1. Scale is a price **per seat**, billed at quantity 50–200. All three must use the same currency and recurring interval, per-unit licensed pricing, with no quantity transformation. Prices are selected exclusively from server configuration. Do not reuse an ID for different packages. Changes to IDs for already subscribed organizations require a migration/mapping plan; do not remove active Price IDs casually.

## Local setup without credentials

1. Install with `pnpm install`. The existing workspace policy can report ignored dependency build scripts; do not blanket-enable scripts. The installed SDK does not need a build script.
2. Use `APP_DATA_MODE=mock`, `AUTH_PROVIDER=mock`, `AI_MOCK_MODE=true`, `BILLING_PROVIDER=mock`, `BILLING_BASE_URL=http://localhost:3000`.
3. Run `pnpm dev`, sign in using the owner persona, open Settings → Manage billing. Local subscriptions and seat checks run in memory and reset with the process. Mock Checkout applies the plan immediately; the mock portal returns to the billing page and collects no payment. The real Stripe portal flow is tested using test-mode credentials below.

## Database setup and migration review

`drizzle/019_organization_billing.sql` is additive, creates billing and deduplication records, FORCE RLS, server-owner-only billing writes, membership enforcement triggers, and a new-organization trial initializer. Application reads are tenant-scoped. The existing server-only owner connection is required for Stripe lookup and updates and must actually have BYPASSRLS. Never expose it in public environment variables.

Existing organizations receive **no backfill and no new restrictions**. An absent billing record is grandfathered. Once an organization subscribes, it becomes subject to capacity and payment-status checks. Newly created organizations select Starter, Growth or Scale and receive a 14-day trial at that selected capacity, without a card. This preserves existing members and never deletes their data. Cancellation does not restore grandfathered access. Existing paid subscriptions are not imported automatically.

Fresh databases are built by `scripts/db-init.ts` (used by both `pnpm db:migrate` and `pnpm db:setup:dev`): the `db/dev/` schema + security baseline followed by the reviewed forward migrations `019`–`027`, each recorded in `kept_schema_migrations`. It refuses to run against a non-empty database. The historical files `0005`–`015` were never checked in and are not reconstructed.

```sh
# .env.local must satisfy scripts/dev-db-guard.ts:
# ALLOW_DEV_DB=1, DEV_DB_HOST=<exact approved dev host>, development only
pnpm db:setup:dev
```

For an existing database, apply billing only (repeat-safe, ledger-backed):

```sh
pnpm exec tsx scripts/apply-migration.ts drizzle/019_organization_billing.sql
pnpm exec tsx scripts/apply-migration.ts drizzle/020_trial_payment_policy.sql
```

`pnpm db:migrate:billing` remains available for the same purpose. Review production schema, function ownership, RLS roles, grants, lock impact, and existing functions that create members before any eventual production rollout. Production application is a separate reviewed operational task, not part of this implementation.

The embedded Postgres tests execute the actual SQL against minimal prerequisite tables without touching any database URL. The full development baseline, security setup, and billing migration were also applied to a disposable local Postgres 16 cluster. A real multi-connection test confirmed that ten concurrent member inserts admit exactly one for a single seat, and eight concurrent invitations admit exactly one for the remaining seat. Rehearse against the eventual deployment schema separately before rollout. Advisory transaction locks serialize billing, invitation reservations, acceptance, member insertion and reactivation. The database trigger catches repository writes, security-definer onboarding functions and direct insertion paths. Expired invitations release capacity without a scheduled job.

## Stripe test-mode setup (operator action required)

1. Create the three Prices described above in a Stripe sandbox/test account. Set `STRIPE_PRICE_STARTER`, `STRIPE_PRICE_GROWTH`, `STRIPE_PRICE_SCALE` to their `price_...` IDs. The approved prices are monthly PKR amounts listed below; configure separate sandbox and eventual live Price IDs.
2. Set `BILLING_PROVIDER=stripe`, `APP_DATA_MODE=postgres`, a real `AUTH_PROVIDER` (`neon` or `byteplus`), `STRIPE_SECRET_KEY=sk_test_...`, and `BILLING_BASE_URL` to the application origin. Use HTTPS in production. Stripe mode deliberately rejects mock authentication and mock data.
3. Configure the Customer Portal: enable payment-method updates, invoice history, and subscription cancellation **at period end**. Disable `subscription_update` (both price and quantity changes) so capacity checks cannot be bypassed. Set `STRIPE_PORTAL_CONFIGURATION=bpc_...`. The server validates this configuration when opening the portal. Use Kept's package controls for upgrades and downgrades.
4. Forward snapshot webhooks locally: `stripe listen --forward-to localhost:3000/api/webhooks/stripe`. Set `STRIPE_WEBHOOK_SECRET` to the CLI's `whsec_...` secret. For eventual hosted deployment create a snapshot webhook destination at `/api/webhooks/stripe` with API version **2026-09-30.endive**, matching Stripe Node **23.0.1** (using the installed Node runtime).
5. Subscribe to `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `customer.subscription.paused`, `customer.subscription.resumed`, `customer.subscription.pending_update_applied`, `customer.subscription.pending_update_expired`, `invoice.paid`, `invoice.payment_failed`, `invoice.payment_action_required`, `invoice.marked_uncollectible`, `invoice.voided`, `invoice.finalization_failed`. No public Stripe key is needed.
6. Exercise a test card subscription, 3DS, failed upgrade, renewal, payment recovery, end-of-period cancellation, duplicate delivery and delayed delivery. The success redirect does not grant seats: only canonical Stripe reconciliation does. Customer and subscription metadata must match the server's stored organization mapping. Unmapped Stripe customers are ignored, never auto-linked from browser inputs or webhook metadata alone.

## Subscription behavior and unresolved policy choices

Owners and CEOs already have `billing:manage`; existing authorization is preserved. Billing routes require an active provider-verified session, tenant matching, the billing permission, and same-origin POST. Real-auth identity comes from the provider, not the unsigned cookie's user object. Neon sign-in/sign-up preserve the exact signed `__Secure-neon-auth.session_token` cookie in the HttpOnly Kept session and send it to `/get-session` with the app origin and Neon proxy header. Legacy sessions without this signed cookie may need to sign in again. An unresolved session redirects to sign-in instead of silently showing a developer menu. BytePlus validates with `auth.getUser(token)`. Mock auth is accepted only in explicit mock mode.

Upgrades and allowed downgrades take effect immediately. Stripe computes proration with `always_invoice`; credits follow Stripe's invoice/credit-balance behavior and are not promised as cash refunds. `pending_if_incomplete` keeps the old subscription if payment is incomplete. When available, the hosted invoice handles payment or authentication; the portal supports payment-method repair. A pending upgrade does not grant extra seats. Package changes are blocked while the subscription is delinquent or cancellation is scheduled. Remove/revoke surplus memberships/invitations before downgrading. External dashboard changes below usage never delete members; they prevent further additions.

Cancellation remains active through the paid period. On `past_due`, `unpaid`, `paused`, `canceled`, `incomplete` or expired trial, **new additions have zero grace**. Existing organizations without the new policy flag retain application access. For newly opted-in organizations, workspace access requires an active subscription after the 14-day trial; data is preserved and billing recovery stays available. Successful renewal/recovery restores additions up to purchased capacity. The chosen policy is a 14-day trial followed by required payment for new organizations, with no collection grace after expiry. Tax handling, annual plans, and refund policy remain unresolved. Monthly PKR prices are approved as listed below. Tax calculation, discounts, metered usage, multiple subscription items and subscription schedules are outside this implementation.

## Reliability and operations

Webhooks verify the untouched request body using the SDK and timestamp tolerance. Each mapped customer is resolved server-side; reconciliation fetches the **current subscription while holding the organization lock**, rather than applying potentially stale event payloads. Successful state and event deduplication are committed together. Transient errors return 500 and remain retryable. Historical subscription IDs are ignored after a replacement. Keep deduplication records for the lifetime of the organization.

Checkout sessions are reused while open; a completed session waits for reconciliation; expired sessions get a new attempt. Customer creation, Checkout and package changes use idempotency keys. Stripe and Postgres cannot share a transaction: if a network failure or process crash occurs after a Stripe mutation, retry the same action and deliver/replay its webhook. Stripe retains idempotency keys for at least 24 hours; an unresolved customer-creation crash beyond that window requires operator reconciliation before another attempt. Set alerts for webhook 500s and long-pending Checkout; replay events from Stripe Workbench. A periodic reconciliation worker is not installed.

## Official references

- [Hosted Checkout subscriptions](https://docs.stripe.com/payments/checkout/build-subscriptions)
- [Webhook signatures, retries and ordering](https://docs.stripe.com/webhooks)
- [Pending subscription updates](https://docs.stripe.com/billing/subscriptions/pending-updates)
- [Portal configuration and flows](https://docs.stripe.com/customer-management/portal-deep-links)

No deployment, migration execution, Stripe account mutation or live database access is required for the local unit and embedded-database checks.

## Additional local verification

`src/tests/integration/billing-concurrency.test.ts` runs only with `RUN_INTEGRATION_TESTS=1` and an explicit `BILLING_TEST_DATABASE_URL` targeting loopback. Prepare a disposable database with the full dev baseline, security setup, and billing migration first. The test creates and removes only its own organization. It never falls back to the application database URL.

The built app is smoke-tested with mock providers: owner sign-in, all three package controls, subscription creation reflected after navigation, and rejection of invalid Scale capacity. Mock billing and repositories share process-global stores so Next.js API and page bundles observe the same local state. Mock stores are for a single development process; production Stripe mode uses Postgres.

## Missing migration on an existing database

If `/settings/billing` reports setup is incomplete, the configured database does not have migration 019. The page now displays setup information instead of a framework crash; mutations return 503 until the migration is applied. Running the app on localhost does **not** mean the configured database is local. Do not apply this migration to the existing remote database until it is explicitly confirmed as an approved development target. For local-only exploration use all mock providers, or prepare a separate disposable Postgres instance. Admins can manage Settings; billing remains limited to Owners and CEOs per the existing permission matrix.

## Isolated local role demo

For an isolated role demo, select mock data, auth, AI and billing in the git-ignored `.env.local` and blank remote database URLs and provider credentials without editing `.env`. The configured staging environment uses Neon and Stripe sandbox instead. Open `http://localhost:3000/login` and choose **Demo Admin** or **Demo CEO**. Admin can open Settings, manage members and invitations, but does not have billing permission. CEO can open Settings and billing, subscribe, and change packages. The additional personas are allowed only with mock authentication plus mock data; no remote records are created. Revoke pending invitations before downgrading below reserved capacity. Mock data resets when the server process restarts.

## New organizations: team capacity, trial, then payment

New onboarding asks for one package covering the entire organization, not separate subscriptions for each internal team: Starter 10, Growth 30, Scale an integer from 50 to 200. The chosen capacity applies during a 14-day trial with no card required. Invitations reserve seats. Trial selection never trusts browser-supplied prices, organization IDs, trial end dates or payment status.

On day 14, newly opted-in organizations must subscribe to continue. Protected pages redirect to `/billing-required`; direct workspace APIs return 402. Billing, sign-in, and Stripe webhooks remain available so an Owner or CEO can pay. Other members see a request to contact their billing administrator. Existing data is preserved. Existing organizations without the new policy flag keep their prior access behavior. Successful canonical subscription reconciliation restores access; a success-page redirect alone does not.

Opening Checkout during the free trial is optional and explicitly ends the free trial early: paid billing starts immediately. Otherwise subscribe after trial expiry. There is no automatic charge without Checkout consent. The page displays this before the subscription action. The mock-only **Simulate trial expiry** control is available for a new unpaid mock organization and never works in Stripe or Postgres mode.

Migration 020 updates only future organization initialization; it does not change existing billing records. `db:migrate:billing` now applies 019 and 020 transactionally and validates the exact selected database target. Do not run it on the remote database without separate approval.

For local onboarding, open `/login` and select **Demo New Founder**. Create a workspace and select its package, invite teammates, and open Settings > Manage billing. Simulate expiry, confirm that workspace pages and APIs are blocked, then subscribe with mock billing and confirm access returns.

## Entering Stripe configuration safely

Use `config/stripe-test.env.example` as a checklist. Put actual values directly into the git-ignored `.env.local`, never in a chat or tracked source. Select Stripe mode only when all prerequisites are ready. Required: a Stripe `sk_test_` or appropriately scoped `rk_test_` key, the CLI/webhook `whsec_` secret, three recurring `price_` IDs, and a `bpc_` portal configuration. Starter/Growth are package prices at quantity 1; Scale is per-seat. Use the approved monthly PKR amounts below in Stripe.

Real Stripe mode also needs verified Neon/BytePlus authentication and an approved development Postgres database with 019 and 020 applied. Set `APP_DATA_MODE=postgres`, `AUTH_PROVIDER=neon` (and matching public/auth settings), `BILLING_PROVIDER=stripe`, and the local billing origin. Local origins reject live Stripe keys. Forward webhooks using the documented CLI command. Restart the dev server after changing providers. `.env.local` overrides `.env`; copying keys only to `.env` will not override blank values in `.env.local`.

Run `pnpm billing:check` after editing configuration. It validates configuration without displaying secrets or contacting Stripe or a database. Selecting Demo New Founder starts an independent local onboarding demo on each sign-in.

## Fresh online staging setup

`pnpm db:setup:staging` initializes a newly created, empty staging database using the full checked-in dev baseline, RLS security, and billing migrations 019/020. It refuses the old `.env` database endpoint when that optional private file is present, mismatched pooled/direct endpoints, an unapproved hostname, or a non-empty database without its setup ledger. It never resets existing data or edits the managed `neon_auth` schema. It creates a restricted SQL application login with no RLS bypass; credentials are generated and saved only to `.env.local`. Auth/billing use the server-only owner connection. Re-running preserves schema and data.

Fresh sign-up/sign-in provision people directly through the trusted server connection rather than depending on historical `upsert_person`/`get_person_by_auth` functions absent from the repository. Organization creation attaches its owner and trial in one transaction. Authentication provider identity remains the source of truth; an email collision does not automatically link identities. The Neon application adapter uses the same provider-verified identity boundary as API routes.

## Configured PKR sandbox prices

The chosen sandbox test prices are monthly in PKR: Starter 3,000 for a 10-member package, Growth 7,500 for a 30-member package, and Scale 200 per purchased seat (minimum 50 seats = 10,000; maximum 200 = 40,000). These amounts are now approved pricing; the configured Stripe resources remain sandbox-only until an explicitly authorized live rollout. Dedicated Stripe sandbox products and a portal configuration use `integration=kept`, `environment=staging` metadata. Their IDs stay in `.env.local`.

Both restricted `rk_test_` keys and sandbox `sk_test_` keys are supported; local origins reject live keys. Run `pnpm billing:listen` in a second terminal while `pnpm dev` runs to forward signed sandbox webhook events to localhost. The helper passes the key through the process environment and redacts the signing secret from logs while saving it locally. Keep it running during Checkout and subscription testing. The webhook secret is for the CLI listener, not a future hosted webhook endpoint.

## Cancellation strategy and verification

Owners and CEOs use **Cancel subscription** on the billing page, review the consequences, then confirm in Stripe's hosted cancellation flow. Creating the portal session does not cancel a Stripe subscription. The server uses only the subscription/customer mapped to the authenticated organization, verifies both ownership records, and requires cancellation to be enabled at period end. Browser-supplied subscription IDs are rejected. Mock mode simulates scheduling only after its explicit review confirmation.

Cancellation is scheduled at the end of the paid period: there is no automatic refund and outstanding invoices remain payable. The current plan, member capacity, and access remain available until Stripe marks the subscription canceled. `customer.subscription.updated` synchronizes the scheduled cancellation; `customer.subscription.deleted` synchronizes its completion. Both boolean period-end and timestamp-based `cancel_at` representations are recognized. Returning from the portal also retrieves canonical status; return parameters never prove cancellation. The UI shows **Cancellation scheduled**, **Access until**, and **Canceled**, rather than a future renewal promise.

Once canceled, additions and invitation acceptance are blocked. New organizations under the trial/payment policy must resubscribe to use workspace features; billing recovery stays available. Historical organizations retain their grandfathered workspace policy. No members or data are deleted. A fully ended subscription requires a new Checkout; old delayed webhook events cannot restore it after replacement. Reversing a scheduled cancellation before its deadline is supported by Stripe (`cancel_at_period_end=false`) and synchronized by the same webhooks; Kept does not add a separate resume mutation in this iteration.

Tests cover hosted-flow ownership/configuration, scheduled/undone/final cancellation, duplicate and delayed delivery, capacity/access policy, preserved membership, and re-subscription. Lifecycle tests and mock browser checks avoid changing any existing subscription. Actual Stripe sandbox verification used a disposable labeled trial subscription with no payment method: the configured hosted cancellation flow, schedule, reversal, and final canceled canonical state all passed. The disposable customer was cleaned up; no existing organization records or subscriptions were changed. This verifies sandbox API behavior; automatic expiry of a paid month and the final hosted browser confirmation still need a staged end-to-end rehearsal before production.

## Purchased-plan UI and payment confirmation

The billing page highlights the current subscribed package and disables purchasing an unchanged plan or Scale quantity. Other actions are labeled upgrades, downgrades, or seat changes, and a review dialog explains immediate proration before submitting. The server also treats an unchanged paid package as a no-op, so a repeated request cannot generate another invoice. Paid package changes stay in Kept unless Stripe requires payment authentication on a hosted invoice.

After Checkout returns, the page refreshes status automatically for a bounded period. The success URL is only a UI hint, never proof of payment. The refresh action is authenticated, tenant-scoped and same-origin; it uses only the stored Checkout/subscription identifiers, validates customer/organization ownership, then reads canonical Stripe state. This can recover delayed webhook delivery without granting access from browser parameters. Webhooks remain the primary lifecycle synchronization mechanism. If confirmation is delayed, the UI offers a manual refresh and explicitly warns against paying twice.

## Keeping environment files separate

For this local staging setup, keep using the git-ignored `.env.local`; Next.js and the billing helpers load it over `.env`. Copying values into `.env` is unnecessary and will not override `.env.local`. The old `.env` is also used as a safety reference by the fresh-staging setup helper; leave it unchanged.

For a separate staging server, `config/stripe-test.env.example` lists the matched set to configure: all four database URLs, both Neon Auth URLs, provider selections, both application URLs, and all six Stripe settings. Transfer the actual values privately from `.env.local`, keep the restricted app and owner logins in their correct fields, and do not mix database/auth endpoints from different Neon projects. Update `BILLING_BASE_URL` and `NEXT_PUBLIC_SITE_URL` to the staging HTTPS origin, authorize that origin in Neon Auth, and use a webhook endpoint secret created for that server. A CLI listener secret is for local forwarding only. No publishable Stripe key is required by this hosted Checkout integration. Keep `ALLOW_DEV_DB` and `DEV_DB_HOST` as explicit local operator settings; they are not required by the running application. Do not run fresh setup again against an initialized database.

Actual `.env` and `.env.local` files stay outside Git. Example files intentionally contain no credentials. Run `pnpm billing:check` after configuring the environment; this validates names and value shapes without contacting Stripe or the database.

## Pull-request verification and independent databases

The PR workflow installs locked dependencies and runs lint, the complete unit/embedded-database suite, a mock-provider production build, and type checking. It uses Node 24 and the pinned pnpm version, no repository secrets, and no remote database. Embedded PGlite tests apply the checked-in schema and billing migrations in memory. No install/build/CI step applies migrations or seeds. Developer-only `.env.local` values are absent from a fresh checkout and must never be added to a PR. The documented Team Lead team-management permission is tested without changing runtime permissions or allowing billing administration.

Using a separate Neon staging project is supported configuration: the branch contains no dependency on its credentials or endpoint. Before a deployed staging preview can use that database, configure its matched environment variables privately, authorize the preview origin in Neon Auth, apply 019/020 only to an approved schema target if they are missing, and register its Stripe sandbox webhook. Creating or merging a PR does not perform these steps. Do not copy production data or run the fresh-database initializer against an existing database as part of a PR check. Production rollout remains a separate schema/auth/Stripe rehearsal; historical production migrations missing from this repository must still be reconciled before that rollout.
