// SYNTHETIC protocol verification, not validation of research materials.
import { randomBytes, randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdtemp, writeFile, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeAll, afterAll, expect, it } from "vitest";
import { parseEnvironment, requireDevelopmentDatabase } from "../src/config/env";
import { createDatabase } from "../src/server/db/connection";
import { provisionAccount } from "../src/server/auth/provision";
import type { Identity } from "../src/server/auth/identity";
import { provisionDevelopmentClass } from "../src/server/learning/development";
import { configureLearning } from "../src/server/learning/admin";
import { startLearning, accessLearning } from "../src/server/learning/service";
import { importInstrument, configureAssessment } from "../src/server/assessment/admin";
import { startAttempt, accessAttempt } from "../src/server/assessment/service";
import { schedules } from "../src/server/assessment/schedule";
import { posttestOutcome } from "../src/server/assessment/posttest";
import { assessmentFixture } from "../fixtures/development/assessment";
import { learningFixture } from "../fixtures/development/learning";
import { RESEARCH_PROTOCOL } from "../src/server/research/protocol";
import { enrichmentHttp } from "../src/server/research/video";
import type { AttemptView } from "../src/features/assessment/contracts";
const env = parseEnvironment(process.env);requireDevelopmentDatabase(env);
if (!new URL(env.DATABASE_URL).pathname.startsWith("/flubot_test_")) throw new Error("Empty isolated DB required");
const db = createDatabase(env), auth = {AUTH_BASE_URL:"http://localhost:3110",AUTH_SECRET:randomBytes(32).toString("hex")};
const password=randomBytes(20).toString("hex");
let clock="2031-01-01T08:00:00+07:00";
const connect=db.pool.connect.bind(db.pool);
Object.defineProperty(db.pool,"connect",{value:(callback?:Parameters<typeof db.pool.connect>[0])=>{
  if(callback)return connect(callback);
  return (async()=>{const client=await connect();return new Proxy(client,{get(t,p){
    if(p==="query")return(sql:string,values?:unknown[])=>t.query(typeof sql==="string"?sql.replaceAll("clock_timestamp()",`TIMESTAMPTZ '${clock}'`):sql,values);
    const value=Reflect.get(t,p);return typeof value==="function"?value.bind(t):value;
  }});})();
}});
let teacher:Identity,student:Identity,runId:string,classId:string,enrollment:string,pre:AttemptView,post:AttemptView,dir:string;
const actor=(id:string,role:Identity["role"],username:string):Identity=>({id,role,username,expiresAt:"2099-01-01T00:00:00Z"});
function instrument(phase:"PRE"|"POST") {const p=assessmentFixture();return {...p,code:`protocol_${phase}`,fixture:false,title:"SYNTHETIC PROTOCOL TEST",
  form:{pairId:"synthetic_protocol",phase,sourceDocument:"SYNTHETIC",sourceChecksum:"a".repeat(64),sourcePages:[1],consecutiveGroups:[[p.items[7].id,p.items[8].id]]},
  items:p.items.map((i,n)=>({...i,sourceNumber:n+1,prompt:`${phase} SYNTHETIC ${n}`}))};}
async function fill(a:AttemptView){for(let n=0;n<15;n++){
  a=await accessAttempt(db,env,student,a.id,{action:"save",revision:a.revision,itemId:a.items[n].id,response:{answer:"a",reason:"r",confident:true}});
  if(n<14)a=await accessAttempt(db,env,student,a.id,{action:"navigate",revision:a.revision,index:n+1});
}return accessAttempt(db,env,student,a.id,{action:"submit",revision:a.revision});}
beforeAll(async()=>{
  expect((await db.pool.query("SELECT 1 FROM pg_tables WHERE schemaname='public'")).rowCount).toBe(0);
  execFileSync(process.execPath,["--import","tsx","scripts/migrate.ts"],{env:process.env,stdio:"pipe"});
  const t=await provisionAccount(db,env,auth,{username:"protocol-teacher",password,role:"TEACHER",fixture:false});
  teacher=actor(t.id,"TEACHER","protocol-teacher");
  ({runId,classId}=await provisionDevelopmentClass(db,env,{runCode:"protocol-synthetic",classCode:"protocol-class",teacherAccountId:t.id,fixture:false,protocolVersion:RESEARCH_PROTOCOL}));
  const s=await provisionAccount(db,env,auth,{username:"protocol-student",password,role:"STUDENT",fixture:false,classId,group:"EXPERIMENTAL"});student=actor(s.id,"STUDENT","protocol-student");
  enrollment=(await db.pool.query("SELECT id FROM enrollments WHERE account_id=$1",[s.id])).rows[0].id;
  for(const phase of ["PRE","POST"] as const){const id=await importInstrument(db,env,instrument(phase));
    const date=phase==="PRE"?"2031-01-01":"2031-01-03",hour=phase==="PRE"?"08:00":"08:20";
    const config={runId,phase,instrumentId:id,allowOwnerDraft:true,durationSeconds:2700,opensAt:`${date}T${hour}:00+07:00`,closesAt:`${date}T10:00:00+07:00`};
    await expect(configureAssessment(db,env,{...config,durationSeconds:1800})).rejects.toThrow("2700");
    await configureAssessment(db,env,config);
  }
  const f=learningFixture();await configureLearning(db,env,{runId,opensAt:"2031-01-02T08:00:00+07:00",closesAt:"2031-01-03T08:20:00+07:00",
    meetingWindows:[{opensAt:"2031-01-02T08:00:00+07:00",closesAt:"2031-01-02T09:30:00+07:00"},{opensAt:"2031-01-03T08:00:00+07:00",closesAt:"2031-01-03T08:20:00+07:00"}],
    package:{...f,fixture:false,version:"SYNTHETIC-protocol",evaluator:"UNAVAILABLE",reviewReference:"SYNTHETIC ONLY",prompts:Object.fromEntries(["HYDROSTATIC","PASCAL","ARCHIMEDES"].flatMap(c=>["ORIENTATION","REFLECTION"].map(s=>[`${c}:shared:${s}:0`,"SYNTHETIC prompt"])))}});
  dir=await mkdtemp(join(tmpdir(),"flubot-protocol-"));process.env.VIDEO_STORAGE_DIR=dir;
  await writeFile(join(dir,"Hukum Pascal.MP4"),Buffer.from("SYNTHETIC VIDEO BYTES"));
});
afterAll(async()=>{await db.pool.end();if(dir)await rm(dir,{recursive:true,force:true});delete process.env.VIDEO_STORAGE_DIR;});
it("pins the new protocol without converting legacy runs and rejects control enrollment",async()=>{
  await expect(provisionDevelopmentClass(db,env,{runCode:"protocol-synthetic",classCode:"protocol-class",teacherAccountId:teacher.id,fixture:false})).rejects.toThrow();
  await expect(provisionAccount(db,env,auth,{username:"protocol-control",password,role:"STUDENT",fixture:false,classId,group:"CONTROL"})).rejects.toThrow("experimental");
  await expect(db.pool.query("UPDATE enrollments SET study_group='CONTROL' WHERE id=$1",[enrollment])).rejects.toThrow();
  await expect(db.pool.query("UPDATE research_runs SET protocol_version=NULL WHERE id=$1",[runId])).rejects.toThrow();
});
it("stores seeded tier orders, keeps 8→9, protects pins, and never returns the seed/key",async()=>{
  pre=await startAttempt(db,env,student,enrollment,"PRE");
  expect(Date.parse(pre.deadline)-Date.parse(pre.serverNow)).toBe(2700000);
  expect(pre.resultsRestricted).toBe(true);
  const eight=pre.items.findIndex(i=>i.sourceNumber===8);expect(pre.items[eight+1].sourceNumber).toBe(9);
  const row=(await db.pool.query("SELECT * FROM assessment_attempts WHERE id=$1",[pre.id])).rows[0];
  expect(Object.keys(row.option_order)).toHaveLength(15);expect(row.shuffle_seed).toHaveLength(64);
  expect(JSON.stringify(pre)).not.toContain(row.shuffle_seed);expect(JSON.stringify(pre)).not.toContain('"key"');
  expect((await accessAttempt(db,env,student,pre.id)).items).toEqual(pre.items);
  await expect(db.pool.query("UPDATE assessment_attempts SET option_order='{}',revision=revision+1 WHERE id=$1",[pre.id])).rejects.toThrow();
  pre=await fill(pre);expect(pre.plan).toEqual([]);expect(pre.items).toEqual([]);
});
it("resumes P3 without exposing the overnight interval or resetting evidence",async()=>{
  clock="2031-01-02T08:10:00+07:00";let l=await startLearning(db,env,student,enrollment);
  l=await accessLearning(db,env,student,l.id,{action:"save",commandId:randomUUID(),questionId:l.questionId,revision:l.revision,evidence:{reflection:"SYNTHETIC persisted"}});
  clock="2031-01-02T19:00:00+07:00";expect((await accessLearning(db,env,student,l.id)).writable).toBe(false);
  clock="2031-01-03T08:01:00+07:00";const resumed=await accessLearning(db,env,student,l.id);expect(resumed.writable).toBe(true);expect(resumed.draft).toEqual(l.draft);expect(resumed.revision).toBe(l.revision);
});
it("allows scheduled POST without mastery but blocks student results and keys",async()=>{
  clock="2031-01-03T08:21:00+07:00";
  await schedules(db,env,teacher,{classId,opensAt:"2031-01-03T08:20:00+07:00",closesAt:"2031-01-03T10:00:00+07:00"});
  post=await startAttempt(db,env,student,enrollment,"POST");expect(post.treatmentComplete).toBe(false);
  const openVideo=enrichmentHttp(db,env,async()=>student);expect((await openVideo(new Request(`http://localhost/api/enrichment?attempt=${post.id}`))).status).toBe(403);
  post=await fill(post);await expect(posttestOutcome(db,env,student,post.id)).rejects.toMatchObject({code:"FORBIDDEN"});
});
it("serves optional local video only after owned POST, supports ranges and rejects symlinks",async()=>{
  const h=enrichmentHttp(db,env,async()=>student),base=`http://localhost/api/enrichment?attempt=${post.id}`;
  expect((await h(new Request(`http://localhost/api/enrichment?attempt=${pre.id}`))).status).toBe(403);
  const entries=await (await h(new Request(base))).json();expect(entries.data.filter((v:{available:boolean})=>v.available)).toHaveLength(1);
  const r=await h(new Request(base+"&video=pascal",{headers:{range:"bytes=0-8"}}));expect(r.status).toBe(206);expect(await r.text()).toBe("SYNTHETIC");
  expect((await h(new Request(base+"&video=pascal",{method:"HEAD"}))).headers.get("content-length")).toBe("21");
  expect((await h(new Request(base+"&video=../secret"))).status).toBe(404);
  expect((await enrichmentHttp(db,env,async()=>({...student,id:randomUUID()}))(new Request(base))).status).toBe(404);
  await symlink(join(dir,"Hukum Pascal.MP4"),join(dir,"Tekanan.MP4"));expect((await h(new Request(base+"&video=pressure"))).status).toBe(404);
  expect((await accessAttempt(db,env,student,post.id)).revision).toBe(post.revision);
});
