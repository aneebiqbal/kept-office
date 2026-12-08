import { orgContextStorage } from "./org-context";

/**
 * Arm RLS for the current request.
 *
 * ⚠️ WARNING: `enterWith` only persists until the current synchronous execution
 * ends. After the first `await`, the org context is LOST. This means calling
 * `setOrgContext(orgId)` followed by `await repo.getById(id)` will NOT have the
 * org context active when the query executes.
 *
 * Use `withOrgContext(orgId, async () => { ... })` instead, which correctly
 * preserves the org context across all await boundaries.
 *
 * @deprecated Use `withOrgContext` instead.
 */
export function setOrgContext(orgId: string): void {
  orgContextStorage.enterWith({ orgId });
}

export function clearOrgContext(): void {
  orgContextStorage.enterWith({ orgId: "" });
}

/**
 * Run `fn` with the given org context active.
 *
 * This is the correct way to set the org context for RLS. It uses
 * `AsyncLocalStorage.run()` which preserves the context across all `await`
 * boundaries within `fn`.
 */
export function withOrgContext<T>(orgId: string, fn: () => T | Promise<T>): T | Promise<T> {
  return orgContextStorage.run({ orgId }, fn);
}
