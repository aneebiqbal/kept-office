import { existsSync } from "node:fs";

import { assertDevDatabase } from "./dev-db-guard";
import { initializeFreshDatabase } from "./db-init";
import { loadDatabaseEnvironment, resolveDatabaseEnvironment } from "./env";

import postgres from "postgres";

// Load env so the guard can read the connection settings. Environment
// selection is explicit: local by default, QA/E2E only with --env=e2e.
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
    "DATABASE_URL_UNPOOLED or DATABASE_URL is required for schema initialisation",
  );
}

const client = postgres(connectionString, {
  prepare: false,
  max: 1,
  ssl: "require",
});

initializeFreshDatabase(client)
  .then(async ({ applied }) => {
    console.warn(`Database initialised. Applied: ${applied.join(", ")}`);
    await client.end();
    process.exit(0);
  })
  .catch(async (err) => {
    console.error("Database initialisation failed:", err);
    await client.end().catch(() => {});
    process.exit(1);
  });
