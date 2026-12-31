import { beforeAll,afterAll,it,expect } from 'vitest';
import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { parseEnvironment,requireDevelopmentDatabase } from '../src/config/env';
import { createDatabase } from '../src/server/db/connection';
import { fixtureIds as foundationIds } from '../fixtures/development/foundation';
import { assessmentFixture } from '../fixtures/development/assessment';
import { learningFixture } from '../fixtures/development/learning';
import { importInstrument } from '../src/server/assessment/admin';
import { score } from '../src/server/assessment/scoring';
import { buildPlan } from '../src/server/learning/plan';
import { initialState } from '../src/server/learning/machine';
import { readMonitoring,addNote,identities,participantCode } from '../src/server/monitoring/service';
import { monitoringHttp } from '../src/server/monitoring/http';
import { exportCsv } from '../src/server/monitoring/export';
import { readScopedAccount } from '../src/server/services/access';
const ids = { ...foundationIds };
const env=parseEnvironment(process.env);requireDevelopmentDatabase(env);
if(!new URL(env.DATABASE_URL).pathname.startsWith('/flubot_test_'))throw new Error('Dedicated empty test database required');
const db=createDatabase(env),actor={id:ids.teacher,role:'TEACHER' as const,username:'fixture-teacher',expiresAt:'2099-01-01T00:00:00Z'};
const researcher={...actor,id:ids.researcher,role:'RESEARCHER' as const},student={...actor,id:ids.student,role:'STUDENT' as const};
const other={...actor,id:randomUUID()},otherClass=randomUUID(),emptyEnrollment=randomUUID(),session=randomUUID(),origin='http://localhost:3000';
let code=participantCode(ids.enrollment);
beforeAll(async()=>{
 expect((await db.pool.query("SELECT tablename FROM pg_tables WHERE schemaname='public'")).rowCount).toBe(0);
 for(const script of ['migrate','fixtures'])execFileSync(process.execPath,['--import','tsx',`scripts/${script}.ts`],{env:process.env,stdio:'pipe'});
 // Preserve the locked foundation fixture; prepare all new members before history.
 const freshClass=randomUUID(),freshEnrollment=randomUUID(),freshRun=randomUUID();
 await db.pool.query("INSERT INTO research_runs(id,code,is_fixture) VALUES($1,'monitoring-fresh',true)",[freshRun]);
 await db.pool.query("INSERT INTO classes(id,research_run_id,teacher_account_id,code,is_fixture) VALUES($1,$2,$3,'monitoring-fresh',true)",[freshClass,freshRun,ids.teacher]);
 await db.pool.query("INSERT INTO enrollments(id,account_id,class_id,research_run_id,study_group,is_fixture) VALUES($1,$2,$3,$4,'EXPERIMENTAL',true)",[freshEnrollment,ids.student,freshClass,freshRun]);
 Object.assign(ids,{classroom:freshClass,enrollment:freshEnrollment,run:freshRun});
 code=participantCode(ids.enrollment);
 await db.pool.query("INSERT INTO accounts(id,username,role,is_fixture) VALUES($1,'other-teacher','TEACHER',true)",[other.id]);
 await db.pool.query("INSERT INTO classes(id,research_run_id,teacher_account_id,code,is_fixture) VALUES($1,$2,$3,'other',true)",[otherClass,ids.run,other.id]);
 const extra=randomUUID();await db.pool.query("INSERT INTO accounts(id,username,role,is_fixture) VALUES($1,'empty-student','STUDENT',true)",[extra]);
 await db.pool.query("INSERT INTO enrollments(id,account_id,class_id,research_run_id,study_group,is_fixture) VALUES($1,$2,$3,$4,'CONTROL',true)",[emptyEnrollment,extra,ids.classroom,ids.run]);
 const pack=assessmentFixture(),instrument=await importInstrument(db,env,pack),pre=randomUUID();
 const responses=Object.fromEntries(pack.items.map(i=>[i.id,{answer:'a',reason:'r',confident:true}])),results=score(pack,responses,'v2');
 for(const phase of ['PRE','POST'])await db.pool.query("INSERT INTO assessment_attempts(id,enrollment_id,phase,instrument_id,item_order,responses,status,results,started_at,deadline,finalized_at) VALUES($1,$2,$3,$4,$5,$6,'SUBMITTED',$7,now()-interval '2 minutes',now()-interval '1 minute',now()-interval '1 minute')",[phase==='PRE'?pre:randomUUID(),ids.enrollment,phase,instrument,JSON.stringify(pack.items.map(i=>i.id)),JSON.stringify(responses),JSON.stringify(results)]);
 const config=randomUUID(),payload=learningFixture(),plan=buildPlan(results,payload),state=initialState(plan,new Date().toISOString());
 // Historical source marker verifies export preservation without implementing unavailable fallback content.
 Object.assign(state,{source_data:'cadangan',restart_count:0});
 await db.pool.query("INSERT INTO learning_configs(id,run_id,fixture,payload,opens_at,closes_at) VALUES($1,$2,true,$3,now(),now()+interval '1 hour')",[config,ids.run,JSON.stringify(payload)]);
 await db.pool.query('INSERT INTO learning_sessions(id,enrollment_id,pretest_id,config_id,plan,state) VALUES($1,$2,$3,$4,$5,$6)',[session,ids.enrollment,pre,config,JSON.stringify(plan),JSON.stringify(state)]);
 await db.pool.query('INSERT INTO learning_events(session_id,command_id,command_hash,revision,payload) VALUES($1,$2,$3,1,$4)',[session,randomUUID(),'fixture',JSON.stringify({stage:'INVESTIGATION',source_data:'cadangan',at:'2026-12-10T00:01:00Z',stageEnteredAt:'2026-12-10T00:00:00Z',evidence:{video:{status:'LINK_OPENED',method:'EXTERNAL_LINK'}}})]);
 await db.pool.query("INSERT INTO dialogue_turns(session_id,command_id,command_hash,revision,question_id,message,status,reply,mode,audit) VALUES($1,$2,'fixture',1,'question','SYNTHETIC question','DONE','SYNTHETIC reply','FALLBACK',$3)",[session,randomUUID(),JSON.stringify({actorId:ids.student,authSessionId:'secret-session',expiresAt:'2099',promptVersion:'fixture-v1',failure:'timeout',sources:[],support:['hint'],latencyMs:50})]);
});
afterAll(async()=>{await db.pool.end();});
it('AC13: teacher scope, researcher scope, student denial, and private account linkage',async()=>{
 expect((await readMonitoring(db,actor,ids.classroom)).participants).toHaveLength(2);
 await expect(readMonitoring(db,other,ids.classroom)).rejects.toMatchObject({status:404});
 await expect(readMonitoring(db,actor,otherClass)).rejects.toMatchObject({status:404});
 expect((await readMonitoring(db,researcher,otherClass)).participants).toHaveLength(0);
 await expect(readMonitoring(db,student,ids.classroom)).rejects.toMatchObject({status:403});
 await expect(readMonitoring(db,null,ids.classroom)).rejects.toMatchObject({status:401});
 await expect(readScopedAccount(db,actor,ids.student)).rejects.toMatchObject({status:404});
});
it('AC12: export matches database, retains incomplete participants, sources, video evidence and each AI mode',async()=>{
 const data=await readMonitoring(db,actor,ids.classroom),p=data.participants.find(p=>p.code===code)!;
 const raw=(await db.pool.query('SELECT state FROM learning_sessions WHERE id=$1',[session])).rows[0];
 expect(p.learning?.state).toEqual(raw.state);expect(p.turns[0].ai_mode).toBe('FALLBACK');
 expect(p.turns[0].audit).toEqual({promptVersion:'fixture-v1',failure:'timeout',sources:[],support:['hint'],latencyMs:50});
 expect(JSON.stringify(data)).not.toMatch(/secret-session|actorId|authSessionId|fixture-student/);
 expect(p.flags.analysis_eligible).toBe(true);
 expect(data.participants.find(p=>p.code===participantCode(emptyEnrollment))?.flags.analysis_eligible).toBe(false);
 const csv=exportCsv(data,'tests');expect(csv.match(/NOT_STARTED/g)).toHaveLength(2);expect(csv.match(/SUBMITTED/g)).toHaveLength(30);
 expect(exportCsv(data,'summary')).toContain('cadangan');expect(JSON.stringify(data)).toContain('EXTERNAL_LINK');
 const dbTests=(await db.pool.query('SELECT responses,results FROM assessment_attempts WHERE enrollment_id=$1',[ids.enrollment])).rows;
 expect(p.tests.map(t=>({responses:t.responses,results:t.results}))).toEqual(dbTests);
});
it('notes are idempotent, flagged, scope checked and cannot mutate stages or tests',async()=>{
 const before=(await db.pool.query('SELECT state,revision FROM learning_sessions WHERE id=$1',[session])).rows[0];
 const v={classId:ids.classroom,code,commandId:randomUUID(),kind:'TECHNICAL',body:'SYNTHETIC reconnect'};
 const [a,b]=await Promise.all([addNote(db,actor,v),addNote(db,actor,v)]);expect(a).toEqual(b);
 await expect(addNote(db,actor,{...v,body:'changed'})).rejects.toMatchObject({status:409});
 await expect(addNote(db,actor,{...v,commandId:randomUUID(),stage:'APPLICATION'})).rejects.toMatchObject({status:400});
 await expect(addNote(db,actor,{...v,code:participantCode(emptyEnrollment),commandId:randomUUID(),kind:'CONCEPT_ASSISTANCE'})).rejects.toMatchObject({status:403});
 await expect(addNote(db,other,{...v,commandId:randomUUID()})).rejects.toMatchObject({status:404});
 await addNote(db,researcher,{...v,commandId:randomUUID(),kind:'CONCEPT_ASSISTANCE'});
 await addNote(db,actor,{...v,commandId:randomUUID(),kind:'CONCEPT_ASSISTANCE'});
 const p=(await readMonitoring(db,actor,ids.classroom)).participants.find(p=>p.code===code)!;
 expect(p.flags).toMatchObject({analysis_eligible:true,teacher_assistance:true,concept_assistance:true});
 expect((await db.pool.query('SELECT state,revision FROM learning_sessions WHERE id=$1',[session])).rows[0]).toEqual(before);
});
it('identity links stay researcher-only and outside all default exports',async()=>{
 await identities(db,researcher,ids.classroom,{code,name:'SYNTHETIC PRIVATE NAME'});
 expect(await identities(db,researcher,ids.classroom)).toContainEqual({code,name:'SYNTHETIC PRIVATE NAME'});
 await expect(identities(db,actor,ids.classroom)).rejects.toMatchObject({status:403});
 const data=await readMonitoring(db,researcher,ids.classroom);
 for(const result of [JSON.stringify(data),exportCsv(data,'tests'),exportCsv(data,'summary')])expect(result).not.toContain('SYNTHETIC PRIVATE NAME');
});
it('HTTP enforces export scope, CSRF, authentication, no-store and attachment formats',async()=>{
 const req=(query:string,method='GET',body?:unknown,from=origin)=>new Request(`${origin}/api/monitoring?classId=${ids.classroom}&kind=${query}`,{method,headers:{origin:from,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});
 for(const kind of ['tests','summary','audit']){
  const denied=await monitoringHttp(db,origin,async()=>other)(req(kind));expect(denied.status).toBe(404);
  const allowed=await monitoringHttp(db,origin,async()=>actor)(req(kind));expect(allowed.status).toBe(200);expect(allowed.headers.get('Cache-Control')).toBe('no-store');expect(allowed.headers.get('Content-Disposition')).toContain('attachment');
 }
 expect((await monitoringHttp(db,origin,async()=>null)(req('view'))).status).toBe(401);
 expect((await monitoringHttp(db,origin,async()=>actor)(req('note','POST',{},'https://other.invalid'))).status).toBe(403);
 expect((await monitoringHttp(db,origin,async()=>actor)(req('identities'))).status).toBe(403);
});
