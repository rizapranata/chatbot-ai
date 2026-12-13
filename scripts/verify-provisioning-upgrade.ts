// Synthetic upgrade verification; refuses a nonempty or non-test database.
import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, writeFile, copyFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { createDatabase } from "../src/server/db/connection";
import { developmentEnvironment } from "./environment";
import { verifyDatabase } from "../src/server/db/readiness";

async function main() {
  const env = developmentEnvironment();
  assert.match(new URL(env.DATABASE_URL).pathname, /^\/flubot_test_/);
  const db = createDatabase(env), dir = await mkdtemp(join(tmpdir(), "flubot-provision-upgrade-"));
  try {
    assert.equal((await db.pool.query("SELECT tablename FROM pg_tables WHERE schemaname='public'")).rowCount, 0);
    const journal = JSON.parse(await readFile("drizzle/meta/_journal.json", "utf8"));
    journal.entries = journal.entries.filter((e: {idx: number}) => e.idx <= 10);
    await mkdir(join(dir, "meta"));
    await writeFile(join(dir, "meta/_journal.json"), JSON.stringify(journal));
    for (const entry of journal.entries) await copyFile(`drizzle/${entry.tag}.sql`, join(dir, `${entry.tag}.sql`));
    await migrate(db.db, { migrationsFolder: dir });
    const teacher = randomUUID(), student = randomUUID(), run = randomUUID(), classroom = randomUUID(), index = randomUUID();
    await db.pool.query("INSERT INTO accounts(id,username,role,is_fixture) VALUES($1,'upgrade-teacher','TEACHER',true),($2,'upgrade-student','STUDENT',true)",[teacher,student]);
    await db.pool.query("INSERT INTO research_runs(id,code,is_fixture) VALUES($1,'synthetic-upgrade',true)",[run]);
    await db.pool.query("INSERT INTO classes(id,code,research_run_id,teacher_account_id,is_fixture) VALUES($1,'synthetic-upgrade',$2,$3,true)",[classroom,run,teacher]);
    await db.pool.query("INSERT INTO enrollments(account_id,class_id,research_run_id,study_group,is_fixture) VALUES($1,$2,$3,'CONTROL',true)",[student,classroom,run]);
    await db.pool.query("INSERT INTO material_indexes(id,code,version,model,digest,dimensions,fixture,manifest) VALUES($1,'synthetic',1,'synthetic',$2,3,true,'{}')",[index,'a'.repeat(64)]);
    await db.pool.query("INSERT INTO run_material_indexes(run_id,index_id) VALUES($1,$2)",[run,index]);
    const tables = (await db.pool.query("SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename")).rows.map(r=>r.tablename as string);
    const snapshot = async () => Promise.all(tables.map(async table => (await db.pool.query(`SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY to_jsonb(t)::text),'[]')::text AS data FROM "${table}" t`)).rows[0].data));
    const before = await snapshot();
    await migrate(db.db, { migrationsFolder: "drizzle" });
    await verifyDatabase(db, env);
    assert.deepEqual(await snapshot(), before);
    assert.equal((await db.pool.query("SELECT count(*)::int AS n FROM provisioning_audits")).rows[0].n, 0);
    await migrate(db.db, { migrationsFolder: "drizzle" });
    assert.deepEqual(await snapshot(), before);
    await assert.rejects(db.pool.query("DELETE FROM run_material_indexes WHERE run_id=$1",[run]));
    console.log("PASS: 0010→0011 and migration replay preserve every existing public-table row and immutable binding; audit starts empty.");
  } finally { await db.pool.end(); await rm(dir, { recursive: true, force: true }); }
}
main().catch(() => { console.error("Provisioning upgrade verification failed on isolated test database."); process.exitCode = 1; });
