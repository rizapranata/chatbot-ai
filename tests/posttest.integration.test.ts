import { seedLegacySchedules } from "./support/legacy-schedules";
import {beforeAll,afterAll,describe,it,expect} from 'vitest';
import {randomUUID} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {parseEnvironment,requireDevelopmentDatabase} from '../src/config/env';
import {createDatabase} from '../src/server/db/connection';
import {fixtureIds as ids} from '../fixtures/development/foundation';
import {assessmentFixture} from '../fixtures/development/assessment';
import {syntheticPdf} from '../fixtures/development/pdf';
import {importInstrument,configureAssessment} from '../src/server/assessment/admin';
import {accessAttempt,startAttempt} from '../src/server/assessment/service';
import {score} from '../src/server/assessment/scoring';
import {schedules} from '../src/server/assessment/schedule';
import {importMaterial,publishMaterial,buildIndex,bindIndex} from '../src/server/materials/admin';
import {importPosttestContent} from '../src/server/assessment/posttest-content';
import {posttestOutcome,startFollowup,accessFollowup,closeDueFollowups} from '../src/server/assessment/posttest';
import {posttestHttp} from '../src/server/assessment/posttest-http';
import type {AttemptView} from '../src/features/assessment/contracts';
const env=parseEnvironment(process.env);requireDevelopmentDatabase(env);
if(!new URL(env.DATABASE_URL).pathname.startsWith('/flubot_test_'))throw new Error('Fresh dedicated test database required');
const db=createDatabase(env),actor={id:ids.student,username:'fixture-student',role:'STUDENT' as const,expiresAt:'2099-01-01T00:00:00Z'},teacher={...actor,id:ids.teacher,role:'TEACHER' as const},researcher={...actor,id:ids.researcher,role:'RESEARCHER' as const};
let instrumentId:string,indexId:string,sourceId:string,dir:string;
const quote='SYNTHETIC FIXTURE alternate observation. Software test only, no physics content.';
beforeAll(async()=>{
 expect((await db.pool.query("SELECT tablename FROM pg_tables WHERE schemaname='public'")).rowCount).toBe(0);
 for(const script of ['migrate','fixtures'])execFileSync(process.execPath,['--import','tsx',`scripts/${script}.ts`],{env:process.env,stdio:'pipe'});
 instrumentId=await importInstrument(db,env,assessmentFixture());
 dir=await mkdtemp(join(tmpdir(),'flubot-stage9-'));process.env.MATERIAL_STORAGE_DIR=dir;
 const path=join(dir,'fixture.pdf');await writeFile(path,syntheticPdf([quote]));
 const doc=await importMaterial(db,env,{path,code:'fixture-posttest',version:1,title:'SYNTHETIC',fixture:true,purpose:'MATERIAL',importedBy:'fixture',pageMap:[{page:1,concept:'HYDROSTATIC',stages:['REFLECTION','APPLICATION']}]});
 await publishMaterial(db,env,{documentId:doc.id,reviewedBy:'fixture',expertEvidence:['SYNTHETIC ONLY'],reviewedPages:[1],formulasChecked:true,extractionMatchesSource:true,noAssessmentKeys:true,approvedForStudentMaterial:true});
 indexId=(await buildIndex(db,env,{code:'fixture-posttest',version:1,documentIds:[doc.id],fixture:true,model:'fixture',digest:'a'.repeat(64),dimensions:3},{embed:async texts=>texts.map(()=>[1,0,0])})).indexId;
 sourceId=(await db.pool.query('SELECT id FROM material_chunks WHERE index_id=$1',[indexId])).rows[0].id;
});
afterAll(async()=>{await db.pool.end();if(dir)await rm(dir,{recursive:true,force:true});});
async function setup(){
 const run=randomUUID(),classId=randomUUID(),enrollmentId=randomUUID();
 await db.pool.query('INSERT INTO research_runs(id,code,is_fixture) VALUES($1,$2,true)',[run,run]);
 await db.pool.query("INSERT INTO classes(id,research_run_id,teacher_account_id,code,is_fixture) VALUES($1,$2,$3,'fixture-stage9',true)",[classId,run,ids.teacher]);
 await db.pool.query("INSERT INTO enrollments(id,account_id,class_id,research_run_id,study_group,is_fixture) VALUES($1,$2,$3,$4,'EXPERIMENTAL',true)",[enrollmentId,actor.id,classId,run]);
 const config={runId:run,instrumentId,durationSeconds:120,opensAt:new Date(Date.now()-1000).toISOString(),closesAt:new Date(Date.now()+3600000).toISOString()};
 for(const phase of ['PRE','POST'])await configureAssessment(db,env,{...config,phase});
 const pack=assessmentFixture();
 await db.pool.query("INSERT INTO assessment_attempts(enrollment_id,phase,instrument_id,item_order,started_at,deadline,status,results,finalized_at) VALUES($1,'PRE',$2,$3,now()-interval '2 minutes',now()-interval '1 minute','SUBMITTED',$4,now()-interval '1 minute')",[enrollmentId,instrumentId,JSON.stringify(pack.items.map(i=>i.id)),JSON.stringify(score(pack,{},'v2'))]);
 await seedLegacySchedules(db,run);
 return {run,classId,enrollmentId,release:{classId,opensAt:config.opensAt,closesAt:config.closesAt}};
}
async function submitPost(s:Awaited<ReturnType<typeof setup>>,confident=true){
 await schedules(db,env,teacher,s.release);let a=await startAttempt(db,env,actor,s.enrollmentId,'POST');
 for(let i=0;i<a.items.length;i++){
  if(i)a=await accessAttempt(db,env,actor,a.id,{action:'navigate',revision:a.revision,index:i});
  a=await accessAttempt(db,env,actor,a.id,{action:'save',revision:a.revision,itemId:a.items[i].id,response:{answer:'b',reason:'s',confident}});
 }
 return accessAttempt(db,env,actor,a.id,{action:'submit',revision:a.revision});
}
async function install(s:Awaited<ReturnType<typeof setup>>,duration=60){
 await bindIndex(db,env,s.run,indexId);
 return importPosttestContent(db,env,{runId:s.run,instrumentId,version:'fixture-v1',fixture:true,validation:{expertApproval:'SYNTHETIC ONLY',approvedAt:new Date().toISOString(),evidenceReference:'fixture only'},discussions:[{itemId:'slot-1',explanation:{sourceId,text:quote}}],reinforcement:[{concept:'HYDROSTATIC',content:{sourceId,text:quote}}],alternatives:[{concept:'HYDROSTATIC',phenomenon:{sourceId,text:quote},activity:{sourceId,text:quote},durationSeconds:duration,items:assessmentFixture().items.slice(0,2).map((i,n)=>({...i,id:'alternative-'+n,prompt:'SYNTHETIC ALTERNATE '+n}))}]});
}
describe('stage9 posttest and separate followup',()=>{
 it('requires class release, allows incomplete treatment, pins order and immutable snapshot',async()=>{
  const s=await setup();await expect(startAttempt(db,env,actor,s.enrollmentId,'POST')).rejects.toMatchObject({code:'ASSESSMENT_BLOCKED'});
  await schedules(db,env,teacher,s.release);
  const a=await startAttempt(db,env,actor,s.enrollmentId,'POST');expect(a.treatmentComplete).toBe(false);
  expect((await accessAttempt(db,env,actor,a.id)).items).toEqual(a.items);
  const pre=(await db.pool.query("SELECT item_order FROM assessment_attempts WHERE enrollment_id=$1 AND phase='PRE'",[s.enrollmentId])).rows[0];expect(a.items.map(i=>i.id)).not.toEqual(pre.item_order);
  await expect(db.pool.query("UPDATE assessment_attempts SET treatment_snapshot='{}',revision=revision+1 WHERE id=$1",[a.id])).rejects.toThrow();
  await expect(posttestOutcome(db,env,actor,a.id)).rejects.toMatchObject({code:'ASSESSMENT_BLOCKED'});
 });
 it('enforces role, class, window, immutable release and researcher scope',async()=>{
  const s=await setup();await expect(schedules(db,env,actor,s.release)).rejects.toMatchObject({code:'FORBIDDEN'});
  await expect(schedules(db,env,{...teacher,id:ids.researcher},s.release)).rejects.toMatchObject({code:'NOT_FOUND'});
  await expect(schedules(db,env,teacher,{...s.release,closesAt:'2099-01-01T00:00:00Z'})).rejects.toMatchObject({code:'ASSESSMENT_BLOCKED'});
  await Promise.all([schedules(db,env,teacher,s.release),schedules(db,env,researcher,s.release)]);
  await expect(schedules(db,env,teacher,{...s.release,opensAt:new Date().toISOString()})).rejects.toMatchObject({code:'REVISION_CONFLICT'});
  const http=posttestHttp(db,env,'http://localhost',async()=>teacher,'schedule');
  expect((await http(new Request('http://localhost/api/posttest-schedules',{method:'POST',headers:{origin:'https://evil.invalid'},body:JSON.stringify(s.release)}))).status).toBe(403);
  expect((await posttestHttp(db,env,'http://localhost',async()=>null,'schedule')(new Request('http://localhost'))).status).toBe(401);
 });
 it('missing content waits, cross participant denied, immutable primary result never replaced',async()=>{
  const s=await setup(),post=await submitPost(s);const result=await posttestOutcome(db,env,actor,post.id);
  expect(result.discussionStatus).toBe('WAITING_CONTENT');expect(result.concepts.every(c=>c.status==='WAITING_CONTENT')).toBe(true);
  expect(JSON.stringify(result)).not.toMatch(/"key"|"subtype"/);
  expect(result.concepts[0]).toMatchObject({preCategory:"LK",postCategory:"MSC"});
  await expect(startFollowup(db,env,actor,post.id,'HYDROSTATIC')).rejects.toMatchObject({code:'ASSESSMENT_BLOCKED'});
  await expect(posttestOutcome(db,env,{...actor,id:ids.teacher},post.id)).rejects.toMatchObject({code:'NOT_FOUND'});
  await expect(db.pool.query("UPDATE assessment_attempts SET results='{}',revision=revision+1 WHERE id=$1",[post.id])).rejects.toThrow();
 });
 it('one followup of two three-tier items per concept despite double clicks; main result unchanged',async()=>{
  const s=await setup(),post=await submitPost(s);await install(s);
  const original=(await db.pool.query('SELECT results FROM assessment_attempts WHERE id=$1',[post.id])).rows[0].results;
  const outcome=await posttestOutcome(db,env,actor,post.id);expect(outcome.discussions).toHaveLength(1);expect(outcome.concepts[0].status).toBe('READY');
  const [a,b]=await Promise.all([startFollowup(db,env,actor,post.id,'HYDROSTATIC'),startFollowup(db,env,actor,post.id,'HYDROSTATIC')]);expect(a.id).toBe(b.id);expect(a.items).toHaveLength(2);expect(JSON.stringify(a)).not.toMatch(/"key"|"category"/);
  await expect(accessFollowup(db,env,actor,a.id,{action:'submit',revision:0})).rejects.toMatchObject({code:'INCOMPLETE_RESPONSE'});
  await expect(accessFollowup(db,env,{...actor,id:ids.teacher},a.id)).rejects.toMatchObject({code:'NOT_FOUND'});
  let next:AttemptView=await accessFollowup(db,env,actor,a.id,{action:'save',revision:0,itemId:a.items[0].id,response:{answer:'a',reason:'r',confident:true}});
  await expect(accessFollowup(db,env,actor,a.id,{action:'navigate',revision:next.revision,index:14})).rejects.toMatchObject({code:'INVALID_INPUT'});
  const saves=await Promise.allSettled([true,false].map(confident=>accessFollowup(db,env,actor,a.id,{action:'save',revision:next.revision,itemId:a.items[0].id,response:{answer:'a',reason:'r',confident}})));
  expect(saves.filter(r=>r.status==='fulfilled')).toHaveLength(1);
  next=await accessFollowup(db,env,actor,a.id);
  next=await accessFollowup(db,env,actor,a.id,{action:'navigate',revision:next.revision,index:1});
  next=await accessFollowup(db,env,actor,a.id,{action:'save',revision:next.revision,itemId:a.items[1].id,response:{answer:'b',reason:'s',confident:true}});
  next=await accessFollowup(db,env,actor,a.id,{action:'submit',revision:next.revision});expect(next.status).toBe('SUBMITTED');
  expect((await startFollowup(db,env,actor,post.id,'HYDROSTATIC')).id).toBe(a.id);
  expect((await posttestOutcome(db,env,actor,post.id)).concepts[0].message).toContain('guru');
  expect((await db.pool.query('SELECT results FROM assessment_attempts WHERE id=$1',[post.id])).rows[0].results).toEqual(original);
  await expect(db.pool.query("UPDATE followup_attempts SET results='{}',revision=revision+1 WHERE id=$1",[a.id])).rejects.toThrow();
 });
 it('LK receives reinforcement, not followup or promotion; worker closes abandoned followup',async()=>{
  const lk=await setup(),post=await submitPost(lk,false);await install(lk);
  const out=await posttestOutcome(db,env,actor,post.id);expect(out.concepts[0]).toMatchObject({activity:'Penguatan',status:'AVAILABLE',activityText:quote});
  await expect(startFollowup(db,env,actor,post.id,'HYDROSTATIC')).rejects.toMatchObject({code:'ASSESSMENT_BLOCKED'});
  const s=await setup(),msc=await submitPost(s);await install(s,1);const a=await startFollowup(db,env,actor,msc.id,'HYDROSTATIC');
  await new Promise(r=>setTimeout(r,1100));await Promise.all([closeDueFollowups(db,env),closeDueFollowups(db,env)]);
  expect((await accessFollowup(db,env,actor,a.id,{action:'submit',revision:0})).status).toBe('TIMED_OUT');
 });
});
