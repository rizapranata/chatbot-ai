// Disposable synthetic browser database only; never use application accounts here.
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { parseEnvironment, requireDevelopmentDatabase } from "../../src/config/env";
import { createDatabase } from "../../src/server/db/connection";
import { bootstrapAdmin } from "../../src/server/auth/bootstrap-admin";
const env = parseEnvironment(process.env);
requireDevelopmentDatabase(env);
if (!new URL(env.DATABASE_URL).pathname.startsWith("/flubot_test_")) throw Error("Test database required");
const db = createDatabase(env);
async function main() {
try {
  if ((await db.pool.query("SELECT 1 FROM pg_tables WHERE schemaname='public'")).rowCount) throw Error("Empty test database required");
  await migrate(db.db, { migrationsFolder: "drizzle" });
  await bootstrapAdmin(db, env, { AUTH_BASE_URL: process.env.AUTH_BASE_URL!, AUTH_SECRET: process.env.AUTH_SECRET! },
    { name: "Synthetic Admin", username: "synthetic-admin", password: "Synthetic-stage4-only-987!" });
} finally { await db.pool.end(); }

}
void main().catch(() => { console.error("Synthetic browser seed failed."); process.exitCode = 1; });
