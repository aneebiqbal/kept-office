import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";
import { getOrgContextId } from "./org-context";

/**
 * The statement that arms RLS for the current transaction.
 * `true` = transaction-local: it cannot leak across pooled connections.
 */
const SET_ORG_CONTEXT = "select set_config('app.current_org_id', $1, true)";

/**
 * App connection string — resolved lazily so dotenv-based entrypoints
 * (tests, scripts) can populate the environment after module import.
 *
 * Only the restricted application credential is accepted. Falling back to
 * `DATABASE_URL_UNPOOLED`/`DATABASE_URL` would silently use the owner
 * (BYPASSRLS) connection and disable row-level security, so those fallbacks
 * are deliberately absent. Auth/billing use the separate owner connection
 * via `getAuthDb()`.
 */
function appConnectionString(): string {
  return process.env.DATABASE_URL_APP ?? "";
}

/** Owner connection (BYPASSRLS) — same lazy resolution. */
function ownerConnectionString(): string {
  return (
    process.env.DATABASE_URL_OWNER ??
    process.env.DATABASE_URL_UNPOOLED ??
    process.env.DATABASE_URL ??
    ""
  );
}

let client: ReturnType<typeof postgres> | null = null;
let ownerClient: ReturnType<typeof postgres> | null = null;
let dbInstance: ReturnType<typeof drizzle<typeof schema>> | null = null;
let ownerDbInstance: ReturnType<typeof drizzle<typeof schema>> | null = null;

type BaseClient = ReturnType<typeof postgres>;

/**
 * Wraps the pooled postgres client so every query and transaction runs
 * with the request's org id applied as a transaction-local RLS setting.
 *
 * Drizzle's postgres-js driver touches the client in exactly three ways:
 * `client.unsafe(q, p)` (optionally followed by `.values()`), and
 * `client.begin(cb)`. We intercept those; everything else forwards to the
 * base client. Without an active org context, calls pass through untouched.
 */
function createOrgScopedClient(base: BaseClient): BaseClient {
  const scopedUnsafe = (query: string, params: readonly unknown[] = []) => {
    const orgId = getOrgContextId();
    if (!orgId) return base.unsafe(query, params as never[]);

    let mode: "default" | "values" = "default";
    let promise: Promise<unknown> | null = null;
    const run = () => {
      promise ??= base.begin(async (tx) => {
        await tx.unsafe(SET_ORG_CONTEXT, [orgId]);
        const pending = tx.unsafe(query, params as never[]);
        return mode === "values" ? pending.values() : pending;
      });
      return promise;
    };

    // Emulates the postgres.js "pending" thenable for drizzle's usage
    // (`unsafe(q, p)` awaited directly, or `unsafe(q, p).values()`).
    const pending = {
      then: <T1, T2>(
        onFulfilled?: (value: unknown) => T1 | PromiseLike<T1>,
        onRejected?: (reason: unknown) => T2 | PromiseLike<T2>,
      ) => run().then(onFulfilled, onRejected),
      catch: (onRejected: (reason: unknown) => unknown) => run().catch(onRejected),
      finally: (onFinally: () => void) => run().finally(onFinally),
      values: () => {
        mode = "values";
        return pending;
      },
    };
    return pending;
  };

  const scopedBegin = (
    cb: (tx: never) => unknown,
    options?: unknown,
  ) => {
    const orgId = getOrgContextId();
    if (!orgId) return (base.begin as (...args: unknown[]) => unknown)(cb, options);
    return (base.begin as (...args: unknown[]) => unknown)(async (tx: never) => {
      await (tx as unknown as BaseClient).unsafe(SET_ORG_CONTEXT, [orgId]);
      return cb(tx);
    }, options);
  };

  return new Proxy(function () {} as unknown as BaseClient, {
    get(_target, prop, receiver) {
      if (prop === "unsafe") return scopedUnsafe;
      if (prop === "begin") return scopedBegin;
      const value = Reflect.get(base, prop, receiver);
      return typeof value === "function" ? value.bind(base) : value;
    },
  });
}

export function getDbClient() {
  const connectionString = appConnectionString();
  if (!connectionString) {
    throw new Error(
      "DATABASE_URL_APP is not set. The application requires the restricted, " +
        "non-owner database connection; refusing to fall back to an owner/BYPASSRLS credential.",
    );
  }
  if (!client) {
    client = postgres(connectionString, {
      prepare: false,
      ssl: "require",
      idle_timeout: 20,
      max_lifetime: 60 * 30,
      connect_timeout: 10,
        max: 10,
    });
  }
  return client;
}

export function getDb() {
  if (!dbInstance) {
    dbInstance = drizzle(createOrgScopedClient(getDbClient()), { schema });
  }
  return dbInstance;
}

/**
 * Get a database connection for auth lookups that bypasses RLS.
 * Uses the owner connection (with BYPASSRLS privilege). Intentionally
 * NOT org-scoped — auth resolves which org a session belongs to.
 */
export function getAuthDb() {
  if (!ownerDbInstance) {
    const connectionString = ownerConnectionString();
    if (!connectionString) {
      throw new Error("DATABASE_URL_OWNER is not set");
    }
    if (!ownerClient) {
      ownerClient = postgres(connectionString, {
        prepare: false,
        ssl: "require",
        idle_timeout: 20,
        max_lifetime: 60 * 30,
        connect_timeout: 10,
      max: 10,
      });
    }
    ownerDbInstance = drizzle(ownerClient, { schema });
  }
  return ownerDbInstance;
}

export { schema };
