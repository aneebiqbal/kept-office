# Neon organization invitation emails

Kept's existing **Settings → Members → Send Invite** button can use **Neon Auth's managed Better Auth Organization plugin**. Neon sends the invitation email. Kept retains its existing permissions, organization membership, custom roles, teams, activity records, and legacy invitation links. This change adds no member-limit rules and does not change billing.

## Configuration

No new Neon management API key is needed. Use the existing Auth endpoint for the same Neon branch as Kept's database. Never copy credentials into source control.

```dotenv
APP_DATA_MODE=postgres
AUTH_PROVIDER=neon
NEXT_PUBLIC_AUTH_PROVIDER=neon
NEON_AUTH_BASE_URL=https://YOUR-AUTH-ENDPOINT/neondb/auth
NEXT_PUBLIC_NEON_AUTH_BASE_URL=https://YOUR-AUTH-ENDPOINT/neondb/auth
NEXT_PUBLIC_SITE_URL=http://localhost:3000
EMAIL_PROVIDER=neon
NEON_INVITATION_EMAILS_ENABLED=true
```

Keep the existing restricted `DATABASE_URL_APP` and trusted server/owner database configuration. The owner connection performs narrowly scoped invitation operations; application users cannot access the link tables. Do not replace the app database role with the database owner.

In the **correct project's branch → Settings → Better Auth**, ensure Organizations and Send Invitation Email are configured for the intended environment. Neon documents Verify email at signup as an invitation-email prerequisite; review the branch's existing authentication settings before changing them. Keep the currently tested production settings unchanged during local verification. Kept does not implement passwordless email-code sign-in; Neon's email confirmation, when required, is handled inside the invitation page. Add the actual application origin to trusted domains. Local testing requires localhost to be allowed. Hosted testing requires the hosted application URL. Configure the application name as Kept. Local environment changes do not deploy code or change the hosted Kept application.

Neon's shared sender is `auth@mail.myneon.app`. Its shared service is intended for development/testing and has delivery/rate limitations; Neon recommends a custom email provider for production. This integration honors the choice to use Neon directly and has no alternate email adapter. An API success means Neon accepted the invitation, not that the recipient's inbox received it. See [Neon Organization plugin](https://neon.com/docs/auth/guides/plugins/organization) and [production checklist](https://neon.com/docs/auth/production-checklist).

## Authentication and verification

Recipients use the existing password login/signup pages and return to their invitation. There is no passwordless sign-in or separate authentication page. If Neon requires email confirmation, it appears inside the same invitation page: the recipient requests a confirmation code, enters it, and selects **Accept invitation**. This uses Neon’s shared email sender and requires no DNS or external SMTP credentials. It requires a valid session confirmed by Neon, the invited email, the emailed native invitation ID, and the matching organization/link records. Neon must confirm native acceptance before Kept grants membership. A provider rejection never grants local access, and Kept does not change a user's verification flag.

Neon's production authentication settings still apply. Neon requires **Verify email at signup** for managed organization invitation emails. If it withholds a session during signup, Kept shows a signup verification notice; this is separate from invitation acceptance with an already valid session. The shared sender supports signup verification by code, while verification links require a custom email provider. See [Neon email verification](https://neon.com/docs/auth/guides/email-verification) and [Better Auth invitation behavior](https://better-auth.com/docs/plugins/organization). No production Auth settings are changed by this local code change.

## Confirmed provider blocker

A real authenticated refresh against the configured Neon Auth service returned:

```text
operation: /organization/get-invitation
HTTP status: 403
code: EMAIL_VERIFICATION_REQUIRED_FOR_INVITATION
```

This confirms that this Neon deployment requires the recipient account's email to be verified before opening the invitation. It is not a missing Kept session or an unsupported request parameter. The configured service's public OpenAPI contract confirms `GET /organization/get-invitation?id=...` and `POST /organization/accept-invitation` with `{ invitationId }`.

The local flow now handles this requirement inline using the configured Neon Auth service's documented `/email-otp/send-verification-otp` with `type: "email-verification"` and `/email-otp/verify-email`. It never calls `/sign-in/email-otp`: email/password remains the login method. The server derives the email from the provider-validated current session, validates the pending Kept invitation and its recipient before sending anything, and never accepts a browser-supplied email, organization or role. Invalid, revoked, expired or foreign-project links cannot request confirmation.

After confirming the code, Kept rechecks the account and verification status through Neon, retains any legitimate refreshed provider session, and runs the original native acceptance and transactional Kept join. No direct verification flag changes are made in the database. If confirmation succeeds but acceptance later needs retrying, the verified session is preserved and the UI returns to the normal acceptance button, without consuming the same code again.

For local testing, keep `EMAIL_PROVIDER=neon`, use the matching production Auth/database connection already configured, and leave Neon's shared email provider selected. An unverified signed-in recipient uses **Send confirmation code → Accept invitation** on the existing invitation page; already verified recipients go straight to **Accept invitation**. Agents must not send test emails or modify production settings/data without specific authorization. A user testing their own invitation performs the email/confirmation actions directly. Neon's shared sender quotas and delivery behavior still apply.

Verification links remain an optional future alternative requiring a custom email provider; they are not used by this Neon-only local flow. No external email-provider account, DNS records, social sign-in, paid plan or new environment variable is required for the inline confirmation. If Neon itself disables or refuses its verification API, report that provider error instead of granting membership.

Kept now logs only the operation name, HTTP status and an allowlisted provider code. It never logs the query string, invitation ID, user email, token, cookie or provider body. Unknown codes are recorded as `UNRECOGNIZED_PROVIDER_ERROR`. The API preserves safe codes, and the invitation page requests sign-in only for an expired/missing session or a recipient-email mismatch. Verification and other permission refusals do not send users into a sign-in loop.

The original real refusal was captured. The recipient subsequently confirmed receipt of the Neon confirmation email and reported **Joined the organization** after the completion fix. A read-only database check confirmed both native and Kept invitation states were `accepted`, the Kept organization/role matched the invitation, and the Native and Kept member identities matched. This verifies real local completion and recovery of the previously partially completed acceptance. It does not mean the hosted application has been deployed. Automated acceptance tests use simulated provider responses, while database tests use embedded PostgreSQL. These do not establish that an unverified production account can accept.

## Accepted-invitation completion

Real local testing exposed a second failure after confirmation: Neon had accepted the invitation, but Kept still had its local link in `sent` state. The recipient `get-invitation` API only returns pending invitations; calling it after a successful native acceptance gives HTTP 400. The prior mock incorrectly returned accepted invitations from this endpoint and concealed the bug.

Kept now confirms accepted state with a **read-only** query of `neon_auth.invitation` joined to the provider-authenticated user's membership in `neon_auth.member`. It requires the native invitation's status to be `accepted`, plus that user's native membership. Normal original checks still bind the native record to the Kept organization, sender, recipient, role, Auth endpoint and live invitation. This read is used after a successful native accept call and when retrying a native acceptance whose Kept transaction did not finish. It never writes to managed tables and never treats a failed accept or mere email match as accepted membership.

The trusted server connection must target the same Neon branch/primary database as the Auth endpoint and be allowed to read those managed tables. No new migration or database grant is required in the current setup. Embedded tests use the UUID column types from the live managed schema and model the public lookup as pending-only. Missing native membership, rejected native acceptance, revoked/expired links and mismatched organizations never grant Kept access.

## Signup session requirement

The inline confirmation is for recipients who have signed in through the existing password flow. If a different Neon authentication configuration withholds sessions until signup verification, that existing signup verification must complete before a signed-in invitation can be confirmed. This patch does not add public account-verification endpoints or weaken that provider configuration. Do not change production signup settings solely to bypass verification; use a separately reviewed rollout for a stricter signup configuration. The actual current local account flow and its invitation completion were verified above.

## Database rollout

Apply only `drizzle/022_neon_organization_invitations.sql` through a reviewed owner connection, inside one transaction with `lock_timeout = '3s'` and `statement_timeout = '30s'`. Do not run the historical baseline/setup runner against production. New production migration approval is required separately from previous billing/QA approvals.

The migration adds two application-owned tables, a lookup index, foreign keys and forced row security; it revokes direct access from PUBLIC and kept_app. It does not alter `neon_auth`, existing people, teams, organizations, invitations, roles, or billing triggers. It does not grant users access to any organization. It is repeatable. Normal database backup/review procedures still apply, and brief catalog/reference locks are possible; the lock timeout makes a busy migration fail rather than wait indefinitely.

Apply the migration before selecting `EMAIL_PROVIDER=neon`; then restart the local server. Complete Neon configuration before enabling real invitations. Preserve the link tables and callback routes so outstanding invitations remain usable. Previously issued token-based links continue working; new real invitations use Neon only.

## Invitation flow

1. The admin opens **Settings → Members**, enters the recipient email and role, and selects **Send Invite**. Kept checks the authenticated admin and existing invitation permission; it does not require separate sender-email verification.
2. Older sessions may need a normal sign-out/sign-in once to supply the signed Neon session cookie.
3. An existing authorized Kept administrator sends the first invitation. Kept creates/reuses a corresponding native Neon organization and saves the mapping. It does not replace Kept's organization ID or change the active native organization.
4. Other existing Kept administrators use **Enable invitations**, sent by an already connected native administrator. This grants native invitation access to that existing account; it does not create another Kept member or change its Kept role. If an existing native member needs admin access, the authorized action promotes only their native role.
5. New invitees open `/auth/accept-invitation?invitationId=...`, sign in or create an account through Kept’s existing password login/signup pages using the invited email, review the organization/role, and explicitly accept. A missing or older session is shown as a normal sign-in step; invalid or mismatched invitations still show their error. Kept then joins them to the correct organization/team with the original Kept role. Neon supports owner/admin/member; Kept's team_lead/developer/qa roles remain in Kept.

An existing account already assigned to a different workspace is rejected. This does not implement account transfers or multi-workspace switching. A disabled account cannot join. Native membership alone never grants Kept access.

## Retry and failure behavior

- Sending reserves a Kept invitation before contacting Neon. Organization locks prevent concurrent application sends from producing duplicate emails. Retries reconcile an existing native invitation with the stored tenant, recipient, sender, role and Auth endpoint. Definite failures release the pending local reservation; uncertain failures retain it for safe retry. A different administrator must not replace the original sender during an uncertain send.
- Acceptance checks the provider-verified session, invited email, native invitation, mapping, original local invite, expiry/revocation, target role and team. Local acceptance is transactional. If native acceptance succeeds before a local transaction fails, retry completes the local join while the invitation remains valid. Repeated completed acceptance does not add another member or activity event.
- Revoke blocks Kept access first. If native cancellation fails, Kept reports that cancellation could not be confirmed. A stale email cannot bypass local revocation.
- There is no background reconciliation worker. A native organization/invitation created immediately before a network/commit failure is recovered on retry. Native-only membership left by an expired or revoked partially completed join may require operator reconciliation. Do not delete existing members automatically.
- Neon applies its own organization and email quotas. This patch does not add capacity enforcement; existing database rules remain in effect. It cannot guarantee email delivery or remove provider-imposed limits.
- Changes here are local until separately deployed. Updating Neon settings alone does not update the hosted Kept application. If signup verification is enabled or tightened, review the signup-session requirement above and deploy the corresponding signup support before relying on new hosted accounts. Do not change production authentication settings as part of a local code rollout.

## Verification

Unit tests cover permissions, tenant/recipient isolation, malformed inputs, verified sessions, origin checks, native API payloads, duplicate/concurrent requests, ambiguous failures, revocation and acceptance retries. Embedded PostgreSQL tests apply the baseline plus migration 022 twice, verify restricted table access, preserve legacy data, exercise real SQL acceptance and transaction rollback. They do not use the configured production database or send real email.

For the final manual check, use a recipient you control and an authorized admin: send from Members, confirm a Neon-sent message, open its exact callback, sign in as the recipient, accept, confirm the expected Kept role/team, and try a revoked/expired link. Native invitation delivery requires a real provider session and is intentionally unavailable with mock users. Legacy mock mode remains available without Neon configuration.

## Google sign-in

Google sign-in remains available through Neon on login/signup. The app uses Neon's `/sign-in/social` API and the middleware browser challenge/session verifier exchange, then stores the provider-confirmed identity and signed cookie in the existing Kept session. It never accepts email, user ID or session token claims from callback URL parameters. The invitation destination is preserved through login. Enable Google in the correct Neon Auth branch and allow the application's origin. Shared Google credentials support local testing; no new application API key or custom email provider is needed. Production OAuth credentials remain an operator configuration task. Actual Google account interaction must be completed by the user; simulated callback tests do not prove a completed real OAuth sign-in.
