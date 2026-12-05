// Read-only with respect to user databases: refuses anything but an empty flubot_test_* DB.
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createDatabase } from "../src/server/db/connection";
import { developmentEnvironment } from "./environment";
import { assessmentFixture } from "../fixtures/development/assessment";
import { score } from "../src/server/assessment/scoring";
import { closeDueAttempts } from "../src/server/assessment/service";

async function main() {
 const env=developmentEnvironment();
 if(!new URL(env.DATABASE_URL).pathname.startsWith("/flubot_test_"))throw new Error("Dedicated test database required");
 const db=createDatabase(env);
 try {
  assert.equal((await db.pool.query("SELECT tablename FROM pg_tables WHERE schemaname='public'")).rowCount,0);
  const journal=JSON.parse(readFileSync("drizzle/meta/_journal.json","utf8"));
  for(const entry of journal.entries.filter((e:{idx:number})=>e.idx<3))await db.pool.query(readFileSync(`drizzle/${entry.tag}.sql`,"utf8"));
  const teacher=randomUUID(),account=randomUUID(),run=randomUUID(),classId=randomUUID(),enrollment=randomUUID(),instrument=randomUUID();
  await db.pool.query("INSERT INTO accounts(id,username,role,is_fixture) VALUES($1,'upgrade-fixture','STUDENT',true)",[account]);
  await db.pool.query("INSERT INTO accounts(id,username,role,is_fixture) VALUES($1,'upgrade-teacher','TEACHER',true)",[teacher]);
  await db.pool.query("INSERT INTO research_runs(id,code,is_fixture) VALUES($1,'upgrade-fixture',true)",[run]);
  await db.pool.query("INSERT INTO classes(id,research_run_id,teacher_account_id,code,is_fixture) VALUES($1,$2,$3,'upgrade-fixture',true)",[classId,run,teacher]);
  await db.pool.query("INSERT INTO enrollments(id,account_id,class_id,research_run_id,study_group,is_fixture) VALUES($1,$2,$3,$4,'EXPERIMENTAL',true)",[enrollment,account,classId,run]);
  const pack=assessmentFixture(),result=score(pack,{},"v1");
  await db.pool.query("INSERT INTO instrument_versions(id,code,version,status,fixture,payload,checksum) VALUES($1,'upgrade-fixture',1,'DRAFT',true,$2,'fixture-only')",[instrument,JSON.stringify(pack)]);
  const oldFinal=randomUUID(),oldOpen=randomUUID();
  for(const [id,phase,status,results] of [[oldFinal,"PRE","TIMED_OUT",result],[oldOpen,"POST","OPEN",null]]){
   await db.pool.query("INSERT INTO assessment_attempts(id,enrollment_id,phase,instrument_id,item_order,started_at,deadline,status,results,finalized_at) VALUES($1,$2,$3,$4,$5,now()-interval '2 minutes',now()-interval '1 minute',$6,$7,CASE WHEN $6='OPEN' THEN NULL ELSE now()-interval '1 minute' END)",[id,enrollment,phase,instrument,JSON.stringify(pack.items.map(i=>i.id)),status,results?JSON.stringify(results):null]);
  }
  const before=(await db.pool.query("SELECT results::text FROM assessment_attempts WHERE id=$1",[oldFinal])).rows[0].results;
  await db.pool.query(readFileSync("drizzle/0003_medical_obadiah_stane.sql","utf8"));
  const migrated=(await db.pool.query("SELECT scoring_version,results::text FROM assessment_attempts WHERE id=$1",[oldFinal])).rows[0];
  assert.equal(migrated.scoring_version,"v1");assert.equal(migrated.results,before);
  await closeDueAttempts(db,env);
  const finished=(await db.pool.query("SELECT scoring_version,results FROM assessment_attempts WHERE id=$1",[oldOpen])).rows[0];
  assert.equal(finished.scoring_version,"v1");assert.deepEqual(finished.results,result);
  await assert.rejects(db.pool.query("UPDATE assessment_attempts SET results='{}' WHERE id=$1",[oldFinal]));
  console.log("PASS: upgrade preserves final JSON byte-for-byte; legacy open attempt still scores v1; final results immutable.");
 } finally {await db.pool.end();}
}
main().catch(()=>{console.error("Assessment upgrade verification failed on dedicated test database.");process.exitCode=1;});
