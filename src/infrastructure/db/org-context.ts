import { AsyncLocalStorage } from "node:async_hooks";

/**
 * Request-scoped organization context for Postgres RLS.
 *
 * The app connection pool shares connections across requests, so a
 * session-level `set_config('app.current_org_id', ...)` on one pooled
 * connection is invisible to queries that land on other connections.
 * Instead, the org id is stored per-request here, and the scoped client
 * wrapper (see db/index.ts) applies it as a transaction-local setting on
 * every query/transaction — so RLS sees the right org no matter which
 * pooled connection executes the statement.
 */
export const orgContextStorage = new AsyncLocalStorage<{ orgId: string }>();

/** Run `fn` with the given org context active (explicit wrapping). */
export function runWithOrgContext<T>(orgId: string, fn: () => T): T {
  return orgContextStorage.run({ orgId }, fn);
}

/** Active org id for the current async context, if any. */
export function getOrgContextId(): string | undefined {
  return orgContextStorage.getStore()?.orgId || undefined;
}
