import { seedLegacySchedules } from "./support/legacy-schedules";
import { randomUUID, randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import { beforeAll, afterAll, describe, it, expect } from "vitest";
import { parseEnvironment, requireDevelopmentDatabase } from "../src/config/env";
import { createDatabase } from "../src/server/db/connection";
import { fixtureIds as ids } from "../fixtures/development/foundation";
import { provisionAccount } from "../src/server/auth/provision";
import { createClass, listClasses, classDetail, addParticipants, searchStudents } from "../src/server/classes/service";
import { classesHttp } from "../src/server/classes/http";
import { readDashboard } from "../src/server/services/dashboard";
import { listAssessments, startAttempt, accessAttempt } from "../src/server/assessment/service";
import { importInstrument, configureAssessment } from "../src/server/assessment/admin";
import { assessmentFixture } from "../fixtures/development/assessment";
import { schedules } from "../src/server/assessment/schedule";
const env=parseEnvironment(process.env);requireDevelopmentDatabase(env);
if(!new URL(env.DATABASE_URL).pathname.startsWith('/flubot_test_'))throw Error('Dedicated test database required');
const db=createDatabase(env), researcher={id:ids.researcher,username:'fixture-researcher',role:'RESEARCHER' as const,expiresAt:'2099-01-01T00:00:00Z'};
const teacher={...researcher,id:ids.teacher,role:'TEACHER' as const}, student={...researcher,id:ids.student,role:'STUDENT' as const};
const run=randomUUID(), otherTeacher={...teacher,id:randomUUID()};
let classroom:string,otherClass:string,instrument:string;
const password=randomBytes(24).toString('hex');
beforeAll(async()=>{
 expect((await db.pool.query("SELECT tablename FROM pg_tables WHERE schemaname='public'")).rowCount).toBe(0);
 for(const script of ['migrate','fixtures'])execFileSync(process.execPath,['--import','tsx',`scripts/${script}.ts`],{env:process.env,stdio:'pipe'});
 for(const [username,role] of [['fixture-teacher','TEACHER'],['fixture-student','STUDENT'],['fixture-researcher','RESEARCHER']])await provisionAccount(db,env,{AUTH_BASE_URL:'http://localhost:3110',AUTH_SECRET:randomBytes(48).toString('hex')},{username,role,password});
 await db.pool.query("INSERT INTO research_runs(id,code,is_fixture) VALUES($1,'Kelola kelas test',true)",[run]);
 instrument=await importInstrument(db,env,assessmentFixture());
});
afterAll(async()=>{await db.pool.end();});
describe('Kelola Kelas isolated database',()=>{
 it('creates a named class and audits without accounts or schedules',async()=>{
  const before=(await db.pool.query('SELECT id,auth_user_id FROM accounts ORDER BY id')).rows;
  classroom=(await createClass(db,researcher,{name:'Kelas Uji A',researchRunId:run,teacherAccountId:teacher.id})).id;
  otherClass=(await createClass(db,researcher,{name:'Kelas Uji B',researchRunId:run,teacherAccountId:teacher.id})).id;
  expect((await db.pool.query('SELECT id,auth_user_id FROM accounts ORDER BY id')).rows).toEqual(before);
  expect((await db.pool.query('SELECT * FROM posttest_releases')).rows).toHaveLength(0);
  expect((await db.pool.query("SELECT * FROM provisioning_audits WHERE action='CLASS_CREATED'")).rows).toHaveLength(2);
 });
 it('scopes assigned teachers and denies other teachers and students',async()=>{
  expect((await listClasses(db,teacher)).classes.some(c=>c.id===classroom)).toBe(true);
  expect((await classDetail(db,teacher,classroom)).name).toBe('Kelas Uji A');
  await expect(classDetail(db,otherTeacher,classroom)).rejects.toMatchObject({status:404});
  await expect(classDetail(db,student,classroom)).rejects.toMatchObject({status:403});
  await expect(createClass(db,teacher,{})).rejects.toMatchObject({status:403});
 });
 it('adds an existing student concurrently once and preserves credentials and old membership',async()=>{
  const before=(await db.pool.query('SELECT * FROM auth_credential ORDER BY id')).rows;
  const old=(await db.pool.query('SELECT * FROM enrollments WHERE account_id=$1',[student.id])).rows;
  const input={accountIds:[student.id,student.id],group:'EXPERIMENTAL'};
  const outcomes=await Promise.all([addParticipants(db,researcher,classroom,input),addParticipants(db,researcher,classroom,input)]);
  expect(outcomes.reduce((sum,o)=>sum+o.added,0)).toBe(1);
  expect((await db.pool.query('SELECT * FROM auth_credential ORDER BY id')).rows).toEqual(before);
  expect((await db.pool.query('SELECT * FROM enrollments WHERE id=$1',[old[0].id])).rows[0]).toEqual(old[0]);
  const dash=await readDashboard(db,student);
  expect(dash.role==='STUDENT' && dash.memberships.some(m=>m.classCode==='Kelas Uji A')).toBe(true);
  expect((await classDetail(db,teacher,classroom)).members[0].username).toBe('fixture-student');
 });
 it('rejects conflicts without moving or overwriting history',async()=>{
  await expect(addParticipants(db,researcher,otherClass,{accountIds:[student.id],group:'CONTROL'})).rejects.toMatchObject({code:'CLASS_MEMBERSHIP_CONFLICT'});
  expect((await searchStudents(db,researcher,otherClass,'fixture-student'))[0].reason).toContain('kelas lain');
  expect((await classDetail(db,researcher,otherClass)).participants).toBe(0);
  const audit=(await db.pool.query("SELECT * FROM provisioning_audits WHERE action='CLASS_PARTICIPANTS_ADDED'")).rows;
  expect(audit).toHaveLength(1);
 });
 it('rejects anonymous, student, teacher mutations and cross-origin requests at HTTP boundary',async()=>{
  for(const [actor,status] of [[null,401],[student,403],[teacher,403]] as const){
   const handler=classesHttp(db,'http://localhost',async()=>actor,classroom);
   const response=await handler(new Request('http://localhost/api/class-management/'+classroom,{method:'POST',headers:{origin:'http://localhost','content-type':'application/json'},body:JSON.stringify({accountIds:[student.id],group:'EXPERIMENTAL'})}));
   expect(response.status).toBe(status);
  }
  const handler=classesHttp(db,'http://localhost',async()=>researcher);
  expect((await handler(new Request('http://localhost/api/class-management',{method:'POST',headers:{origin:'https://other.invalid','content-type':'application/json'},body:'{}'}))).status).toBe(403);
 });
 it('validates membership batches and protocol without partial writes',async()=>{
  const before=(await classDetail(db,researcher,classroom)).participants;
  await expect(addParticipants(db,researcher,classroom,{accountIds:[student.id,randomUUID()],group:'EXPERIMENTAL'})).rejects.toMatchObject({code:'CLASS_ASSIGNMENT_INVALID'});
  const protocolRun=randomUUID();
  await db.pool.query("INSERT INTO research_runs(id,code,is_fixture,protocol_version) VALUES($1,'approved-test',true,'confirmation-2026-12-15')",[protocolRun]);
  const protocolClass=await createClass(db,researcher,{name:'Protokol uji',researchRunId:protocolRun,teacherAccountId:teacher.id});
  await expect(addParticipants(db,researcher,protocolClass.id,{accountIds:[student.id],group:'CONTROL'})).rejects.toMatchObject({code:'CLASS_GROUP_INVALID'});
  expect((await classDetail(db,researcher,classroom)).participants).toBe(before);
  await expect(createClass(db,researcher,{name:' ',researchRunId:run,teacherAccountId:teacher.id})).rejects.toMatchObject({code:'INVALID_INPUT'});
 });
 it('keeps server schedule and pretest prerequisites; old attempts survive repeated additions',async()=>{
  const enrollment=(await db.pool.query('SELECT id FROM enrollments WHERE account_id=$1 AND class_id=$2',[student.id,classroom])).rows[0].id;
  expect((await listAssessments(db,env,student)).find(e=>e.enrollmentId===enrollment&&e.phase==='PRE')?.reason).toBe('Kelas belum dijadwalkan untuk tes ini.');
  await expect(startAttempt(db,env,student,enrollment,'PRE')).rejects.toMatchObject({code:'ASSESSMENT_BLOCKED'});
  const config={runId:run,instrumentId:instrument,durationSeconds:120,opensAt:new Date(Date.now()-1000).toISOString(),closesAt:new Date(Date.now()+3600000).toISOString()};
  for(const phase of ['PRE','POST'])await configureAssessment(db,env,{...config,phase});
  await seedLegacySchedules(db,run);
  await schedules(db,env,teacher,{classId:classroom,opensAt:config.opensAt,closesAt:config.closesAt});
  expect((await listAssessments(db,env,student)).find(e=>e.enrollmentId===enrollment&&e.phase==='POST')?.reason).toBe('Selesaikan pretest terlebih dahulu.');
  await expect(startAttempt(db,env,student,enrollment,'POST')).rejects.toMatchObject({code:'ASSESSMENT_BLOCKED'});
  const pre=await startAttempt(db,env,student,enrollment,'PRE');
  const before=(await db.pool.query('SELECT * FROM assessment_attempts WHERE id=$1',[pre.id])).rows;
  await expect(addParticipants(db,researcher,classroom,{accountIds:[student.id],group:'CONTROL'})).rejects.toMatchObject({code:'CLASS_LOCKED'});
  expect((await db.pool.query('SELECT * FROM assessment_attempts WHERE id=$1',[pre.id])).rows).toEqual(before);
  expect((await db.pool.query('SELECT study_group FROM enrollments WHERE id=$1',[enrollment])).rows[0].study_group).toBe('EXPERIMENTAL');
  let current=pre;
  for (let index=0;index<current.items.length;index++) {
    if(index) current=await accessAttempt(db,env,student,pre.id,{action:'navigate',revision:current.revision,index});
    const item=current.items[index];
    current=await accessAttempt(db,env,student,pre.id,{action:'save',revision:current.revision,itemId:item.id,response:{answer:item.answers[0].id,reason:item.reasons[0].id,confident:true}});
  }
  await accessAttempt(db,env,student,pre.id,{action:'submit',revision:current.revision});
  const completed=(await db.pool.query('SELECT * FROM assessment_attempts WHERE id=$1',[pre.id])).rows;
  await expect(addParticipants(db,researcher,classroom,{accountIds:[student.id],group:'EXPERIMENTAL'})).rejects.toMatchObject({code:'CLASS_LOCKED'});
  expect((await db.pool.query('SELECT * FROM assessment_attempts WHERE id=$1',[pre.id])).rows).toEqual(completed);
  const closedRun=randomUUID();
  await db.pool.query("INSERT INTO research_runs(id,code,is_fixture) VALUES($1,'closed-window-test',true)",[closedRun]);
  const closedClass=await createClass(db,researcher,{name:'Jadwal lampau',researchRunId:closedRun,teacherAccountId:teacher.id});
  await addParticipants(db,researcher,closedClass.id,{accountIds:[student.id],group:'EXPERIMENTAL'});
  const closedEnrollment=(await db.pool.query('SELECT id FROM enrollments WHERE class_id=$1',[closedClass.id])).rows[0].id;
  await configureAssessment(db,env,{...config,runId:closedRun,phase:'PRE',opensAt:new Date(Date.now()-7200000).toISOString(),closesAt:new Date(Date.now()-3600000).toISOString()});
  await configureAssessment(db,env,{...config,runId:closedRun,phase:'POST'});
  await seedLegacySchedules(db,closedRun);
  await db.pool.query("INSERT INTO assessment_attempts(enrollment_id,phase,instrument_id,item_order,started_at,deadline,status,results,finalized_at) SELECT $1,phase,instrument_id,item_order,started_at,deadline,status,results,finalized_at FROM assessment_attempts WHERE id=$2",[closedEnrollment,pre.id]);
  const entries=await listAssessments(db,env,student);
  expect(entries.find(e=>e.enrollmentId===closedEnrollment&&e.phase==='POST')?.reason).toBe('Guru belum membuka jadwal posttest.');
  expect(entries.find(e=>e.enrollmentId===closedEnrollment&&e.phase==='PRE')?.reason).toBe('Jadwal pretest telah berakhir.');
  await expect(startAttempt(db,env,student,closedEnrollment,'POST')).rejects.toMatchObject({code:'ASSESSMENT_BLOCKED'});
 });
});
