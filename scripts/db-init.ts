import { readFileSync } from "node:fs";
import type postgres from "postgres";

type SqlRunner = { unsafe(query: string): Promise<unknown> };

/**
 * Authoritative fresh-database initialisation.
 *
 * A fresh database is built from the checked-in schema/security baseline in
 * `db/dev/`, then the reviewed forward migrations are applied and recorded in
 * a ledger. Existing databases are never touched by this path: if the ledger
 * has entries or the database already contains tables, initialisation refuses
 * to run. Existing databases advance with `scripts/apply-migration.ts`.
 */

export const BASELINE_FILES = [
  "db/dev/0000_full_schema_baseline.sql",
  "db/dev/0001_local_security.sql",
] as const;

/**
 * Forward migrations for existing databases. Fresh initialisation applies
 * them after the baseline so a new database matches the current schema.
 */
export const FORWARD_MIGRATIONS = [
  "drizzle/019_organization_billing.sql",
  "drizzle/020_trial_payment_policy.sql",
  "drizzle/021_qa_reason_not_started.sql",
  "drizzle/022_neon_organization_invitations.sql",
  "drizzle/023_search_vectors.sql",
  "drizzle/024_secure_get_auth_user.sql",
  "drizzle/025_client_communication_and_reply_lifecycle.sql",
  "drizzle/026_import_target_project.sql",
  "drizzle/027_import_target_project_no_delete.sql",
  "drizzle/028_organization_ai_providers.sql",
  "drizzle/029_ai_runs_telemetry.sql",
  "drizzle/030_github_knowledge.sql",
] as const;

export const LEDGER_TABLE = "kept_schema_migrations";

/** Stable migration id from a path: `drizzle/019_organization_billing.sql` -> `019`. */
export function migrationId(file: string): string {
  const base = file.split(/[\\/]/).pop() ?? file;
  const match = base.match(/^(\d+)/);
  return match ? match[1] : base;
}

export async function applySqlFile(
  sql: SqlRunner,
  file: string,
): Promise<void> {
  const content = readFileSync(file, "utf8");
  const statements = content
    .split("--> statement-breakpoint")
    .map((statement) => statement.trim())
    .filter((statement) => statement.length > 0);

  for (const statement of statements) {
    await sql.unsafe(statement);
  }
}

/**
 * Initialise an empty database. Refuses if the database is non-empty or
 * already recorded in the ledger. Runs in one transaction under an advisory
 * lock so concurrent initialisation cannot double-apply.
 */
export async function initializeFreshDatabase(
  sql: postgres.Sql,
): Promise<{ applied: string[] }> {
  return sql.begin(async (tx) => {
    await tx`SELECT pg_advisory_xact_lock(190030)`;

    const tables = await tx`
      select tablename from pg_tables where schemaname = 'public'`;
    if (tables.length > 0) {
      throw new Error(
        "Database is not empty. Fresh initialisation never runs against an existing database; " +
          "apply forward migrations with scripts/apply-migration.ts instead.",
      );
    }

    await tx`
      create table ${tx(LEDGER_TABLE)} (
        id text primary key,
        applied_at timestamptz not null default now()
      )`;

    const applied: string[] = [];
    const record = async (id: string) => {
      await tx`insert into ${tx(LEDGER_TABLE)} (id) values (${id})`;
      applied.push(id);
    };

    for (const file of BASELINE_FILES) {
      await applySqlFile(tx, file);
      await record(migrationId(file));
    }

    for (const file of FORWARD_MIGRATIONS) {
      await applySqlFile(tx, file);
      await record(migrationId(file));
    }

    return { applied };
  });
}
