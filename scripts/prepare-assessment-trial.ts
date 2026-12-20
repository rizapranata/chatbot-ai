// Explicit local trial setup. Never converts fixtures or changes existing accounts/schedules.
import { writeFile } from 'node:fs/promises';
import { z } from 'zod';
import { developmentEnvironment } from './environment';
import { getAuthEnvironment } from '../src/config/auth-env';
import { createDatabase } from '../src/server/db/connection';
import { instrumentSchema } from '../src/server/assessment/instrument';
import { importInstrument,configureAssessment } from '../src/server/assessment/admin';
import { provisionAccount } from '../src/server/auth/provision';
import { provisionDevelopmentClass } from '../src/server/learning/development';
import { compatiblePair } from '../src/server/run-readiness/policy';
import { configurationState } from '../src/server/run-readiness/core';
import { RESEARCH_PROTOCOL } from '../src/server/research/protocol';
const account=z.object({username:z.string().min(3),password:z.string().min(12)}).strict();
const schema=z.object({runCode:z.string().startsWith('TRIAL-'),classCode:z.string().startsWith('COBA-'),qaClassCode:z.string().startsWith('VERIFIKASI-'),teacher:account,student:account,qaStudent:account,pre:instrumentSchema,post:instrumentSchema,preOpens:z.iso.datetime({offset:true}),postOpens:z.iso.datetime({offset:true}),closes:z.iso.datetime({offset:true})}).strict();
async function main(){
 const env=developmentEnvironment(),auth=getAuthEnvironment(),db=createDatabase(env);
 try{
  const chunks:Buffer[]=[];let size=0;for await(const part of process.stdin){size+=part.length;if(size>512000)throw Error('Input size');chunks.push(Buffer.from(part));}const raw=Buffer.concat(chunks).toString('utf8');
  const v=schema.parse(JSON.parse(raw));
  if(v.pre.fixture||v.post.fixture||v.pre.status!=='VALIDATED'||v.post.status!=='VALIDATED'||!compatiblePair(v.pre,v.post))throw Error('Approved pair required');
  if(!(Date.parse(v.preOpens)<Date.parse(v.postOpens)&&Date.parse(v.postOpens)<Date.parse(v.closes)&&Date.parse(v.closes)>Date.now()+2700000))throw Error('Explicit trial window required');
  if((await db.pool.query('SELECT 1 FROM research_runs WHERE code=$1',[v.runCode])).rowCount)throw Error('Trial already exists');
  const pre=await importInstrument(db,env,v.pre),post=await importInstrument(db,env,v.post);
  const teacher=await provisionAccount(db,env,auth,{...v.teacher,role:'TEACHER',fixture:false});
  const primary=await provisionDevelopmentClass(db,env,{runCode:v.runCode,classCode:v.classCode,teacherAccountId:teacher.id,fixture:false,protocolVersion:RESEARCH_PROTOCOL});
  const qa=await provisionDevelopmentClass(db,env,{runCode:v.runCode,classCode:v.qaClassCode,teacherAccountId:teacher.id,fixture:false,protocolVersion:RESEARCH_PROTOCOL});
  for(const [phase,instrumentId,opensAt] of [['PRE',pre,v.preOpens],['POST',post,v.postOpens]] as const)
   await configureAssessment(db,env,{runId:primary.runId,phase,instrumentId,allowOwnerDraft:false,durationSeconds:2700,opensAt,closesAt:v.closes});
  await provisionAccount(db,env,auth,{...v.student,role:'STUDENT',fixture:false,classId:primary.classId,group:'EXPERIMENTAL'});
  await provisionAccount(db,env,auth,{...v.qaStudent,role:'STUDENT',fixture:false,classId:qa.classId,group:'EXPERIMENTAL'});
  const c=await db.pool.connect();try{const state=await configurationState(c,primary.runId);if(!state.assessmentReady)throw Error('Assessment readiness failed');}finally{c.release();}
  const report={purpose:'LOCAL_APPLICATION_TRIAL_NOT_RESEARCH_DATA',origin:auth.AUTH_BASE_URL,runCode:v.runCode,classCode:v.classCode,qaClassCode:v.qaClassCode,runId:primary.runId,classId:primary.classId,qaClassId:qa.classId,teacher:v.teacher,student:v.student,qaStudent:v.qaStudent,preOpens:v.preOpens,postOpens:v.postOpens,closes:v.closes,durationSeconds:2700};
  await writeFile('/tmp/flubot-assessment-trial-result.json',JSON.stringify(report,null,2)+'\n',{flag:'wx',mode:0o600});
  console.log(JSON.stringify({configured:true,runCode:v.runCode,classCode:v.classCode,qaClassCode:v.qaClassCode,preReady:true,postReleaseRequired:true,durationSeconds:2700,closes:v.closes}));
 }finally{await db.pool.end();}
}
main().catch(()=>{console.error('Trial setup failed. Existing credentials and schedules are not overwritten. Inspect setup before retrying; no input or keys logged.');process.exitCode=1;});
