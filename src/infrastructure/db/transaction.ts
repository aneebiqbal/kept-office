import { getDb } from "@/infrastructure/db";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type * as schema from "@/infrastructure/db/schema";

type Db = PostgresJsDatabase<typeof schema>;
export type DbRunner = Db;
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

export async function runInTransaction<T>(
  fn: (tx: Tx) => Promise<T>,
): Promise<T> {
  const db = getDb();
  return db.transaction(fn);
}
