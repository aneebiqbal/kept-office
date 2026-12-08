import { config } from "dotenv";
import { readFileSync } from "node:fs";
import postgres from "postgres";
import { assertDevDatabase } from "./dev-db-guard";
async function main() {
  config({ path: ".env" });
  config({ path: ".env.local", override: true });
  const targetUrl =
    process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
  process.env.DATABASE_URL = targetUrl;
  assertDevDatabase();
  const client = postgres(targetUrl!, { max: 1, prepare: false });
  try {
    await client.begin(async (tx) => {
      await tx`SELECT pg_advisory_xact_lock(190019)`;
      await tx`CREATE TABLE IF NOT EXISTS kept_billing_migrations (id text PRIMARY KEY)`;
      for (const [id, file] of [
        ["019", "019_organization_billing.sql"],
        ["020", "020_trial_payment_policy.sql"],
      ]) {
        const applied =
          await tx`SELECT id FROM kept_billing_migrations WHERE id=${id}`;
        if (!applied.length) {
          await tx.unsafe(readFileSync(`drizzle/${file}`, "utf8"));
          await tx`INSERT INTO kept_billing_migrations VALUES (${id})`;
        }
      }
    });
  } finally {
    await client.end();
  }
}
void main().catch((error: unknown) => {
  const code = (error as { code?: string }).code;
  console.error(
    code
      ? `Database setup failed (${code}); credentials omitted.`
      : error instanceof Error
        ? error.message
        : "Database setup failed",
  );
  process.exitCode = 1;
});
