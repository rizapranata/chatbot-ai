import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { parseEnvironment, requireDevelopmentDatabase } from "../src/config/env";
import { createDatabase } from "../src/server/db/connection";
import { verifyDatabase } from "../src/server/db/readiness";
import { fixtureIds as ids } from "../fixtures/development/foundation";

// Intentionally fail (not silently skip) if the dedicated disposable DB is absent.
const env = parseEnvironment(process.env);
requireDevelopmentDatabase(env);
if (!new URL(env.DATABASE_URL).pathname.startsWith("/flubot_test")) throw new Error("Integration suite requires a fresh flubot_test database.");
const database = createDatabase(env);
const command = (script: string, overrides = {}) => execFileSync(process.execPath, ["--import", "tsx", `scripts/${script}.ts`], {
  env: { ...process.env, ...overrides }, stdio: "pipe", timeout: 20000,
});
beforeAll(async () => {
  const tables = await database.pool.query("SELECT tablename FROM pg_tables WHERE schemaname = 'public'");
  if (tables.rowCount) throw new Error("Integration suite refuses a nonempty database. Use a new disposable database.");
  command("migrate");
});
afterAll(async () => { await database.pool.end(); });

describe("PostgreSQL foundation", () => {
  it("migrates an empty database, replays safely, and binds its environment", async () => {
    command("migrate");
    await expect(verifyDatabase(database, env)).resolves.toBeUndefined();
    await expect(verifyDatabase(database, { ...env, APP_MODE: "RESEARCH" })).rejects.toThrow();
    const rows = await database.pool.query("SELECT count(*)::int AS count FROM drizzle.__drizzle_migrations");
    expect(rows.rows[0].count).toBeGreaterThanOrEqual(1);
  });
  it("loads labeled fixtures idempotently and blocks research CLI mutations", async () => {
    command("fixtures"); command("fixtures");
    const rows = await database.pool.query("SELECT count(*)::int AS count, bool_and(is_fixture) AS labeled FROM accounts");
    expect(rows.rows[0]).toEqual({ count: 3, labeled: true });
    for (const script of ["fixtures", "migrate"]) {
      expect(() => command(script, { APP_MODE: "RESEARCH" })).toThrow();
    }
  });
  it("refuses readiness when the class learning schedule view is missing", async () => {
    const definition = (await database.pool.query("SELECT pg_get_viewdef('class_learning_configs'::regclass) AS sql")).rows[0].sql;
    await database.pool.query("DROP VIEW class_learning_configs");
    try { await expect(verifyDatabase(database, env)).rejects.toThrow("not ready"); }
    finally { await database.pool.query(`CREATE VIEW class_learning_configs AS ${definition}`); }
    await expect(verifyDatabase(database, env)).resolves.toBeUndefined();
  });
  it("enforces username, enrollment/run references, immutability of DRAFT-only status and session timestamps", async () => {
    await expect(database.pool.query("INSERT INTO accounts (username,role) VALUES ('fixture-student','STUDENT')")).rejects.toMatchObject({ code: "23505" });
    await expect(database.pool.query("INSERT INTO accounts (username,role) VALUES ('UPPERCASE','STUDENT')")).rejects.toMatchObject({ code: "23514" });
    await expect(database.pool.query("UPDATE research_runs SET status='ACTIVE' WHERE id=$1", [ids.run])).rejects.toMatchObject({ code: "23514" });
    await expect(database.pool.query("INSERT INTO enrollments(account_id,class_id,research_run_id,study_group) VALUES ($1,$2,$3,'CONTROL')", [ids.teacher, ids.classroom, randomUUID()])).rejects.toMatchObject({ code: "55000", constraint: "class_membership_locked" });
    await expect(database.pool.query("UPDATE participation_sessions SET ended_at=now() WHERE id=$1", [ids.session])).rejects.toMatchObject({ code: "23514" });
    await expect(database.pool.query("DELETE FROM accounts WHERE id=$1", [ids.student])).rejects.toMatchObject({ code: "23503" });
  });
  it("refuses fixture import into a database containing non-fixture accounts", async () => {
    const id = randomUUID();
    await database.pool.query("INSERT INTO accounts(id,username,role) VALUES ($1,'integration-sentinel','STUDENT')", [id]);
    try { expect(() => command("fixtures")).toThrow(); }
    finally { await database.pool.query("DELETE FROM accounts WHERE id=$1", [id]); }
  });
  it("handles refused connections within a bounded interval", async () => {
    const unavailable = createDatabase({ ...env, DATABASE_URL: "postgres://127.0.0.1:1/flubot_test", DB_CONNECT_TIMEOUT_MS: 300 });
    try { await expect(verifyDatabase(unavailable, env)).rejects.toThrow(); }
    finally { await unavailable.pool.end(); }
  });
});
