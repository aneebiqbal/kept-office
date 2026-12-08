import { existsSync, readFileSync } from "node:fs";
import { parse } from "dotenv";

export type DatabaseEnvironment = "local" | "e2e";

/**
 * Resolve the target database environment explicitly.
 *
 * `--env=local|e2e` wins, then KEPT_DB_ENV, then KEPT_MIGRATION_ENV. The
 * default is local. `.env.e2e.local` is only loaded for `e2e`, so a migration
 * or setup can never silently target the QA database.
 */
export function resolveDatabaseEnvironment(argv: string[]): DatabaseEnvironment {
  const flag = argv.find((arg) => arg === "--env" || arg.startsWith("--env="));
  if (flag === "--env") {
    throw new Error("Use --env=local or --env=e2e (or set KEPT_DB_ENV).");
  }

  const raw = flag?.startsWith("--env=")
    ? flag.slice("--env=".length)
    : (process.env.KEPT_DB_ENV ?? process.env.KEPT_MIGRATION_ENV);

  const value = (raw ?? "local").trim().toLowerCase();
  if (value === "local" || value === "dev") return "local";
  if (value === "e2e" || value === "qa") return "e2e";
  throw new Error(`Invalid environment "${raw ?? ""}". Use "local" or "e2e".`);
}

/**
 * Load .env files with explicit precedence:
 *   existing process environment > .env.e2e.local > .env.local > .env
 * A value already present in the process environment (for example
 * ALLOW_DEV_DB=1 set by the operator) is never overwritten.
 */
export function loadDatabaseEnvironment(environment: DatabaseEnvironment): void {
  const files = environment === "e2e"
    ? [".env", ".env.local", ".env.e2e.local"]
    : [".env", ".env.local"];

  const merged: Record<string, string> = {};
  for (const file of files) {
    if (!existsSync(file)) continue;
    Object.assign(merged, parse(readFileSync(file, "utf8")));
  }
  for (const [key, value] of Object.entries(merged)) {
    if (process.env[key] === undefined) process.env[key] = value;
  }
}
