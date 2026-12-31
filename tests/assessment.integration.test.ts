import { seedLegacySchedules } from "./support/legacy-schedules";
import { schedules } from "../src/server/assessment/schedule";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { beforeAll,afterAll,describe,it,expect } from "vitest";
import { parseEnvironment,requireDevelopmentDatabase } from "../src/config/env";
import { createDatabase } from "../src/server/db/connection";
import { fixtureIds as ids } from "../fixtures/development/foundation";
import { assessmentFixture } from "../fixtures/development/assessment";
import { importInstrument,configureAssessment } from "../src/server/assessment/admin";
import { accessAttempt,startAttempt,closeDueAttempts,listAssessments } from "../src/server/assessment/service";
import { assessmentHttp } from "../src/server/assessment/http";
import type { AttemptView,Phase } from "../src/features/assessment/contracts";
const env=parseEnvironment(process.env);requireDevelopmentDatabase(env);
if(!new URL(env.DATABASE_URL).pathname.startsWith("/flubot_test"))throw new Error("Test database required");
const db=createDatabase(env);let instrumentId:string;
const actor={id:ids.student,username:"fixture-student",role:"STUDENT" as const,expiresAt:new Date(Date.now()+3600000).toISOString()};
const origin="http://localhost:3110";
const handle=assessmentHttp(db,env,origin,async h=>h.get("cookie")==="test-session"?actor:null);
beforeAll(async()=>{
 expect((await db.pool.query("SELECT tablename FROM pg_tables WHERE schemaname='public'")).rowCount).toBe(0);
 for(const script of ["migrate","fixtures"])execFileSync(process.execPath,["--import","tsx",`scripts/${script}.ts`],{env:process.env,stdio:"pipe"});
 instrumentId=await importInstrument(db,env,assessmentFixture());
});
afterAll(async()=>{await db.pool.end();});
async function setup(duration=600,post=true,configure=true){
 const run=randomUUID(),classId=randomUUID(),enrollmentId=randomUUID();
 await db.pool.query("INSERT INTO research_runs(id,code,is_fixture) VALUES($1,$2,true)",[run,run]);
 await db.pool.query("INSERT INTO classes(id,research_run_id,teacher_account_id,code,is_fixture) VALUES($1,$2,$3,'fixture-class',true)",[classId,run,ids.teacher]);
 await db.pool.query("INSERT INTO enrollments(id,account_id,class_id,research_run_id,study_group,is_fixture) VALUES($1,$2,$3,$4,'EXPERIMENTAL',true)",[enrollmentId,actor.id,classId,run]);
 if(configure)for(const phase of (post?["PRE","POST"]:["PRE"]) as Phase[])await configureAssessment(db,env,{runId:run,phase,instrumentId,durationSeconds:duration,opensAt:new Date(Date.now()-10000).toISOString(),closesAt:new Date(Date.now()+3600000).toISOString()});
 if(configure)await seedLegacySchedules(db,run);
 if(configure&&post)await release(run);
 return {enrollmentId,run};
}
async function release(run:string){
 await seedLegacySchedules(db,run);
 const cfg=(await db.pool.query("SELECT cl.id,cfg.opens_at,cfg.closes_at FROM classes cl JOIN assessment_configs cfg ON cfg.run_id=cl.research_run_id AND cfg.phase='POST' WHERE cl.research_run_id=$1",[run])).rows[0];
 await schedules(db,env,{...actor,id:ids.teacher,role:'TEACHER'},{classId:cfg.id,opensAt:cfg.opens_at.toISOString(),closesAt:cfg.closes_at.toISOString()});
}
async function fill(a:AttemptView){for(let index=0;index<15;index++){
 if(index!==a.currentIndex)a=await accessAttempt(db,env,actor,a.id,{action:"navigate",index,revision:a.revision});
 a=await accessAttempt(db,env,actor,a.id,{action:"save",revision:a.revision,itemId:a.items[index].id,response:{answer:"a",reason:"r",confident:true}});
 }return a;}
function request(method:string,id?:string,body?:unknown,cookie="test-session",requestOrigin=origin){return new Request(origin+"/api/assessments"+(id?"?id="+id:""),{method,headers:{cookie,origin:requestOrigin,"Content-Type":"application/json","X-Role":"RESEARCHER"},...(body?{body:JSON.stringify(body)}:{})});}
describe("assessment transactions and privacy",()=>{
 it("imports idempotently but rejects overwrite and missing config/duration",async()=>{
 expect(await importInstrument(db,env,assessmentFixture())).toBe(instrumentId);
 await expect(importInstrument(db,env,{...assessmentFixture(),title:"changed"})).rejects.toThrow();
 await expect(configureAssessment(db,env,{runId:ids.run,phase:"PRE",instrumentId})).rejects.toThrow();
 await expect(startAttempt(db,env,actor,ids.enrollment,"PRE")).rejects.toMatchObject({code:"ASSESSMENT_BLOCKED"});
 await expect(importInstrument(db,{...env,APP_MODE:"RESEARCH"},assessmentFixture())).rejects.toThrow();
 });
 it("creates one attempt under concurrent start, persists order, and blocks posttest before pretest",async()=>{
 const {enrollmentId}=await setup();await expect(startAttempt(db,env,actor,enrollmentId,"POST")).rejects.toMatchObject({code:"ASSESSMENT_BLOCKED"});
 const [a,b]=await Promise.all([startAttempt(db,env,actor,enrollmentId,"PRE"),startAttempt(db,env,actor,enrollmentId,"PRE")]);
 expect(a.id).toBe(b.id);expect(a.items).toEqual(b.items);expect(a.deadline).toBe(b.deadline);
 expect((await accessAttempt(db,env,actor,a.id)).items).toEqual(a.items);
 });
 it("gates navigation/submit and rejects foreign option IDs and class access",async()=>{
 const {enrollmentId}=await setup();let a=await startAttempt(db,env,actor,enrollmentId,"PRE");
 await expect(accessAttempt(db,env,actor,a.id,{action:"navigate",index:4,revision:0})).rejects.toMatchObject({code:"INCOMPLETE_RESPONSE"});
 await expect(accessAttempt(db,env,actor,a.id,{action:"submit",revision:0})).rejects.toMatchObject({code:"INCOMPLETE_RESPONSE"});
 await expect(accessAttempt(db,env,{...actor,id:randomUUID()},a.id)).rejects.toMatchObject({code:"NOT_FOUND"});
 await expect(accessAttempt(db,env,{...actor,role:"TEACHER"},a.id)).rejects.toMatchObject({code:"FORBIDDEN"});
 await expect(accessAttempt(db,env,actor,a.id,{action:"save",revision:0,itemId:a.items[0].id,response:{answer:"bad",reason:null,confident:null}})).rejects.toMatchObject({code:"INVALID_INPUT"});
 a=await accessAttempt(db,env,actor,a.id,{action:"save",revision:0,itemId:a.items[0].id,response:{answer:"a",reason:null,confident:null}});
 await expect(accessAttempt(db,env,actor,a.id,{action:"navigate",index:1,revision:a.revision})).rejects.toMatchObject({code:"INCOMPLETE_RESPONSE"});
 });
 it("uses revision CAS for two tabs and supports revisiting/editing",async()=>{
 const {enrollmentId}=await setup();let a=await startAttempt(db,env,actor,enrollmentId,"PRE");
 const outcomes=await Promise.allSettled([true,false].map(confident=>accessAttempt(db,env,actor,a.id,{action:"save",revision:0,itemId:a.items[0].id,response:{answer:"a",reason:"r",confident}})));
 expect(outcomes.filter(r=>r.status==="fulfilled")).toHaveLength(1);expect(outcomes.filter(r=>r.status==="rejected")).toHaveLength(1);
 a=await accessAttempt(db,env,actor,a.id);expect(a.revision).toBe(1);
 a=await accessAttempt(db,env,actor,a.id,{action:"save",revision:a.revision,itemId:a.items[0].id,response:{answer:"b",reason:"s",confident:false}});expect(a.responses[a.items[0].id].answer).toBe("b");
 });
 it("finalizes once in save/submit race, preserves immutable original, and differs post order",async()=>{
 const {enrollmentId}=await setup();let a=await fill(await startAttempt(db,env,actor,enrollmentId,"PRE"));const order=a.items.map(i=>i.id);
 await Promise.allSettled([accessAttempt(db,env,actor,a.id,{action:"submit",revision:a.revision}),accessAttempt(db,env,actor,a.id,{action:"save",revision:a.revision,itemId:a.items[14].id,response:{answer:"b",reason:"s",confident:true}})]);
 a=await accessAttempt(db,env,actor,a.id);if(a.status==="OPEN")a=await accessAttempt(db,env,actor,a.id,{action:"submit",revision:a.revision});
 expect(a.status).toBe("SUBMITTED");expect(a.items).toEqual([]);expect(a.responses).toEqual({});expect(a.plan).toHaveLength(3);
 expect((await accessAttempt(db,env,actor,a.id,{action:"submit",revision:0})).revision).toBe(a.revision);
 await expect(db.pool.query("UPDATE assessment_attempts SET results='{}' WHERE id=$1",[a.id])).rejects.toThrow();
 await expect(db.pool.query("DELETE FROM assessment_attempts WHERE id=$1",[a.id])).rejects.toThrow();
 await expect(db.pool.query("UPDATE instrument_versions SET status='VALIDATED' WHERE id=$1",[instrumentId])).rejects.toThrow();
 const post=await startAttempt(db,env,actor,enrollmentId,"POST");expect(post.items.map(i=>i.id)).not.toEqual(order);expect(new Set(post.items.map(i=>i.id))).toEqual(new Set(order));
 });
 it("worker closes without any browser access, late save cannot modify results, retry safe",async()=>{
 const {enrollmentId}=await setup(1,false);const a=await startAttempt(db,env,actor,enrollmentId,"PRE");
 await new Promise(r=>setTimeout(r,1150));await Promise.all([closeDueAttempts(db,env),closeDueAttempts(db,env)]);
 const row=(await db.pool.query("SELECT status,results,revision FROM assessment_attempts WHERE id=$1",[a.id])).rows[0];expect(row.status).toBe("TIMED_OUT");expect(row.results.items.every((i:{category:string})=>i.category==="LK")).toBe(true);
 const late=await accessAttempt(db,env,actor,a.id,{action:"save",revision:0,itemId:a.items[0].id,response:{answer:"a",reason:"r",confident:true}});expect(late.status).toBe("TIMED_OUT");expect(late.revision).toBe(row.revision);
 });
 it("access timeout competes with manual submit without losing unanswered items",async()=>{
 const {enrollmentId}=await setup(1,false);const a=await startAttempt(db,env,actor,enrollmentId,"PRE");
 await new Promise(r=>setTimeout(r,1150));const [read,submit]=await Promise.all([accessAttempt(db,env,actor,a.id),accessAttempt(db,env,actor,a.id,{action:"submit",revision:0})]);expect(read.status).toBe("TIMED_OUT");expect(submit.revision).toBe(read.revision);
 });
 it("scheduled CLI closes a due attempt with no HTTP requests",async()=>{
 const {enrollmentId}=await setup(1,false);const a=await startAttempt(db,env,actor,enrollmentId,"PRE");
 await new Promise(r=>setTimeout(r,1150));
 execFileSync(process.execPath,["--import","tsx","scripts/assessment-worker.ts","--once"],{env:process.env,stdio:"pipe",timeout:10000});
 expect((await db.pool.query("SELECT status FROM assessment_attempts WHERE id=$1",[a.id])).rows[0].status).toBe("TIMED_OUT");
 });
 it("timeout/save/submit race preserves previously acknowledged answers",async()=>{
 const {enrollmentId}=await setup(1,false);let a=await startAttempt(db,env,actor,enrollmentId,"PRE");
 const first=a.items[0].id;
 a=await accessAttempt(db,env,actor,a.id,{action:"save",revision:0,itemId:first,response:{answer:"a",reason:"r",confident:true}});
 await new Promise(r=>setTimeout(r,1150));
 await Promise.all([closeDueAttempts(db,env),accessAttempt(db,env,actor,a.id,{action:"submit",revision:a.revision}),accessAttempt(db,env,actor,a.id,{action:"save",revision:a.revision,itemId:first,response:{answer:"b",reason:"s",confident:true}})]);
 const row=(await db.pool.query("SELECT responses,results,status FROM assessment_attempts WHERE id=$1",[a.id])).rows[0];
 expect(row.responses[first].answer).toBe("a");expect(row.status).toBe("TIMED_OUT");expect(row.results.items.find((i:{id:string})=>i.id===first).category).toBe("SC");
 expect(row.results.items.filter((i:{category:string})=>i.category==="LK")).toHaveLength(14);
 });
 it("posttest waits for explicit release regardless of pretest completion",async()=>{
 const {enrollmentId,run}=await setup(600,false);
 const a=await fill(await startAttempt(db,env,actor,enrollmentId,"PRE"));await accessAttempt(db,env,actor,a.id,{action:"submit",revision:a.revision});
 await configureAssessment(db,env,{runId:run,phase:"POST",instrumentId,durationSeconds:600,opensAt:new Date(Date.now()+3600000).toISOString(),closesAt:new Date(Date.now()+7200000).toISOString()});
 await expect(startAttempt(db,env,actor,enrollmentId,"POST")).rejects.toMatchObject({code:"ASSESSMENT_BLOCKED"});
 const listing=await listAssessments(db,env,actor);expect(listing.find(e=>e.enrollmentId===enrollmentId&&e.phase==="POST")?.ready).toBe(false);
 });
 it("HTTP authenticates, rejects CSRF/extra fields, and never leaks keys/categories",async()=>{
 const {enrollmentId}=await setup();const a=await startAttempt(db,env,actor,enrollmentId,"PRE");
 expect((await handle(request("GET",a.id,undefined,""))).status).toBe(401);
 expect((await handle(request("PATCH",a.id,{action:"submit",revision:0},"test-session","https://bad.invalid"))).status).toBe(403);
 expect((await handle(request("PATCH",a.id,{action:"save",revision:0,itemId:a.items[0].id,response:{answer:"a",reason:"r",confident:true},key:"fake"}))).status).toBe(400);
 const r=await handle(request("GET",a.id));expect(r.status).toBe(200);expect(r.headers.get("cache-control")).toBe("no-store");
 const body=await r.text();expect(body).not.toMatch(/"key"|"category"|"subtype"|"results"|"correct"|MSC|\bSC\b|\bLK\b/);
 expect((await listAssessments(db,env,actor)).every(e=>e.classCode!=="OTHER-CLASS")).toBe(true);
 });
});

describe("R01/R06 integration",()=>{
 it("pins v2 at start and forbids changing it even before finalization",async()=>{
  const {enrollmentId}=await setup();const a=await startAttempt(db,env,actor,enrollmentId,"PRE");
  const row=(await db.pool.query("SELECT scoring_version FROM assessment_attempts WHERE id=$1",[a.id])).rows[0];expect(row.scoring_version).toBe("v2");
  await expect(db.pool.query("UPDATE assessment_attempts SET scoring_version='v1',revision=revision+1 WHERE id=$1",[a.id])).rejects.toThrow();
 });
 it("runs non-fixture owner-shaped drafts only with explicit development opt-in and preserves private metadata",async()=>{
  // Synthetic test content exercises a non-fixture package flag; never a thesis instrument.
  const base=assessmentFixture();
  const form={pairId:"TEST-ONLY-PARALLEL",phase:"PRE",sourceDocument:"synthetic-test-only.pdf",sourceChecksum:"a".repeat(64),sourcePages:[1],consecutiveGroups:[["slot-8","slot-9"]]};
  const pre={...base,code:"TEST-ONLY-OWNER-PRE",fixture:false,form,items:base.items.map((i,n)=>({...i,sourceNumber:n+1,...(n===8?{referencesItemId:"slot-8"}:{})}))};
  const post={...pre,code:"TEST-ONLY-OWNER-POST",form:{...form,phase:"POST"},items:pre.items.map(i=>({...i,prompt:"Parallel synthetic: "+i.prompt}))};
  const preId=await importInstrument(db,env,pre),postId=await importInstrument(db,env,post);
  const {enrollmentId,run}=await setup(600,false,false);
  const cfg={runId:run,phase:"PRE",instrumentId:preId,durationSeconds:600,opensAt:new Date(Date.now()-1000).toISOString(),closesAt:new Date(Date.now()+3600000).toISOString()};
  await expect(configureAssessment(db,env,cfg)).rejects.toThrow();
  await expect(configureAssessment(db,env,{...cfg,phase:"POST",allowOwnerDraft:true})).rejects.toThrow();
  await configureAssessment(db,env,{...cfg,allowOwnerDraft:true});
  await configureAssessment(db,env,{...cfg,phase:"POST",instrumentId:postId,allowOwnerDraft:true});
  await seedLegacySchedules(db,run);
  await expect(startAttempt(db,{...env,APP_MODE:"RESEARCH"},actor,enrollmentId,"PRE")).rejects.toThrow();
  let a=await startAttempt(db,env,actor,enrollmentId,"PRE");const order=a.items.map(i=>i.id);
  expect(a.fixture).toBe(false);expect(a.instrumentStatus).toBe("DRAFT");
  expect(order.indexOf("slot-9")).toBe(order.indexOf("slot-8")+1);
  expect(a.items.find(i=>i.id==="slot-9")?.reference).toEqual({sourceNumber:8,prompt:pre.items[7].prompt});
  expect((await accessAttempt(db,env,actor,a.id)).items).toEqual(a.items);
  expect(JSON.stringify(a)).not.toMatch(/sourceChecksum|sourceDocument|consecutiveGroups|"key"|"category"|"scoringVersion"/);
  a=await fill(a);await accessAttempt(db,env,actor,a.id,{action:"submit",revision:a.revision});
  await release(run);
  const b=await startAttempt(db,env,actor,enrollmentId,"POST");const postOrder=b.items.map(i=>i.id);
  expect(postOrder).not.toEqual(order);expect(postOrder.indexOf("slot-9")).toBe(postOrder.indexOf("slot-8")+1);
  const saved=(await db.pool.query("SELECT results FROM assessment_attempts WHERE id=$1",[a.id])).rows[0].results;
  expect(saved.scoringVersion).toBe("v2");expect(saved.items.every((i:{completeness:string})=>i.completeness==="COMPLETE")).toBe(true);
 });
});
