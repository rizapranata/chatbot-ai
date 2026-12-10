import type { MediaConfig } from "../src/server/investigation/config";
import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { beforeAll,afterAll,describe,it,expect } from "vitest";
import { createDatabase } from "../src/server/db/connection";
import { parseEnvironment,requireDevelopmentDatabase } from "../src/config/env";
import { fixtureIds as ids } from "../fixtures/development/foundation";
import { assessmentFixture } from "../fixtures/development/assessment";
import { score } from "../src/server/assessment/scoring";
import { importInstrument,configureAssessment } from "../src/server/assessment/admin";
import { startAttempt } from "../src/server/assessment/service";
import { configureLearningFixture } from "../src/server/learning/admin";
import { startLearning,accessLearning } from "../src/server/learning/service";
import { learningHttp } from "../src/server/learning/http";
import type { Evidence,LearningView } from "../src/features/learning/contracts";
const env=parseEnvironment(process.env);requireDevelopmentDatabase(env);
if(!new URL(env.DATABASE_URL).pathname.startsWith("/flubot_test_"))throw new Error("Dedicated empty test DB required");
const db=createDatabase(env);let instrumentId:string;
const actor={id:ids.student,username:"fixture-student",role:"STUDENT" as const,expiresAt:"2099-01-01T00:00:00Z"};
const origin="http://localhost:3110",handler=learningHttp(db,env,origin,async h=>h.get("cookie")==="fixture-session"?actor:null);
beforeAll(async()=>{
 expect((await db.pool.query("SELECT tablename FROM pg_tables WHERE schemaname='public'")).rowCount).toBe(0);
 for(const name of ["migrate","fixtures"])execFileSync(process.execPath,["--import","tsx",`scripts/${name}.ts`],{env:process.env,stdio:"pipe"});
 instrumentId=await importInstrument(db,env,assessmentFixture());
});
afterAll(async()=>{await db.pool.end();});
async function setup(route:"SC"|"MSC"|"PASCAL"="MSC",window:"open"|"closed"="open",group="EXPERIMENTAL",media?:MediaConfig){
 const run=randomUUID(),classId=randomUUID(),enrollment=randomUUID(),pretest=randomUUID();
 await db.pool.query("INSERT INTO research_runs(id,code,is_fixture) VALUES($1,$2,true)",[run,run]);
 await db.pool.query("INSERT INTO classes(id,research_run_id,teacher_account_id,code,is_fixture) VALUES($1,$2,$3,'fixture-learning',true)",[classId,run,ids.teacher]);
 await db.pool.query("INSERT INTO enrollments(id,account_id,class_id,research_run_id,study_group,is_fixture) VALUES($1,$2,$3,$4,$5,true)",[enrollment,actor.id,classId,run,group]);
 const pack=assessmentFixture();const responses=Object.fromEntries(pack.items.map(i=>[i.id,{answer:(route==="SC"||route==="PASCAL"&&i.concept!=="PASCAL")?"a":"b",reason:(route==="SC"||route==="PASCAL"&&i.concept!=="PASCAL")?"r":"s",confident:true}]));
 const results=score(pack,responses,"v2");
 // Seed immutable synthetic final result directly, never manipulate a real attempt.
 await db.pool.query("INSERT INTO assessment_attempts(id,enrollment_id,phase,instrument_id,item_order,responses,started_at,deadline,status,results,finalized_at) VALUES($1,$2,'PRE',$3,$4,$5,now()-interval '2 minutes',now()-interval '1 minute','SUBMITTED',$6,now()-interval '1 minute')",[pretest,enrollment,instrumentId,JSON.stringify(pack.items.map(i=>i.id)),JSON.stringify(responses),JSON.stringify(results)]);
 const now=Date.now(),opensAt=new Date(now-1000).toISOString(),closesAt=new Date(now+30000).toISOString();
 // Use direct SQL for synthetic expired-window test, while testing CLI config separately below.
 if(window==="closed"){
  const {learningFixture}=await import("../fixtures/development/learning");await db.pool.query("INSERT INTO learning_configs(run_id,fixture,payload,opens_at,closes_at) VALUES($1,true,$2,now()-interval '2 minutes',now()-interval '1 minute')",[run,JSON.stringify(learningFixture())]);
 }else await configureLearningFixture(db,env,{runId:run,fixture:true,opensAt,closesAt,media});
 return {run,enrollment,pretest};
}
function body(a:LearningView,evidence:Evidence,action:"save"|"submit"="submit"){return {action,commandId:randomUUID(),revision:a.revision,questionId:a.questionId,evidence};}
function good(a:LearningView):Evidence{return Object.fromEntries(a.fields.map(f=>[f,f==="observations"?[1,2,3].map(x=>({x,y:x,unitX:"u",unitY:"v"})):"sesuai"]));}
function request(method:string,id?:string,payload?:unknown,cookie="fixture-session",from=origin){return new Request(origin+"/api/learning"+(id?`?id=${id}`:""),{method,headers:{cookie,origin:from,"Content-Type":"application/json"},...(payload?{body:JSON.stringify(payload)}:{})});}
describe("learning persistence/access",()=>{
 it("starts once concurrently, resumes state, hides diagnosis and keys",async()=>{
  const {enrollment}=await setup();const [a,b]=await Promise.all([startLearning(db,env,actor,enrollment),startLearning(db,env,actor,enrollment)]);expect(a.id).toBe(b.id);
  expect(a.stage).toBe("ORIENTATION");expect(JSON.stringify(a)).not.toMatch(/"route"|"plan"|"results"|"key"|"mastery"|\bMSC\b|\bLK\b|\bSC\b/);
 });
 it("retains hints, draft and history across resume; retries are idempotent and two tabs conflict",async()=>{
  const {enrollment}=await setup();let a=await startLearning(db,env,actor,enrollment);
  const command=body(a,{opinion:"ambigu",reason:"sesuai"});
  const [x,y]=await Promise.all([accessLearning(db,env,actor,a.id,command),accessLearning(db,env,actor,a.id,command)]);expect(x.revision).toBe(1);expect(y.revision).toBe(1);
  expect((await db.pool.query("SELECT count(*)::int n FROM learning_events WHERE session_id=$1",[a.id])).rows[0].n).toBe(1);
  const next=body(x,{opinion:"ambigu",reason:"sesuai"});const settled=await Promise.allSettled([accessLearning(db,env,actor,a.id,next),accessLearning(db,env,actor,a.id,{...next,commandId:randomUUID()})]);expect(settled.filter(r=>r.status==="fulfilled")).toHaveLength(1);
  a=await startLearning(db,env,actor,enrollment);expect(a.clarifications).toBe(2);expect(a.hints).toBe(0);expect(a.history).toHaveLength(2);
  a=await accessLearning(db,env,actor,a.id,body(a,{opinion:"ambigu",reason:"sesuai"}));expect(a.hints).toBe(1);
  a=await accessLearning(db,env,actor,a.id,body(a,{opinion:"draft"},"save"));const resumed=await accessLearning(db,env,actor,a.id);expect(resumed.draft.opinion).toBe("draft");expect(resumed.hints).toBe(1);
  await expect(accessLearning(db,env,actor,a.id,{...command,evidence:{opinion:"other"}})).rejects.toMatchObject({code:"REVISION_CONFLICT"});
 });
 it("keeps initial prediction and source results immutable; video not client-bypassable",async()=>{
  const {enrollment,pretest}=await setup();const original=(await db.pool.query("SELECT results FROM assessment_attempts WHERE id=$1",[pretest])).rows[0].results;
  let a=await startLearning(db,env,actor,enrollment);
  for(let n=0;n<2;n++)a=await accessLearning(db,env,actor,a.id,body(a,good(a)));
  expect(a.stage).toBe("PREDICTION");a=await accessLearning(db,env,actor,a.id,body(a,{prediction:"keliru",reason:"sesuai"}));expect(a.stage).toBe("INVESTIGATION");
  await expect(accessLearning(db,env,actor,a.id,body(a,good(a)))).rejects.toMatchObject({code:"INVALID_INPUT"});
  await expect(accessLearning(db,env,actor,a.id,body(a,{}))).rejects.toMatchObject({code:"LEARNING_BLOCKED"});
  await expect(db.pool.query("UPDATE learning_sessions SET state=jsonb_set(state,'{predictions}','{}'),revision=revision+1 WHERE id=$1",[a.id])).rejects.toThrow();
  await expect(db.pool.query("DELETE FROM learning_events WHERE session_id=$1",[a.id])).rejects.toThrow();
  expect((await db.pool.query("SELECT results FROM assessment_attempts WHERE id=$1",[pretest])).rows[0].results).toEqual(original);
 });
 it("SC takes reflection/application only; completed activity is immutable",async()=>{
  const {enrollment}=await setup("SC");let a=await startLearning(db,env,actor,enrollment);const visited=[];
  for(let n=0;n<9;n++){visited.push(a.stage);a=await accessLearning(db,env,actor,a.id,body(a,good(a)));}
  expect(a.status).toBe("COMPLETED");expect(visited).toEqual(Array(3).fill(["REFLECTION","APPLICATION","APPLICATION"]).flat());
  await expect(accessLearning(db,env,actor,a.id,body(a,{}))).rejects.toMatchObject({code:"LEARNING_BLOCKED"});
 });
 it("blocks unsupported SC changes but does not block scheduled posttest",async()=>{
  const {enrollment,run}=await setup("SC");let a=await startLearning(db,env,actor,enrollment);
  for(let n=0;n<5;n++)a=await accessLearning(db,env,actor,a.id,body(a,{reflection:"keliru",reason:"sesuai"}));
  expect(a.status).toBe("BLOCKED");expect(a.feedback).toContain("K01/K02");
  await configureAssessment(db,env,{runId:run,phase:"POST",instrumentId,durationSeconds:60,opensAt:new Date(Date.now()-1000).toISOString(),closesAt:new Date(Date.now()+60000).toISOString()});
  await db.pool.query("INSERT INTO posttest_releases(class_id,config_id,actor_id,opens_at,closes_at) SELECT cl.id,cfg.id,$2,cfg.opens_at,cfg.closes_at FROM classes cl JOIN assessment_configs cfg ON cfg.run_id=cl.research_run_id AND cfg.phase='POST' WHERE cl.research_run_id=$1",[run,ids.teacher]);
  expect((await startAttempt(db,env,actor,enrollment,"POST")).status).toBe("OPEN");
 });
 it("enforces fixture, meeting, control, research and cross-owner guards",async()=>{
  const closed=await setup("MSC","closed");await expect(startLearning(db,env,actor,closed.enrollment)).rejects.toMatchObject({code:"LEARNING_BLOCKED"});
  const control=await setup("MSC","open","CONTROL");await expect(startLearning(db,env,actor,control.enrollment)).rejects.toMatchObject({code:"LEARNING_BLOCKED"});
  const {enrollment}=await setup();const a=await startLearning(db,env,actor,enrollment);
  await expect(accessLearning(db,env,{...actor,id:randomUUID()},a.id)).rejects.toMatchObject({code:"NOT_FOUND"});
  await expect(accessLearning(db,env,{...actor,role:"TEACHER"},a.id)).rejects.toMatchObject({code:"FORBIDDEN"});
  await expect(accessLearning(db,{...env,APP_MODE:"RESEARCH"},actor,a.id)).rejects.toMatchObject({code:"LEARNING_BLOCKED"});
  await expect(configureLearningFixture(db,env,{runId:randomUUID(),fixture:true,opensAt:"2026-12-05T08:00:00+07:00",closesAt:"2026-12-06T08:00:00+07:00"})).rejects.toThrow();
 });
 it("makes an existing session read-only when scheduled posttest opens",async()=>{
  const {enrollment,run}=await setup();const a=await startLearning(db,env,actor,enrollment);
  await configureAssessment(db,env,{runId:run,phase:"POST",instrumentId,durationSeconds:60,opensAt:new Date(Date.now()-1000).toISOString(),closesAt:new Date(Date.now()+60000).toISOString()});
  expect((await accessLearning(db,env,actor,a.id)).writable).toBe(false);
  await expect(accessLearning(db,env,actor,a.id,body(a,good(a)))).rejects.toMatchObject({code:"LEARNING_BLOCKED"});
  await db.pool.query("INSERT INTO posttest_releases(class_id,config_id,actor_id,opens_at,closes_at) SELECT cl.id,cfg.id,$2,cfg.opens_at,cfg.closes_at FROM classes cl JOIN assessment_configs cfg ON cfg.run_id=cl.research_run_id AND cfg.phase='POST' WHERE cl.research_run_id=$1",[run,ids.teacher]);
  expect((await startAttempt(db,env,actor,enrollment,"POST")).status).toBe("OPEN");
 });
 it("persists Pascal readings, reset archives, and assistance across reload; denies fake video",async()=>{
  const {enrollment}=await setup("PASCAL");let a=await startLearning(db,env,actor,enrollment);
  for(let n=0;n<5;n++)a=await accessLearning(db,env,actor,a.id,body(a,good(a)));
  a=await accessLearning(db,env,actor,a.id,body(a,{})); // hint at prediction, retained across reset
  a=await accessLearning(db,env,actor,a.id,body(a,good(a)));
  expect(a.stage).toBe("INVESTIGATION");expect(a.investigation?.concept).toBe("PASCAL");
  const initial=(await db.pool.query("SELECT state FROM learning_sessions WHERE id=$1",[a.id])).rows[0].state;
  const media=async(value:unknown)=>{const r=await handler(request("PATCH",a.id,{action:"media",commandId:randomUUID(),questionId:a.questionId,revision:a.revision,media:value}));expect(r.status).toBe(200);a=(await r.json()).data;};
  await media({kind:"configure",f1:100,a1:10});
  for(const a2 of [20,30,40]){await media({kind:"area",a2});await media({kind:"record"});}
  expect(a.investigation?.batch?.rows[0].p1).toBe(100000);
  const resumed=await accessLearning(db,env,actor,a.id);expect(resumed.investigation).toEqual(a.investigation);
  await media({kind:"seal"});expect(a.investigation?.batch?.video.status).toBe("UNAVAILABLE");
  await expect(accessLearning(db,env,actor,a.id,body(a,{}))).rejects.toMatchObject({code:"LEARNING_BLOCKED"});
  for(const value of [{kind:"watch-completed"},{kind:"record",p1:1},{kind:"playback",position:10}])expect((await handler(request("PATCH",a.id,{action:"media",commandId:randomUUID(),questionId:a.questionId,revision:a.revision,media:value}))).status).toBe(400);
  await media({kind:"media-failed",resource:"video"});await media({kind:"reset"});
  expect(a.investigation?.archiveCount).toBe(1);expect(a.investigation?.batch).toBeNull();
  const final=(await db.pool.query("SELECT state FROM learning_sessions WHERE id=$1",[a.id])).rows[0].state;
  expect(final.predictions).toEqual(initial.predictions);expect(final.budgets).toEqual(initial.budgets);expect(final.stage).toBe(initial.stage);
 });
 it("transitions only after sealed observations and server-checked native playback",async()=>{
  const {enrollment}=await setup("PASCAL","open","EXPERIMENTAL",{PASCAL:{mode:"native",url:"https://example.invalid/fixture.mp4",title:"synthetic test",version:"test-v1",sourceReference:"test only",durationSeconds:1}});
  let a=await startLearning(db,env,actor,enrollment);for(let n=0;n<6;n++)a=await accessLearning(db,env,actor,a.id,body(a,good(a)));
  const media=async(value:unknown)=>{const response=await handler(request("PATCH",a.id,{action:"media",commandId:randomUUID(),revision:a.revision,questionId:a.questionId,media:value}));expect(response.status).toBe(200);a=(await response.json()).data;};
  await media({kind:"configure",f1:100,a1:10});for(const a2 of [20,30,40]){await media({kind:"area",a2});await media({kind:"record"});}
  await media({kind:"seal"});await media({kind:"link-opened"});
  await expect(accessLearning(db,env,actor,a.id,body(a,{}))).rejects.toMatchObject({code:"LEARNING_BLOCKED"});
  await media({kind:"playback",position:0});await new Promise(resolve=>setTimeout(resolve,1050));await media({kind:"playback",position:1});
  a=await accessLearning(db,env,actor,a.id,body(a,{}));expect(a.stage).toBe("ANALYSIS");expect(a.investigation).toBeNull();
  expect((await handler(request("PATCH",a.id,{action:"media",commandId:randomUUID(),revision:a.revision,questionId:a.questionId,media:{kind:"reset"}}))).status).toBe(409);
 });
 it("HTTP denies unauthenticated/CSRF/stage jumps/verdict injection/restart and accepts server-scoped evidence",async()=>{
  const {enrollment}=await setup();const a=await startLearning(db,env,actor,enrollment),command=body(a,good(a));
  expect((await handler(request("GET",a.id,undefined,""))).status).toBe(401);
  expect((await handler(request("PATCH",a.id,command,"fixture-session","https://invalid.example"))).status).toBe(403);
  for(const payload of [{...command,stage:"APPLICATION"},{...command,action:"restart"},{...command,evidence:{confident:true}},{...command,evidence:{videoCompleted:true}},{...command,evaluation:{assessment:"CORRECT"}}])expect((await handler(request("PATCH",a.id,payload))).status).toBe(400);
  expect((await handler(request("PATCH",a.id,{...command,questionId:"ARCHIMEDES:shared:APPLICATION:0"}))).status).toBe(409);
  const r=await handler(request("PATCH",a.id,command));expect(r.status).toBe(200);expect(r.headers.get("cache-control")).toBe("no-store");
  const dto=await r.text();expect(dto).not.toMatch(/"route"|"plan"|"mastery"|"results"|"key"|\bMSC\b|\bLK\b|\bSC\b/);
 });
});
