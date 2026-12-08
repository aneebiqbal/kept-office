/** Drizzle wraps Postgres errors in `cause`; inspect only the billing relations. */
export function isBillingSchemaMissing(error: unknown): boolean {
  const visited = new Set<unknown>();
  let current = error;
  while (current && typeof current === "object" && !visited.has(current)) {
    visited.add(current);
    const entry = current as {
      code?: string;
      message?: string;
      cause?: unknown;
    };
    if (
      entry.code === "42P01" &&
      /\b(organization_billing|billing_events)\b/.test(entry.message ?? "")
    )
      return true;
    current = entry.cause;
  }
  return false;
}
