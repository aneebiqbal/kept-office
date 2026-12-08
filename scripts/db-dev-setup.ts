/**
 * Dev-only schema setup. Delegates to the same authoritative fresh-database
 * initialiser as `db:migrate`, so local and QA databases are built identically.
 *
 * Guarded by `assertDevDatabase`, which refuses unless ALLOW_DEV_DB=1 and the
 * database host is explicitly approved. Never runs in CI or production.
 */
import { existsSync } from "node:fs";

import { assertDevDatabase } from "./dev-db-guard";
import { initializeFreshDatabase } from "./db-init";
import { loadDatabaseEnvironment, resolveDatabaseEnvironment } from "./env";

import postgres from "postgres";

// Explicit environment selection: local by default, QA/E2E only with
// --env=e2e / KEPT_DB_ENV=e2e.
const environment = resolveDatabaseEnvironment(process.argv);
loadDatabaseEnvironment(environment);
if (environment === "local" && existsSync(".env.e2e.local")) {
  console.warn(
    "KEPT_DB_ENV=local: .env.e2e.local is present but NOT loaded. " +
      "Set KEPT_DB_ENV=e2e to target the QA database.",
  );
}

assertDevDatabase();

const connectionString =
  process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error(
    "DATABASE_URL_UNPOOLED or DATABASE_URL is required for setup",
  );
}

const client = postgres(connectionString, {
  prepare: false,
  max: 1,
  ssl: "require",
});

initializeFreshDatabase(client)
  .then(async ({ applied }) => {
    console.warn(`Dev database initialised. Applied: ${applied.join(", ")}`);
    await client.end();
    process.exit(0);
  })
  .catch(async (err) => {
    console.error("Dev database setup failed:", err);
    await client.end().catch(() => {});
    process.exit(1);
  });
