import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { sql } from "drizzle-orm";

import { assertDevDatabase } from "./dev-db-guard";
import { loadDatabaseEnvironment, resolveDatabaseEnvironment } from "./env";

const args = process.argv.slice(2);
const environment = resolveDatabaseEnvironment(args);

// Never auto-select the QA/E2E database. Local is the default; QA must be
// requested explicitly so a migration can never land on the wrong database.
loadDatabaseEnvironment(environment);

if (environment === "local" && existsSync(".env.e2e.local")) {
  console.warn(
    "KEPT_DB_ENV=local: .env.e2e.local is present but NOT loaded. " +
      "Set KEPT_DB_ENV=e2e to migrate the QA database.",
  );
}

assertDevDatabase();

const matchedFile = args.find((arg) => !arg.startsWith("--"));
if (!matchedFile) {
  throw new Error(
    "Usage: tsx scripts/apply-migration.ts <migration-file.sql> [--env=local|e2e]",
  );
}
const file: string = matchedFile;

const connectionString =
  process.env.DATABASE_URL_OWNER ??
  process.env.DATABASE_URL_UNPOOLED ??
  process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error(
    "DATABASE_URL_OWNER, DATABASE_URL_UNPOOLED or DATABASE_URL is required for migrations",
  );
}

const targetHost = (() => {
  try {
    return new URL(connectionString).hostname;
  } catch {
    return "unknown";
  }
})();
console.log(`Environment: ${environment}`);
console.log(`Target database host: ${targetHost}`);

const client = postgres(connectionString, { prepare: false, max: 1, ssl: "require" });
const db = drizzle(client);

function migrationId(filename: string): string {
  const base = filename.split(/[\\/]/).pop() ?? filename;
  const match = base.match(/^(\d+)/);
  return match ? match[1] : base;
}

async function main() {
  const id = migrationId(file);
  const content = readFileSync(join(process.cwd(), file), "utf-8");
  const statements = content
    .split("--> statement-breakpoint")
    .map((s) => s.trim())
    .filter((s) => s.length > 0);

  await db.execute(
    sql`create table if not exists kept_schema_migrations (
      id text primary key,
      applied_at timestamptz not null default now()
    )`,
  );

  const already = await db.execute(
    sql`select id from kept_schema_migrations where id = ${id} limit 1`,
  );
  if (already.length > 0) {
    console.log(`Migration ${id} already recorded; nothing to do.`);
    await client.end();
    return;
  }

  console.log(`Applying ${file} (${statements.length} statements)...`);

  for (const statement of statements) {
    try {
      await db.execute(sql.raw(statement));
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      if (
        message.includes("already exists") ||
        message.includes("duplicate") ||
        message.includes("does not exist")
      ) {
        console.warn(`  Skipped (already applied): ${statement.slice(0, 60)}...`);
      } else {
        throw err;
      }
    }
  }

  await db.execute(
    sql`insert into kept_schema_migrations (id) values (${id})`,
  );
  console.log(`Recorded migration ${id}. Done.`);
  await client.end();
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("Migration failed:", err);
    process.exit(1);
  });
