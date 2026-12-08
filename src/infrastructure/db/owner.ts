import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

let client: ReturnType<typeof postgres> | null = null;
let dbInstance: ReturnType<typeof drizzle<typeof schema>> | null = null;

export function getOwnerDb() {
  if (!dbInstance) {
    const connectionString = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
    if (!connectionString) {
      throw new Error("DATABASE_URL is not set");
    }
    client = postgres(connectionString, {
      prepare: false,
      ssl: "require",
      idle_timeout: 20,
      max_lifetime: 60 * 30,
      connect_timeout: 10,
      max: 10,
    });
    dbInstance = drizzle(client, { schema });
  }
  return dbInstance;
}
