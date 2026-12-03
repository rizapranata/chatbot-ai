import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import type { Environment } from "../../config/env";
import * as schema from "./schema";

export function createDatabase(env: Environment) {
  const pool = new Pool({
    connectionString: env.DATABASE_URL,
    max: env.DB_POOL_MAX,
    connectionTimeoutMillis: env.DB_CONNECT_TIMEOUT_MS,
    idleTimeoutMillis: 10000,
    statement_timeout: 3000,
    query_timeout: 4000,
    application_name: "flubot",
  });
  // Idle client errors must not crash Node or log connection details.
  pool.on("error", () =>
    console.error(JSON.stringify({ event: "database_pool_error" })),
  );
  return { pool, db: drizzle(pool, { schema }) };
}
export type Database = ReturnType<typeof createDatabase>;
