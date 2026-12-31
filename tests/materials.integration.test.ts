import { seedLegacySchedules } from "./support/legacy-schedules";
import {beforeAll,afterAll,describe,it,expect} from "vitest";
import {execFileSync} from "node:child_process";
import {mkdtemp,writeFile,readFile,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {randomUUID} from "node:crypto";
import {createDatabase} from "../src/server/db/connection";
import {parseEnvironment,requireDevelopmentDatabase} from "../src/config/env";
import {fixtureIds} from "../fixtures/development/foundation";
import {syntheticPdf} from "../fixtures/development/pdf";
import {importMaterial,publishMaterial,previewMaterial,buildIndex,bindIndex} from "../src/server/materials/admin";
import {searchMaterials} from "../src/server/materials/retrieval";
import {materialHttp} from "../src/server/materials/http";
const env=parseEnvironment(process.env);requireDevelopmentDatabase(env);if(!new URL(env.DATABASE_URL).pathname.startsWith('/flubot_test_'))throw new Error('Dedicated test DB required');const db=createDatabase(env);
const actor={id:fixtureIds.teacher,role:'TEACHER' as const,username:'fixture-teacher',expiresAt:'2099-01-01T00:00:00Z'};
const query={runId:fixtureIds.run,query:'river fixture',concept:'HYDROSTATIC',stage:'ANALYSIS'};
// Deliberately fake embeddings: test-only dependency injection, not a runtime provider.
const fake={embed:async(texts:string[])=>texts.map(t=>t==='unrelated'?[0,1,0]:[1,0,0])};const spec={code:'fixture-index',version:1,fixture:true,model:'synthetic-test',digest:'a'.repeat(64),dimensions:3};
let dir:string,doc:string,index:string;
const approval=(id:string)=>({documentId:id,reviewedBy:'fixture-reviewer',expertEvidence:['SYNTHETIC TEST APPROVAL ONLY'],reviewedPages:[1,2],formulasChecked:true,extractionMatchesSource:true,noAssessmentKeys:true,approvedForStudentMaterial:true});
async function imported(code:string,bytes:Buffer=syntheticPdf(['SYNTHETIC river page one for software testing only.','SYNTHETIC river page two for the pipeline only.']),purpose='MATERIAL'){
 const path=join(dir,code+'.pdf');await writeFile(path,bytes);return importMaterial(db,env,{path,code,version:1,title:'SYNTHETIC '+code,fixture:true,purpose,importedBy:'fixture-developer',pageMap:[{page:1,concept:'HYDROSTATIC',stages:['ANALYSIS']},{page:2,concept:'PASCAL',stages:['CONCLUSION']}]});
}
beforeAll(async()=>{expect((await db.pool.query("SELECT tablename FROM pg_tables WHERE schemaname='public'")).rowCount).toBe(0);for(const script of ['migrate','fixtures'])execFileSync(process.execPath,['--import','tsx',`scripts/${script}.ts`],{env:process.env,stdio:'pipe'});dir=await mkdtemp(join(tmpdir(),'flubot-material-test-'));process.env.MATERIAL_STORAGE_DIR=join(dir,'private');});
afterAll(async()=>{await db.pool.end();if(dir)await rm(dir,{recursive:true,force:true});delete process.env.MATERIAL_STORAGE_DIR;});
describe('AC16/AC17 private retrieval',()=>{
 it('returns audited NO_CORPUS before calling embeddings',async()=>{expect((await searchMaterials(db,env,actor,query,{embed:async()=>{throw new Error('must not call');}})).status).toBe('NO_CORPUS');});
 it('imports PDF privately, previews pages and never publishes automatically',async()=>{
  const d=await imported('fixture-material');doc=d.id;expect(d.status).toBe('NEEDS_REVIEW');const preview=await previewMaterial(db,env,doc);expect(await readFile(preview.preview,'utf8')).toContain('Halaman 2');
  await expect(buildIndex(db,env,{...spec,documentIds:[doc]},fake)).rejects.toThrow();await expect(publishMaterial(db,env,{...approval(doc),reviewedPages:[1]})).rejects.toThrow();await publishMaterial(db,env,approval(doc));
 });
 it('indexes only reviewed material with consistent dimensions and pins a run',async()=>{
  await expect(buildIndex(db,env,{...spec,documentIds:[doc]},{embed:async()=>[[1,2]]})).rejects.toThrow();
  index=(await buildIndex(db,env,{...spec,documentIds:[doc]},fake)).indexId;await bindIndex(db,env,fixtureIds.run,index);
  const result=await searchMaterials(db,env,actor,query,fake);expect(result.status).toBe('FOUND');expect(result.hits).toHaveLength(1);expect(result.hits[0].page).toBe(1);expect(result.hits[0].text).toContain('one');
  expect((await searchMaterials(db,env,actor,{...query,query:'unrelated'},fake)).status).toBe('NO_MATCH');expect((await searchMaterials(db,env,actor,{...query,stage:'PREDICTION'},fake)).hits).toHaveLength(0);
 });
 it('keeps old run version pinned when a new model/index exists',async()=>{
  const next=(await buildIndex(db,env,{...spec,version:2,model:'synthetic-v2',digest:'b'.repeat(64),documentIds:[doc]},fake)).indexId;
  await expect(bindIndex(db,env,fixtureIds.run,next)).rejects.toThrow();expect((await searchMaterials(db,env,actor,query,fake)).indexId).toBe(index);
  await expect(db.pool.query("UPDATE material_chunks SET content='tampered' WHERE index_id=$1",[index])).rejects.toThrow();
 });
 it('rejects assessment keys, empty/scanned and corrupt sources for publication',async()=>{
  for(const [name,bytes,purpose] of [['fixture-keys',syntheticPdf(['SYNTHETIC private assessment item page one.','SYNTHETIC private assessment item page two.']),'ASSESSMENT_PRIVATE'],['fixture-empty',syntheticPdf(['','']),'MATERIAL'],['fixture-corrupt',Buffer.from('%PDF-broken'),'MATERIAL']] as const){const d=await imported(name,bytes,purpose);await expect(publishMaterial(db,env,approval(d.id))).rejects.toThrow();}
 });
 it('denies cross-class/student/unauthenticated access and research fixtures',async()=>{
  await expect(searchMaterials(db,env,null,query,fake)).rejects.toMatchObject({code:'AUTHENTICATION_REQUIRED'});
  await expect(searchMaterials(db,env,{...actor,id:randomUUID()},query,fake)).rejects.toMatchObject({code:'FORBIDDEN'});
  await expect(searchMaterials(db,env,{...actor,id:fixtureIds.student,role:'STUDENT'},query,fake)).rejects.toMatchObject({code:'FORBIDDEN'});
  await expect(searchMaterials(db,{...env,APP_MODE:'RESEARCH'},actor,query,fake)).rejects.toThrow();
  const handler=materialHttp(db,env,'http://localhost:3110',async()=>null);expect((await handler(new Request('http://localhost:3110/api/materials/search',{method:'POST'}))).status).toBe(401);
 });
 it('permits a student only in the current authorized concept/stage',async()=>{
  const {assessmentFixture}=await import('../fixtures/development/assessment');
  const {importInstrument}=await import('../src/server/assessment/admin');
  const {score}=await import('../src/server/assessment/scoring');
  const {configureLearningFixture}=await import('../src/server/learning/admin');
  const {startLearning}=await import('../src/server/learning/service');
  const pack=assessmentFixture(),instrument=await importInstrument(db,env,pack),results=score(pack,Object.fromEntries(pack.items.map(i=>[i.id,{answer:'a',reason:'r',confident:true}])),'v2');
  await db.pool.query("INSERT INTO assessment_attempts(enrollment_id,phase,instrument_id,item_order,responses,started_at,deadline,status,results,finalized_at) VALUES($1,'PRE',$2,$3,'{}',now()-interval '2 minutes',now()-interval '1 minute','SUBMITTED',$4,now())",[fixtureIds.enrollment,instrument,JSON.stringify(pack.items.map(i=>i.id)),JSON.stringify(results)]);
  await configureLearningFixture(db,env,{runId:fixtureIds.run,fixture:true,opensAt:new Date(Date.now()-1000).toISOString(),closesAt:new Date(Date.now()+10000).toISOString()});
  await seedLegacySchedules(db,fixtureIds.run);
  const student={...actor,id:fixtureIds.student,role:'STUDENT' as const};await startLearning(db,env,student,fixtureIds.enrollment);
  expect((await searchMaterials(db,env,student,{...query,stage:'REFLECTION'},fake)).status).toBe('NO_MATCH');
  await expect(searchMaterials(db,env,student,query,fake)).rejects.toMatchObject({code:'FORBIDDEN'});
  await expect(searchMaterials(db,env,student,{...query,stage:'REFLECTION',concept:'PASCAL'},fake)).rejects.toMatchObject({code:'FORBIDDEN'});
 });
 it('records failed embedding without returning unrelated content or mutating corpus',async()=>{
  await expect(searchMaterials(db,env,actor,query,{embed:async()=>{throw new Error('offline');}})).rejects.toMatchObject({code:'SERVICE_UNAVAILABLE'});
  expect((await db.pool.query("SELECT status FROM material_search_audits ORDER BY created_at DESC LIMIT 1")).rows[0].status).toBe('RETRIEVAL_FAILED');
 });
});
