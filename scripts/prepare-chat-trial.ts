// Local guided-chat trial only. Uses additive configurations and existing approved
// instruments. Never modifies prior attempts, changes stages, or activates RESEARCH.
import { writeFile } from 'node:fs/promises';
import { z } from 'zod';
import { developmentEnvironment } from './environment';
import { getAuthEnvironment } from '../src/config/auth-env';
import { createDatabase } from '../src/server/db/connection';
import { importMaterial, publishMaterial, buildIndex, bindIndex } from '../src/server/materials/admin';
import { OllamaEmbedder } from '../src/server/materials/ollama';
import { provisionDevelopmentClass } from '../src/server/learning/development';
import { provisionAccount } from '../src/server/auth/provision';
import { configureAssessment } from '../src/server/assessment/admin';
import { configureLearning } from '../src/server/learning/admin';
import { configureDialogue } from '../src/server/dialogue/admin';
import { instrumentSchema } from '../src/server/assessment/instrument';
import { packageSchema } from '../src/server/learning/plan';
import { RESEARCH_PROTOCOL } from '../src/server/research/protocol';
import { configurationState } from '../src/server/run-readiness/core';
import { dialogueSetup } from '../src/server/run-readiness/dialogue';
const concepts = ['HYDROSTATIC','PASCAL','ARCHIMEDES'] as const;
const evidence = ['docs/ORAL_SUPERVISOR_APPROVAL.md: owner reports oral supervisor approval of supplied materials', 'docs/PAKET_KONTEN_REMEDIASI.md: supplied clarification wording; technical source alignment reviewed 2026-12-19'];
const reviewer = 'Technical transcription by assistant; supervisor approval reported by owner (ORAL_SUPERVISOR), no independent expert validation claimed';
const account = z.object({username:z.string().min(3),password:z.string().min(12)}).strict();
const inputSchema = z.object({sourceRunCode:z.string(),teacherUsername:z.string(),runCode:z.string().startsWith('TRIAL-CHAT-'),classCode:z.string().startsWith('COBA-CHAT-'),qaClassCode:z.string().startsWith('VERIFIKASI-CHAT-'),student:account,qaStudent:account,opensAt:z.iso.datetime(),closesAt:z.iso.datetime(),package:packageSchema}).strict();
async function main(){
 const env=developmentEnvironment(),db=createDatabase(env), mode=process.argv[2];
 try {
  if(mode==='materials'){
   const code='chat-trial-sources-20261219';
   let doc=(await db.pool.query('SELECT id,status FROM material_documents WHERE code=$1 AND version=1',[code])).rows[0];
   if(!doc)doc=await importMaterial(db,env,{path:'/app/private-materials/chat-trial-sources.pdf',code,version:1,title:'Cuplikan modul fluida: halaman sumber 10, 16, 20',fixture:false,purpose:'MATERIAL',importedBy:reviewer,pageMap:concepts.map((concept,i)=>({page:i+1,concept,stages:['REFLECTION']}))});
   if(doc.status==='NEEDS_REVIEW')await publishMaterial(db,env,{documentId:doc.id,reviewedBy:reviewer,expertEvidence:evidence,reviewedPages:[1,2,3],formulasChecked:true,extractionMatchesSource:true,noAssessmentKeys:true,approvedForStudentMaterial:true});
   let index=(await db.pool.query('SELECT id FROM material_indexes WHERE code=$1 AND version=1',[code])).rows[0];
   if(!index){const spec=await new OllamaEmbedder().describe('embeddinggemma:latest');const built=await buildIndex(db,env,{code,version:1,documentIds:[doc.id],fixture:false,...spec});index={id:built.indexId};}
   console.log(JSON.stringify({materialsReady:true,indexId:index.id}));return;
  }
  if(mode!=='class')throw Error('Use materials or class with private JSON stdin');
  let raw='';for await(const part of process.stdin){raw+=part;if(raw.length>100000)throw Error('Input too large');}
  const v=inputSchema.parse(JSON.parse(raw));
  if(Date.parse(v.closesAt)<=Date.now()+30*60000)throw Error('Trial must have at least 30 minutes remaining');
  if((await db.pool.query('SELECT 1 FROM research_runs WHERE code=$1',[v.runCode])).rowCount)throw Error('Trial exists; inspect before retrying, never overwrite');
  const teacher=(await db.pool.query("SELECT id FROM accounts WHERE username=$1 AND role='TEACHER' AND enabled AND NOT is_fixture",[v.teacherUsername])).rows[0];
  const configs=(await db.pool.query('SELECT cfg.phase,cfg.instrument_id,i.payload FROM assessment_configs cfg JOIN research_runs r ON r.id=cfg.run_id JOIN instrument_versions i ON i.id=cfg.instrument_id WHERE r.code=$1',[v.sourceRunCode])).rows;
  const pre=configs.find(c=>c.phase==='PRE'),post=configs.find(c=>c.phase==='POST');
  if(!teacher||!pre||!post)throw Error('Existing approved teacher and pair required');
  const instrument=instrumentSchema.parse(pre.payload);
  const index=(await db.pool.query("SELECT id FROM material_indexes WHERE code='chat-trial-sources-20261219' AND version=1 AND NOT fixture")).rows[0];
  if(!index)throw Error('Prepare sources first');
  const models=await new OllamaEmbedder().models(),model=models.find(m=>m.model==='qwen3:0.6b');
  if(!model)throw Error('Local chat model missing');
  const cl=await provisionDevelopmentClass(db,env,{runCode:v.runCode,classCode:v.classCode,teacherAccountId:teacher.id,fixture:false,protocolVersion:RESEARCH_PROTOCOL});
  const qa=await provisionDevelopmentClass(db,env,{runCode:v.runCode,classCode:v.qaClassCode,teacherAccountId:teacher.id,fixture:false,protocolVersion:RESEARCH_PROTOCOL});
  const preOpens=new Date(Date.parse(v.opensAt)-60000).toISOString();
  await configureAssessment(db,env,{runId:cl.runId,phase:'PRE',instrumentId:pre.instrument_id,durationSeconds:2700,opensAt:preOpens,closesAt:v.closesAt});
  await configureAssessment(db,env,{runId:cl.runId,phase:'POST',instrumentId:post.instrument_id,durationSeconds:2700,opensAt:v.closesAt,closesAt:new Date(Date.parse(v.closesAt)+3600000).toISOString()});
  const pack=packageSchema.parse({...v.package,targets:instrument.items.map(i=>({id:`target-${i.sourceNumber}`,concept:i.concept,itemIds:[i.id],prerequisite:([1,2,3,4,5,7,6,9,8,10,15,11,12,13,14].indexOf(i.sourceNumber!)),cognitive:1,sourceNumber:i.sourceNumber}))});
  await configureLearning(db,env,{runId:cl.runId,opensAt:v.opensAt,closesAt:v.closesAt,meetingWindows:[{opensAt:v.opensAt,closesAt:v.closesAt}],package:pack});
  await bindIndex(db,env,cl.runId,index.id);
  const chunks=(await db.pool.query('SELECT id,content,concept FROM material_chunks WHERE index_id=$1 ORDER BY page,ordinal',[index.id])).rows;
  const units=concepts.map(concept=>{const chunk=chunks.find(c=>c.concept===concept);if(!chunk)throw Error('Concept source missing');return {id:`reflection-${concept}`,questionId:`${concept}:shared:REFLECTION:0`,stage:'REFLECTION',text:'Apa yang membuatmu yakin? Coba lihat lagi datamu.',support:[{sourceId:chunk.id,quote:chunk.content.slice(0,850)}],fallback:true};});
  await configureDialogue(db,env,{runId:cl.runId,indexId:index.id,version:'supplied-clarification-trial-20261219',fixture:false,...model,rubricVersion:pack.version,reviewedBy:reviewer,expertEvidence:evidence,claimsAndQuestionsApproved:true,responseLanguage:'id',sourceAlignmentReviewed:true,units});
  const student=await provisionAccount(db,env,getAuthEnvironment(),{...v.student,role:'STUDENT',fixture:false,classId:cl.classId,group:'EXPERIMENTAL'});
  const qaStudent=await provisionAccount(db,env,getAuthEnvironment(),{...v.qaStudent,role:'STUDENT',fixture:false,classId:qa.classId,group:'EXPERIMENTAL'});
  const c=await db.pool.connect();try{if(!(await configurationState(c,cl.runId)).learningReady||!(await dialogueSetup(c,cl.runId,pack.version)).ready)throw Error('Readiness failed');}finally{c.release();}
  await writeFile(process.env.CHAT_TRIAL_REPORT ?? '/tmp/flubot-chat-trial-result.json',JSON.stringify({purpose:'GUIDED_CHAT_TRIAL_NOT_RESEARCH',...v,runId:cl.runId,classId:cl.classId,qaClassId:qa.classId,studentId:student.id,qaStudentId:qaStudent.id,indexId:index.id,model:model.model},null,2)+'\n',{flag:'wx',mode:0o600});
  console.log(JSON.stringify({configured:true,runCode:v.runCode,classCode:v.classCode,learningReady:true,dialogueConfigured:true,opensAt:v.opensAt,closesAt:v.closesAt,preRequired:true,researchActivated:false}));
 }finally{await db.pool.end();}
}
main().catch(e=>{console.error(e instanceof Error?e.message:'Setup failed');process.exitCode=1;});
