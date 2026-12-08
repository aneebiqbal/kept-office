/**
 * Shared guard for every destructive / schema-changing script.
 *
 * Call this BEFORE opening any database connection. It refuses to run unless
 * every one of these holds:
 *   1. ALLOW_DEV_DB === "1"
 *   2. DEV_DB_HOST is set AND matches the host of a configured connection
 *      (`DATABASE_URL_UNPOOLED`, `DATABASE_URL`, or `DATABASE_URL_APP`, with
 *      the Neon pooler endpoint canonicalised to its direct endpoint), or the
 *      host is a local address (localhost / 127.0.0.1 / ::1). Never matches a
 *      wildcard such as *.neon.tech, so a production Neon host is never
 *      allowed by accident.
 *   3. NODE_ENV is not "production".
 *   4. VERCEL_ENV is not "production" or "preview".
 *
 * Exits with a non-zero code and a clear message on refusal. The refusal
 * happens before any driver is imported or connection opened.
 */

const LOCAL_HOSTS = ["localhost", "127.0.0.1", "::1"];

/** Neon's pooler hostname is an alias for the direct endpoint's host. */
function canonicalHost(hostname: string): string {
  return hostname.toLowerCase().replace("-pooler.", ".");
}

/** Hosts of every configured connection, canonicalised for comparison. */
function getDatabaseHosts(): string[] {
  const urls = [
    process.env.DATABASE_URL_OWNER,
    process.env.DATABASE_URL_UNPOOLED,
    process.env.DATABASE_URL,
    process.env.DATABASE_URL_APP,
  ];
  const hosts = new Set<string>();
  for (const cs of urls) {
    if (!cs) continue;
    try {
      hosts.add(canonicalHost(new URL(cs).hostname));
    } catch {
      // Ignore malformed optional URLs; the connection will fail loudly later.
    }
  }
  return [...hosts];
}

export function assertDevDatabase(): void {
  const failures: string[] = [];

  if (process.env.ALLOW_DEV_DB !== "1") {
    failures.push("ALLOW_DEV_DB is not set to '1'");
  }

  if (process.env.NODE_ENV === "production") {
    failures.push("NODE_ENV is 'production'");
  }

  const vercelEnv = process.env.VERCEL_ENV;
  if (vercelEnv === "production" || vercelEnv === "preview") {
    failures.push(`VERCEL_ENV is '${vercelEnv}'`);
  }

  const devHost = canonicalHost(
    process.env.DEV_DB_HOST?.toLowerCase().trim() ?? "",
  );
  if (!process.env.DEV_DB_HOST?.trim()) {
    failures.push("DEV_DB_HOST is not set");
  } else {
    const dbHosts = getDatabaseHosts();
    const hostMatches =
      dbHosts.includes(devHost) ||
      LOCAL_HOSTS.includes(devHost);
    if (!hostMatches) {
      failures.push(
        `DEV_DB_HOST ('${process.env.DEV_DB_HOST}') does not match a configured database host (${dbHosts.join(", ") || "?"})`,
      );
    }
  }

  if (failures.length > 0) {
    console.error("Refusing to run a destructive database script:");
    for (const f of failures) console.error(`  - ${f}`);
    console.error("This script only runs against a development database.");
    process.exit(1);
  }
}
