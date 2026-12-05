import { migrate } from "drizzle-orm/node-postgres/migrator";
import { createDatabase } from "../src/server/db/connection";
import { developmentEnvironment } from "./environment";

async function main() {
  const database = createDatabase(developmentEnvironment());
  try {
    const client = await database.pool.connect();
    try {
      await client.query("SELECT pg_advisory_lock(70418001)");
      const existing = await client.query(
        "SELECT to_regclass('public.database_environment') AS table_name",
      );
      if (existing.rows[0].table_name) {
        const marker = await client.query(
          "SELECT mode FROM database_environment WHERE id = 1",
        );
        if (marker.rows.length !== 1 || marker.rows[0].mode !== "DEVELOPMENT") {
          throw new Error("Database environment mismatch.");
        }
      } else {
        const tables = await client.query(
          "SELECT tablename FROM pg_tables WHERE schemaname = 'public'",
        );
        if (tables.rowCount !== 0)
          throw new Error("Initial migration requires an empty database.");
      }
      // Use the same connection holding the advisory lock.
      const { drizzle } = await import("drizzle-orm/node-postgres");
      await migrate(drizzle(client), { migrationsFolder: "./drizzle" });
      console.log("Development migrations applied.");
    } finally {
      await client.query("SELECT pg_advisory_unlock(70418001)").catch(() => {});
      client.release();
    }
  } finally {
    await database.pool.end();
  }
}
main().catch(() => {
  console.error(
    "Migration failed. Check local development configuration and database readiness.",
  );
  process.exitCode = 1;
});
