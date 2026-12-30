import { randomUUID } from "node:crypto";
import { mkdtempSync, mkdirSync, copyFileSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeAll, afterAll, expect, it, vi } from "vitest";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { parseEnvironment, requireDevelopmentDatabase } from "../src/config/env";
import { createDatabase } from "../src/server/db/connection";
// Old-version fixtures intentionally run before the new readiness marker exists.
vi.mock("../src/server/db/readiness", () => ({verifyDatabase: async () => {}}));
import { seedActivities } from "./support/activity-fixture";
import { createActivity, currentResearchSchedule } from "../src/server/activities/service";
import { createClass, addParticipants } from "../src/server/classes/service";
import { bootstrapAdmin } from "../src/server/auth/bootstrap-admin";
import { activitiesHttp } from "../src/server/activities/http";
import { provisionAccount } from "../src/server/auth/provision";
import { listAssessments, startAttempt, closeDueAttempts, transaction } from "../src/server/assessment/service";
import { schedules } from "../src/server/assessment/schedule";
import { readRunReadiness } from "../src/server/run-readiness/service";
import { score } from "../src/server/assessment/scoring";
import { listLearning, startLearning, accessLearning, learningDialogueContext } from "../src/server/learning/service";
import { readMonitoring } from "../src/server/monitoring/service";
import type { CreateActivity } from "../src/features/activities/contracts";
const env=parseEnvironment(process.env); requireDevelopmentDatabase(env);
if (!new URL(env.DATABASE_URL).pathname.startsWith("/flubot_test_")) throw Error("Disposable database required");
const db=createDatabase(env);
let f:Awaited<ReturnType<typeof seedActivities>>;
let run:{id:string;code:string};
let classes:string[];
let legacyBefore:unknown;
let legacyEmpty:string;
const liveLegacy: {classId:string;runId:string;enrollmentId:string;actor:Awaited<ReturnType<typeof student>>;kind:string}[]=[];
let base:CreateActivity;
let admin:{id:string;role:"ADMIN";username:string;expiresAt:string};
const auth={AUTH_BASE_URL:"http://localhost:3112",AUTH_SECRET:"synthetic-stage5-secret-with-32-characters"};
async function student(classId:string) {
 const a=await provisionAccount(db,env,auth,{username:`s5-${randomUUID().slice(0,15)}`,password:"Synthetic-only-Stage5-789!",role:"STUDENT",fixture:false,classId,group:"EXPERIMENTAL"});
 return {...a,expiresAt:"2099-01-01T00:00:00Z"};
}
function times(offset=0) {
 const t=Date.now()+86400000+offset;
 const w=(a:number,b:number)=>({opensAt:new Date(t+a*60000).toISOString(),closesAt:new Date(t+b*60000).toISOString()});
 return {pre:{...w(0,45),durationMinutes:45},meetings:[w(45,60)],post:{...w(60,105),durationMinutes:45}};
}
function value(ids:string[], rev=0, offset=0):CreateActivity {
 return {...base,requestId:randomUUID(),classIds:ids,expectedRevisions:Object.fromEntries(ids.map(id=>[id,rev])),...times(offset)};
}
beforeAll(async()=>{
 expect((await db.pool.query("SELECT 1 FROM pg_tables WHERE schemaname='public'")).rowCount).toBe(0);
 const folder=mkdtempSync(join(tmpdir(),"s5-migrations-")); mkdirSync(join(folder,"meta"));
 const journal=JSON.parse(readFileSync("drizzle/meta/_journal.json","utf8"));
 journal.entries=journal.entries.filter((e:{idx:number})=>e.idx<16);
 writeFileSync(join(folder,"meta/_journal.json"),JSON.stringify(journal));
 for(const e of journal.entries) copyFileSync(`drizzle/${e.tag}.sql`,join(folder,`${e.tag}.sql`));
 try { await migrate(db.db,{migrationsFolder:folder}); } finally {rmSync(folder,{recursive:true});}
 f=await seedActivities(db,env);
 legacyEmpty=randomUUID();
 await db.pool.query("INSERT INTO classes(id,code,research_run_id,teacher_account_id,is_fixture) VALUES($1,'Legacy empty',$2,$3,false)",[legacyEmpty,f.old.runId,f.teacher.id]);
 const cfg=(await db.pool.query("SELECT * FROM assessment_configs WHERE run_id=$1 AND phase='POST'",[f.old.runId])).rows[0];
 await db.pool.query("INSERT INTO posttest_releases(class_id,config_id,actor_id,opens_at,closes_at) VALUES($1,$2,$3,$4,$5)",[f.old.classId,cfg.id,f.teacher.id,cfg.opens_at,cfg.closes_at]);
 // Seed old-schema live/overlapping/partial schedules before the cutover.
 for (const kind of ["pre","learning","cutoff","partial","transition"]) {
  const runId=randomUUID(),classId=randomUUID();
  await db.pool.query("INSERT INTO research_runs(id,code,is_fixture) VALUES($1,$2,false)",[runId,`Legacy ${kind}`]);
  await db.pool.query("INSERT INTO classes(id,code,research_run_id,teacher_account_id,is_fixture) VALUES($1,$2,$3,$4,false)",[classId,`Legacy ${kind}`,runId,f.teacher.id]);
  const actor=await student(classId);
  const enrollmentId=(await db.pool.query("SELECT id FROM enrollments WHERE class_id=$1",[classId])).rows[0].id;
  const now=Date.now();
  const iso=(minutes:number)=>new Date(now+minutes*60000).toISOString();
  for(const [phase,instrument,start,end] of [["PRE",f.pre,-60,kind==="pre"?30:-40],["POST",f.post,kind==="cutoff"?-1:kind==="transition"?0.33:60,120]] as const) {
   if(kind==="partial" && phase==="POST") continue;
   await db.pool.query("INSERT INTO assessment_configs(run_id,phase,instrument_id,duration_seconds,opens_at,closes_at,allow_owner_draft) VALUES($1,$2,$3,60,$4,$5,true)",[runId,phase,instrument,iso(start),iso(end)]);
  }
  if(kind!=="partial") await db.pool.query("INSERT INTO learning_configs(run_id,fixture,payload,opens_at,closes_at) SELECT $1,false,payload,$2,$3 FROM learning_configs WHERE run_id=$4",[runId,iso(-20),iso(50),f.old.runId]);
  if(kind==="learning" || kind==="cutoff" || kind==="transition") {
   const pack=(await db.pool.query("SELECT payload FROM instrument_versions WHERE id=$1",[f.pre])).rows[0].payload;
   const responses=Object.fromEntries(pack.items.map((i:{id:string})=>[i.id,{answer:"b",reason:"s",confident:true}]));
   await db.pool.query("INSERT INTO assessment_attempts(enrollment_id,phase,instrument_id,item_order,responses,started_at,deadline,status,results,finalized_at) VALUES($1,'PRE',$2,$3,$4,$5,$6,'SUBMITTED',$7,$6)",[enrollmentId,f.pre,JSON.stringify(pack.items.map((i:{id:string})=>i.id)),JSON.stringify(responses),iso(-55),iso(-54),JSON.stringify(score(pack,responses,"v2"))]);
  }
  if(kind==="cutoff" || kind==="transition") await db.pool.query("INSERT INTO posttest_releases(class_id,config_id,actor_id,opens_at,closes_at) SELECT $1,id,$2,$3,$4 FROM assessment_configs WHERE run_id=$5 AND phase='POST'",[classId,f.teacher.id,iso(5),iso(120),runId]);
  liveLegacy.push({classId,runId,enrollmentId,actor,kind});
 }
 legacyBefore=(await db.pool.query("SELECT to_jsonb(a) AS row FROM assessment_attempts a ORDER BY id")).rows;
 await migrate(db.db,{migrationsFolder:"drizzle"});
 const boot=await bootstrapAdmin(db,env,auth,{name:"Stage5 Admin",username:"stage5-admin",password:"Synthetic-only-Stage5-789!"});
 admin={...boot,username:"stage5-admin",expiresAt:"2099-01-01T00:00:00Z"};
 classes=[];
 for (const name of ["A","B","C","Empty","Unscheduled"]){
  const c=await createClass(db,f.researcher,{name:`Stage5 ${name}`,teacherAccountId:f.teacher.id});classes.push(c.id);
 }
 run=(await currentResearchSchedule(db,env,f.researcher))!;
 for(const id of classes.filter((_,i)=>i!==3)) await student(id);
 base={requestId:randomUUID(),targetRunId:run.id,name:run.code,learningSourceRunId:f.old.runId,preInstrumentId:f.pre,postInstrumentId:f.post,materialIndexId:f.index,allowOwnerDraft:true,copyDialogue:true,copyFollowup:true,...times()};
});
afterAll(async()=>{await db.pool.end();});
it("migrates exact legacy times and empty classes without changing results, releases or deadlines",async()=>{
 const rows=(await db.pool.query(`SELECT s.*,pre.opens_at AS old_pre,pre.closes_at AS old_pre_close,l.opens_at AS old_learning,l.meeting_windows AS old_meetings,post.opens_at AS old_post
 FROM class_schedules s JOIN assessment_configs pre ON pre.run_id=s.run_id AND pre.phase='PRE' JOIN assessment_configs post ON post.run_id=s.run_id AND post.phase='POST' JOIN learning_configs l ON l.run_id=s.run_id WHERE s.run_id=$1`,[f.old.runId])).rows;
 expect(rows).toHaveLength(2);
 for(const r of rows){expect(r.pre_opens).toEqual(r.old_pre);expect(r.pre_closes).toEqual(r.old_pre_close);expect(r.learning_opens).toEqual(r.old_learning);expect(r.meeting_windows).toEqual(r.old_meetings);expect(r.post_opens).toEqual(r.old_post);expect(r.legacy).toBe(true);}
 expect(rows.some(r=>r.class_id===legacyEmpty)).toBe(true);
 expect((await db.pool.query("SELECT to_jsonb(a) AS row FROM assessment_attempts a ORDER BY id")).rows).toEqual(legacyBefore);
 expect((await listAssessments(db,env,f.student)).every(a=>!a.ready)).toBe(true);
 await closeDueAttempts(db,env);
 expect((await db.pool.query("SELECT to_jsonb(a) AS row FROM assessment_attempts a ORDER BY id")).rows).toEqual(legacyBefore);
});
it("rechecks the same class cutoff for existing learning sessions and worker context even before release",async()=>{
 const row=liveLegacy.find(v=>v.kind==="transition")!;
 const session=await startLearning(db,env,row.actor,row.enrollmentId);
 expect(session.writable).toBe(true);
 expect((await transaction(db,c=>learningDialogueContext(c,env,row.actor,session.id))).writable).toBe(true);
 const until=(await db.pool.query("SELECT post_opens FROM class_schedules WHERE class_id=$1",[row.classId])).rows[0].post_opens;
 await new Promise(resolve=>setTimeout(resolve,Math.max(0,+until-Date.now()+50)));
 expect((await accessLearning(db,env,row.actor,session.id)).writable).toBe(false);
 expect((await transaction(db,c=>learningDialogueContext(c,env,row.actor,session.id))).writable).toBe(false);
 await expect(startAttempt(db,env,row.actor,row.enrollmentId,"POST")).rejects.toMatchObject({code:"ASSESSMENT_BLOCKED"});
});
it("applies one batch atomically to selected classes, then different times to another class",async()=>{
 const v=value(classes.slice(0,2));
 const saved=await Promise.all([createActivity(db,env,admin,v),createActivity(db,env,admin,v)]);
 expect(saved[0]).toEqual(saved[1]);
 await createActivity(db,env,f.researcher,value([classes[2]],0,86400000));
 const s=(await currentResearchSchedule(db,env,f.researcher))!;
 expect(s.classes.find(c=>c.id===classes[0])?.pre).toEqual(s.classes.find(c=>c.id===classes[1])?.pre);
 expect(s.classes.find(c=>c.id===classes[2])?.pre).not.toEqual(s.classes.find(c=>c.id===classes[0])?.pre);
 expect(s.classes.find(c=>c.id===classes[4])?.revision).toBe(0);
 expect(s.classes.find(c=>c.id===classes[0])?.participants).toHaveLength(1);
});
it("rejects empty, foreign-run, duplicate and stale batch selections without partially changing another class",async()=>{
 const before=(await db.pool.query("SELECT * FROM class_schedules WHERE class_id=$1",[classes[0]])).rows;
 for(const ids of [[classes[0],classes[3]],[classes[0],f.old.classId],[classes[0],classes[0]]]){
  await expect(createActivity(db,env,f.researcher,value(ids,1))).rejects.toBeDefined();
 }
 await expect(createActivity(db,env,f.researcher,value([classes[0]],0))).rejects.toMatchObject({code:"REVISION_CONFLICT"});
 expect((await db.pool.query("SELECT * FROM class_schedules WHERE class_id=$1",[classes[0]])).rows).toEqual(before);
});
it("new classes do not inherit schedules; unscheduled students and nonmembers cannot start",async()=>{
 const added=await createClass(db,f.researcher,{name:"New after cutover",teacherAccountId:f.teacher.id,researchRunId:run.id});
 const a=await student(added.id);
 const entries=await listAssessments(db,env,a);expect(entries).toHaveLength(2);expect(entries.every(e=>!e.ready && !e.closesAt)).toBe(true);
 await expect(startAttempt(db,env,a,entries[0].enrollmentId,"PRE")).rejects.toMatchObject({code:"ASSESSMENT_BLOCKED"});
 await expect(startAttempt(db,env,f.student,entries[0].enrollmentId,"PRE")).rejects.toMatchObject({code:"NOT_FOUND"});
 expect((await listLearning(db,env,a))[0]).toBeDefined();
 const options=await schedules(db,env,f.teacher);
 expect(Array.isArray(options) && options.find(c=>c.classId===added.id)?.configurationReady).toBe(false);
 await expect(schedules(db,env,f.teacher,{classId:added.id,...base.post})).rejects.toBeDefined();
});
it("preserves teacher scope, uses class POST bounds, and locks schedule after release",async()=>{
 const row=(await db.pool.query("SELECT * FROM class_schedules WHERE class_id=$1",[classes[2]])).rows[0];
 await expect(schedules(db,env,f.teacher,{classId:classes[2],...times().post})).rejects.toBeDefined();
 const release={classId:classes[2],opensAt:row.post_opens.toISOString(),closesAt:row.post_closes.toISOString()};
 await expect(schedules(db,env,{...f.teacher,id:randomUUID()},release)).rejects.toMatchObject({code:"NOT_FOUND"});
 expect(await schedules(db,env,f.teacher,release)).toEqual({released:true});
 expect(await schedules(db,env,f.researcher,release)).toEqual({released:true});
 await expect(createActivity(db,env,f.researcher,value([classes[2]],1))).rejects.toMatchObject({code:"CLASS_LOCKED"});
 const report=(await readRunReadiness(db,env,f.teacher)).reports.find(r=>r.id===run.id)!;
 expect(report.classes.find(c=>c.id===classes[2])?.schedule?.post_opens).toEqual(row.post_opens);
 const monitoring=await readMonitoring(db,f.researcher,classes[2]);
 expect(monitoring.classSchedule.post_opens).toEqual(row.post_opens);
});
it("allows roster changes before start and serializes competing revisions and membership writes",async()=>{
 const a=await student(classes[0]);
 expect((await currentResearchSchedule(db,env,f.researcher))!.classes.find(c=>c.id===classes[0])?.members).toBe(2);
 const v=value([classes[0]],1);
 const results=await Promise.allSettled([createActivity(db,env,f.researcher,v),createActivity(db,env,f.researcher,{...v,requestId:randomUUID()})]);
 expect(results.filter(r=>r.status==='fulfilled')).toHaveLength(1);
 const entries=await listAssessments(db,env,a);expect(entries.every(e=>!e.ready)).toBe(true);
 const outsider=await student(classes[4]);
 const scheduled=value([classes[1]],1);
 const outcomes=await Promise.allSettled([createActivity(db,env,f.researcher,scheduled),addParticipants(db,f.researcher,classes[1],{accountIds:[outsider.id],group:"EXPERIMENTAL"})]);
 expect(outcomes.some(r=>r.status==='fulfilled')).toBe(true);
});
it("locks all members at opening and serializes start, reschedule and membership changes",async()=>{
 const t=Date.now()+2500;
 const w=(a:number,b:number)=>({opensAt:new Date(t+a*60000).toISOString(),closesAt:new Date(t+b*60000).toISOString()});
 const v={...value([classes[0]],2),pre:{...w(0,45),durationMinutes:45},meetings:[w(45,60)],post:{...w(60,105),durationMinutes:45}};
 await createActivity(db,env,f.researcher,v);
 await new Promise(resolve=>setTimeout(resolve,Math.max(0,t-Date.now()+50)));
 const enrollment=(await db.pool.query("SELECT e.id,a.id AS account_id FROM enrollments e JOIN accounts a ON a.id=e.account_id WHERE e.class_id=$1 LIMIT 1",[classes[0]])).rows[0];
 const identity={...f.student,id:enrollment.account_id};
 const started=await Promise.allSettled([
  startAttempt(db,env,identity,enrollment.id,"PRE"),
  createActivity(db,env,f.researcher,value([classes[0]],3)),
  student(classes[0]),
 ]);
 expect(started[0].status).toBe("fulfilled");expect(started[1].status).toBe("rejected");expect(started[2].status).toBe("rejected");
 expect((await db.pool.query("SELECT membership_locked FROM classes WHERE id=$1",[classes[0]])).rows[0].membership_locked).toBe(true);
 await expect(db.pool.query("UPDATE enrollments SET class_id=$1 WHERE id=$2",[classes[4],enrollment.id])).rejects.toMatchObject({constraint:"class_membership_locked"});
 const other=(await db.pool.query("SELECT id,account_id FROM enrollments WHERE class_id=$1 LIMIT 1",[classes[1]])).rows[0];
 await expect(startAttempt(db,env,{...f.student,id:other.account_id},other.id,"PRE")).rejects.toMatchObject({code:"ASSESSMENT_BLOCKED"});
});

it("keeps live legacy access, partial readiness and learning cutoff independent of later POST release",async()=>{
 const pre=liveLegacy.find(v=>v.kind==="pre")!;
 expect((await listAssessments(db,env,pre.actor)).find(a=>a.phase==="PRE")?.ready).toBe(true);
 const attempt=await startAttempt(db,env,pre.actor,pre.enrollmentId,"PRE");expect(attempt.status).toBe("OPEN");
 const learn=liveLegacy.find(v=>v.kind==="learning")!;
 const session=await startLearning(db,env,learn.actor,learn.enrollmentId);
 expect(session.writable).toBe(true);
 const workerContext=await transaction(db,c=>learningDialogueContext(c,env,learn.actor,session.id));expect(workerContext.writable).toBe(true);
 const cutoff=liveLegacy.find(v=>v.kind==="cutoff")!;
 await expect(startLearning(db,env,cutoff.actor,cutoff.enrollmentId)).rejects.toMatchObject({code:"LEARNING_BLOCKED"});
 expect((await listAssessments(db,env,cutoff.actor)).find(a=>a.phase==="POST")?.ready).toBe(false);
 await expect(startAttempt(db,env,cutoff.actor,cutoff.enrollmentId,"POST")).rejects.toMatchObject({code:"ASSESSMENT_BLOCKED"});
 const partial=liveLegacy.find(v=>v.kind==="partial")!;
 expect((await listAssessments(db,env,partial.actor)).every(a=>!a.ready)).toBe(true);
 expect((await db.pool.query("SELECT post_opens,learning_opens FROM class_schedules WHERE class_id=$1",[partial.classId])).rows[0]).toEqual({post_opens:null,learning_opens:null});
 expect((await accessLearning(db,env,learn.actor,session.id)).id).toBe(session.id);
});

it("denies scheduling to students, teachers and anonymous requests while preserving Admin and Researcher access",async()=>{
 for (const [actor,status] of [[null,401],[f.teacher,403],[f.student,403]] as const) {
  const response=await activitiesHttp(db,env,"http://localhost",async()=>actor)(new Request("http://localhost/api/activities",{method:"POST",headers:{origin:"http://localhost","Content-Type":"application/json"},body:JSON.stringify(value([classes[1]],2))}));
  expect(response.status).toBe(status);
 }
 expect((await currentResearchSchedule(db,env,admin))?.id).toBe(run.id);
 expect((await currentResearchSchedule(db,env,admin,f.old.runId))?.classes.every(c => [f.old.classId,legacyEmpty].includes(c.id))).toBe(true);
 expect((await currentResearchSchedule(db,env,f.researcher))?.id).toBe(run.id);
});
it("preserves enrollment history and rejects membership edits after a null participation record",async()=>{
 const a=await student(classes[4]);
 const e=(await db.pool.query("SELECT id FROM enrollments WHERE account_id=$1 AND research_run_id=$2",[a.id,run.id])).rows[0];
 // A move before activity is allowed by the database guard and retains enrollment identity.
 await db.pool.query("UPDATE enrollments SET class_id=$1 WHERE id=$2",[classes[3],e.id]);
 expect((await db.pool.query("SELECT id FROM enrollments WHERE id=$1 AND class_id=$2",[e.id,classes[3]])).rowCount).toBe(1);
 await db.pool.query("INSERT INTO participation_sessions(enrollment_id,research_run_id) VALUES($1,$2)",[e.id,run.id]);
 await expect(db.pool.query("UPDATE enrollments SET class_id=$1 WHERE id=$2",[classes[4],e.id])).rejects.toMatchObject({constraint:"class_membership_locked"});
 await expect(student(classes[3])).rejects.toBeDefined();
 await expect(createActivity(db,env,admin,value([classes[3]]))).rejects.toMatchObject({code:"CLASS_LOCKED"});
});
