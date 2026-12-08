/** Fresh staging only: never resets, drops, copies or seeds an existing database. */
import { parse } from "dotenv";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import postgres from "postgres";
import { assertDevDatabase } from "./dev-db-guard";

async function main() {
  const local = parse(readFileSync(".env.local"));
  // A fresh checkout has no private legacy .env file. When present, retain
  // its endpoint as an additional protection against reusing the old database.
  const previous = existsSync(".env") ? parse(readFileSync(".env")) : {};
  const target = local.DATABASE_URL_UNPOOLED;
  if (!target)
    throw new Error("Set the staging direct connection in .env.local first");
  const direct = new URL(target),
    pooled = new URL(local.DATABASE_URL || target);
  const canonical = (h: string) => h.replace("-pooler.", ".");
  if (canonical(direct.hostname) !== canonical(pooled.hostname))
    throw new Error("Staging direct and pooled endpoints differ");
  if (
    previous.DATABASE_URL &&
    canonical(new URL(previous.DATABASE_URL).hostname) ===
      canonical(direct.hostname)
  )
    throw new Error(
      "Refusing to initialize the previously configured database",
    );
  if (local.DEV_DB_HOST !== direct.hostname)
    throw new Error(
      "DEV_DB_HOST must explicitly match the new staging direct endpoint",
    );
  Object.assign(process.env, {
    DATABASE_URL: target,
    ALLOW_DEV_DB: local.ALLOW_DEV_DB,
    DEV_DB_HOST: local.DEV_DB_HOST,
  });
  assertDevDatabase();
  const sql = postgres(target, {
    ssl: "require",
    prepare: false,
    max: 1,
    connect_timeout: 15,
  onnotice: () => {},
  });
  const role = "kept_staging_app";
  let appUrl = local.DATABASE_URL_APP;
  try {
    await sql.begin(async (tx) => {
      await tx`select pg_advisory_xact_lock(190020)`;
      const ledger =
        await tx`select to_regclass('public.kept_staging_setup') as relation`;
      if (!ledger[0].relation) {
        const tables =
          await tx`select tablename from pg_tables where schemaname='public'`;
        if (tables.length)
          throw new Error(
            "Staging is not empty. Review its schema instead of running fresh setup.",
          );
        for (const file of [
          "db/dev/0000_full_schema_baseline.sql",
          "db/dev/0001_local_security.sql",
          "drizzle/019_organization_billing.sql",
          "drizzle/020_trial_payment_policy.sql",
        ]) {
          const content = readFileSync(file, "utf8");
          for (const statement of content
            .split("--> statement-breakpoint")
            .map((s) => s.trim())
            .filter(Boolean))
            await tx.unsafe(statement);
          console.log(`Applied ${file}`);
        }
        await tx`create table kept_billing_migrations(id text primary key)`;
        await tx`insert into kept_billing_migrations values ('019'),('020')`;
        await tx`create table kept_staging_setup(id integer primary key,created_at timestamptz not null default now())`;
        await tx`insert into kept_staging_setup(id) values (1)`;
      } else
        console.log(
          "Staging schema is already initialized; preserving all data.",
        );
      const existing =
        await tx`select rolname,rolbypassrls,rolsuper from pg_roles where rolname=${role}`;
      if (!existing.length) {
        const password = randomBytes(32).toString("hex");
        // Fixed role identifier and a generated hex literal; no user-supplied SQL.
        await tx.unsafe(
          `CREATE ROLE kept_staging_app WITH LOGIN PASSWORD '${password}'`,
        );
        await tx`grant kept_app to kept_staging_app`;
        const app = new URL(pooled);
        app.username = role;
        app.password = password;
        appUrl = app.toString();
      } else {
        if (existing[0].rolbypassrls || existing[0].rolsuper)
          throw new Error(
            "Application role unexpectedly bypasses tenant security",
          );
        if (!appUrl || decodeURIComponent(new URL(appUrl).username) !== role)
          throw new Error(
            "Staging app role exists; preserve its DATABASE_URL_APP credential before retrying",
          );
      }
    });
    // Save generated credentials only to the user's git-ignored local environment.
    Object.assign(local, {
      DATABASE_URL_APP: appUrl!,
      DATABASE_URL_OWNER: target,
      APP_DATA_MODE: "postgres",
      AUTH_PROVIDER: "neon",
      NEXT_PUBLIC_AUTH_PROVIDER: "neon",
      NEXT_PUBLIC_NEON_AUTH_BASE_URL: local.NEON_AUTH_BASE_URL,
      AI_MOCK_MODE: "true",
      BILLING_PROVIDER: local.BILLING_PROVIDER || "mock",
    });
    writeFileSync(
      ".env.local",
      "# Kept staging only. Credentials stay local and are never printed.\n" +
        Object.entries(local)
          .map(([k, v]) => `${k}=${v}`)
          .join("\n") +
        "\n",
      { encoding: "utf8", mode: 0o600 },
    );
    console.log(
      "Staging initialized. Restricted app connection and server-only owner connection saved locally. No old database was contacted.",
    );
  } catch (error) {
    const code = (error as { code?: string }).code;
    console.error(
      code
        ? `Staging setup failed with database error ${code}; credentials omitted.`
        : error instanceof Error
          ? error.message
          : "Staging setup failed",
    );
    process.exitCode = 1;
  } finally {
    await sql.end();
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
