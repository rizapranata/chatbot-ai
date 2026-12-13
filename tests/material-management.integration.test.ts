import {beforeAll,afterAll,it,expect} from 'vitest';
import {execFileSync} from 'node:child_process';
import {mkdtemp,rm,readdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {parseEnvironment,requireDevelopmentDatabase} from '../src/config/env';
import {createDatabase} from '../src/server/db/connection';
import {fixtureIds as ids} from '../fixtures/development/foundation';
import {syntheticPdf} from '../fixtures/development/pdf';
import {managementHttp} from '../src/server/materials/management-http';
import {processMaterialJob} from '../src/server/materials/management-worker';
import {provisionAccount} from '../src/server/auth/provision';
import {provisionDevelopmentClass} from '../src/server/learning/development';
import {searchMaterials} from '../src/server/materials/retrieval';
const env=parseEnvironment(process.env);requireDevelopmentDatabase(env);
if(!new URL(env.DATABASE_URL).pathname.startsWith('/flubot_test_'))throw new Error('Empty isolated test database required');
const db=createDatabase(env),origin='http://localhost:3000';
const actor={id:ids.researcher,username:'fixture-researcher',role:'RESEARCHER' as const,expiresAt:'2099-01-01T00:00:00Z'};
const handler=managementHttp(db,env,origin,async()=>actor);
const provider={describe:async(model:string)=>({model,digest:'a'.repeat(64),dimensions:3}),embed:async(texts:string[])=>texts.map(()=>[1,0,0])};
let dir:string,run:string,documentId:string,indexId:string;
function req(resource:string,method='GET',body?:unknown,from=origin){return new Request(`${origin}/api/research/materials?${resource}`,{method,headers:{origin:from,'content-type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)});}
async function call(resource:string,method='GET',body?:unknown){const response=await handler(req(resource,method,body));return {status:response.status,body:await response.json()};}
function upload(code:string,commandId=randomUUID(),bytes=syntheticPdf(['SYNTHETIC river software fixture without scientific claims.']),purpose='MATERIAL'){
 return new Request(`${origin}/api/research/materials?resource=upload`,{method:'POST',headers:{origin,'content-type':'application/pdf','Idempotency-Key':commandId,'X-Material-Metadata':JSON.stringify({code,version:1,title:'SYNTHETIC TEST',purpose})},body:bytes});
}
const map=[{page:1,concept:'HYDROSTATIC',stages:['ANALYSIS']}];
const review={expertEvidence:['SYNTHETIC TEST APPROVAL'],reviewedPages:[1],formulasChecked:true,extractionMatchesSource:true,noAssessmentKeys:true,approvedForStudentMaterial:true};
async function job(id:string){return (await call(`resource=jobs&id=${id}`)).body.data[0];}
async function draft(id:string){return (await call(`resource=drafts&id=${id}`)).body.data[0];}
beforeAll(async()=>{
 expect((await db.pool.query("SELECT tablename FROM pg_tables WHERE schemaname='public'")).rowCount).toBe(0);
 for(const s of ['migrate','fixtures'])execFileSync(process.execPath,['--import','tsx',`scripts/${s}.ts`],{env:process.env,stdio:'pipe'});
 dir=await mkdtemp(join(tmpdir(),'flubot-material-management-'));process.env.MATERIAL_STORAGE_DIR=dir;
 const teacher=await provisionAccount(db,env,{AUTH_BASE_URL:origin,AUTH_SECRET:randomUUID()+randomUUID()},{username:'synthetic-owner',password:randomUUID(),role:'TEACHER',fixture:false});
 run=(await provisionDevelopmentClass(db,env,{runCode:'synthetic-nonfixture-path-test',classCode:'synthetic-class',teacherAccountId:teacher.id,fixture:false})).runId;
});
afterAll(async()=>{await db.pool.end();if(dir)await rm(dir,{recursive:true,force:true});delete process.env.MATERIAL_STORAGE_DIR;});
it('requires researcher authentication and same origin before reading upload',async()=>{
 for(const identity of [null,{...actor,role:'TEACHER' as const},{...actor,role:'STUDENT' as const}]){
  const denied=managementHttp(db,env,origin,async()=>identity);
  for(const request of [req('resource=documents'),upload('denied'),req('resource=jobs','POST',{}),req('resource=drafts','PATCH',{}),req('resource=pdf'),req('resource=indexes'),req('resource=runs')])expect((await denied(request)).status).toBe(identity?403:401);
 }
 expect((await handler(req('resource=jobs','POST',{},'https://evil.invalid'))).status).toBe(403);
 expect((await db.pool.query('SELECT count(*)::int AS n FROM material_drafts')).rows[0].n).toBe(0);
});
it('lists a provisioned non-fixture draft and its class as compatible',async()=>{
 const response=await call('resource=runs');expect(response.status).toBe(200);
 expect(response.body.data.find((r:{id:string})=>r.id===run)).toMatchObject({status:'DRAFT',can_bind:true,binding_reason:null,classes:[expect.objectContaining({code:'synthetic-class'})]});
});
it('enforces upload body bounds/type and cleans partial storage',async()=>{
 expect((await handler(upload('bad',randomUUID(),Buffer.from('not pdf')))).status).toBe(400);
 const large=upload('large');large.headers.set('content-length',String(101*1024*1024));expect((await handler(large)).status).toBe(400);
 const unknownLength=new ReadableStream<Uint8Array>({start(controller){controller.enqueue(new Uint8Array(101*1024*1024));controller.close();}});
 const request=new Request(upload('stream'),{body:unknownLength,duplex:'half'} as RequestInit);
 expect((await handler(request)).status).toBe(400);
 const mime=upload('mime');mime.headers.set('content-type','text/plain');expect((await handler(mime)).status).toBe(400);
 expect((await readdir(dir)).filter(f=>f.endsWith('.tmp'))).toHaveLength(0);
});
it('persists extraction, deduplicates upload and keeps drafts unpublished',async()=>{
 const key=randomUUID();const responses=await Promise.all([handler(upload('first',key)),handler(upload('first',key))]);
 expect(responses.map(r=>r.status)).toEqual([202,202]);const [a,b]=await Promise.all(responses.map(r=>r.json()));expect(a.data).toEqual(b.data);
 expect((await handler(upload('changed',key))).status).toBe(409);
 const {draftId,jobId}=a.data;
 expect((await draft(draftId)).status).toBe('EXTRACTING');
 await Promise.all([processMaterialJob(db,env,provider),processMaterialJob(db,env,provider)]);
 expect((await job(jobId)).status).toBe('SUCCEEDED');expect((await job(jobId)).attempts).toBe(1);
 const d=await draft(draftId);expect(d.status).toBe('DRAFT');expect(d.page.text).toContain('SYNTHETIC');
 expect((await db.pool.query('SELECT count(*)::int AS n FROM material_documents')).rows[0].n).toBe(0);
 expect((await handler(req(`resource=pdf&draft=true&id=${draftId}`))).headers.get('Cache-Control')).toBe('no-store');
 expect(JSON.stringify(d)).not.toContain(dir);
});
it('validates revision, page mapping and review; publishes explicitly via existing pipeline',async()=>{
 const d=(await call('resource=drafts')).body.data[0];
 expect((await call('resource=drafts','PATCH',{id:d.id,revision:0,pageMap:[{...map[0],page:2}]})).status).toBe(400);
 expect((await call('resource=jobs','POST',{action:'publish',commandId:randomUUID(),draftId:d.id,revision:0})).status).toBe(409);
 expect((await call('resource=drafts','PATCH',{id:d.id,revision:0,pageMap:map,review})).status).toBe(200);
 expect((await call('resource=drafts','PATCH',{id:d.id,revision:0,pageMap:map})).status).toBe(409);
 const input={action:'publish',commandId:randomUUID(),draftId:d.id,revision:1};
 const queued=await call('resource=jobs','POST',input);expect(queued.status).toBe(202);
 expect((await call('resource=jobs','POST',input)).body.data).toEqual(queued.body.data);
 expect((await call('resource=drafts','PATCH',{id:d.id,revision:1,pageMap:map})).status).toBe(409);
 await processMaterialJob(db,env,provider);const j=await job(queued.body.data.jobId);expect(j.status).toBe('SUCCEEDED');documentId=j.result.documentId;
 const stored=(await db.pool.query('SELECT status,fixture,review FROM material_documents WHERE id=$1',[documentId])).rows[0];expect(stored.status).toBe('PUBLISHED');expect(stored.fixture).toBe(false);expect(stored.review.expertEvidence).toEqual(review.expertEvidence);
 // Crash after immutable publication, before job acknowledgement: reconciliation creates no second version.
 await db.pool.query("UPDATE material_jobs SET status='RUNNING',result=NULL WHERE id=$1",[j.id]);await processMaterialJob(db,env,provider);
 expect((await job(j.id)).status).toBe('SUCCEEDED');expect((await db.pool.query('SELECT count(*)::int AS n FROM material_documents')).rows[0].n).toBe(1);
 await expect(db.pool.query("UPDATE material_documents SET title='overwritten' WHERE id=$1",[documentId])).rejects.toThrow();
});
it('rejects fixture binding, preserves failures, pins model and safely retries index creation',async()=>{
 expect((await call('resource=jobs','POST',{action:'index',commandId:randomUUID(),documentIds:[documentId],model:'test',runId:ids.run})).body.error.code).toBe('FIXTURE_MISMATCH');
 const input={action:'index',commandId:randomUUID(),documentIds:[documentId],model:'test',runId:run};
 const queued=await call('resource=jobs','POST',input),id=queued.body.data.jobId;
 await processMaterialJob(db,env,{...provider,embed:async()=>{throw new Error('SECRET path /private/never expose');}});
 const failed=await job(id);expect(failed.error_code).toBe('EMBEDDING_FAILED');expect(JSON.stringify(failed)).not.toContain('SECRET');
 expect((await db.pool.query('SELECT count(*)::int AS n FROM material_indexes')).rows[0].n).toBe(0);
 expect((await db.pool.query('SELECT count(*)::int AS n FROM run_material_indexes')).rows[0].n).toBe(0);
 await Promise.all([call('resource=jobs','POST',{action:'retry',jobId:id}),call('resource=jobs','POST',{action:'retry',jobId:id})]);
 await processMaterialJob(db,env,{...provider,describe:async()=>{throw new Error('Already pinned');}});
 const done=await job(id);expect(done.status).toBe('SUCCEEDED');indexId=done.result.indexId;
 expect((await db.pool.query('SELECT index_id FROM run_material_indexes WHERE run_id=$1',[run])).rows[0].index_id).toBe(indexId);
 await db.pool.query("UPDATE material_jobs SET status='RUNNING',result=NULL WHERE id=$1",[id]);await processMaterialJob(db,env,provider);
 expect((await job(id)).status).toBe('SUCCEEDED');expect((await db.pool.query('SELECT count(*)::int AS n FROM material_indexes')).rows[0].n).toBe(1);
});
it('preserves pinned indexes and retrieves only mapped concept/stage after success',async()=>{
 const body={action:'bind',commandId:randomUUID(),runId:run,indexId};expect((await call('resource=jobs','POST',body)).status).toBe(202);await processMaterialJob(db,env,provider);
 const result=await searchMaterials(db,env,actor,{runId:run,query:'river',concept:'HYDROSTATIC',stage:'ANALYSIS'},provider);expect(result.status).toBe('FOUND');expect(result.hits[0].page).toBe(1);
 expect((await searchMaterials(db,env,actor,{runId:run,query:'river',concept:'PASCAL',stage:'ANALYSIS'},provider)).status).toBe('NO_MATCH');
 expect((await call('resource=jobs','POST',{action:'index',commandId:randomUUID(),documentIds:[documentId],model:'new-model',runId:run})).body.error.code).toBe('RUN_ALREADY_BOUND');
 expect((await db.pool.query('SELECT index_id FROM run_material_indexes WHERE run_id=$1',[run])).rows[0].index_id).toBe(indexId);
});
it('corrupt PDFs fail persistently and private assessments cannot expose keys or publish',async()=>{
 const broken=await (await handler(upload('broken',randomUUID(),Buffer.from('%PDF-broken')))).json();await processMaterialJob(db,env,provider);
 expect((await job(broken.data.jobId)).error_code).toBe('EXTRACTION_FAILED');
 expect((await draft(broken.data.draftId)).status).toBe('EXTRACTION_FAILED');
 const secret=await (await handler(upload('keys',randomUUID(),syntheticPdf(['SYNTHETIC secret-key-content for a private instrument.']),'ASSESSMENT_PRIVATE'))).json();await processMaterialJob(db,env,provider);
 const d=await draft(secret.data.draftId);expect(d.page).toBeNull();expect(JSON.stringify(d)).not.toContain('secret-key-content');
 expect((await handler(req(`resource=pdf&draft=true&id=${d.id}`))).status).toBe(403);
 expect((await call('resource=jobs','POST',{action:'publish',commandId:randomUUID(),draftId:d.id,revision:0})).body.error.code).toBe('MATERIAL_NOT_PUBLISHED');
});
it('worker rechecks researcher role and recovers a queued extraction after simulated restart',async()=>{
 const a=await (await handler(upload('restart'))).json();await db.pool.query("UPDATE material_jobs SET status='RUNNING' WHERE id=$1",[a.data.jobId]);
 await db.pool.query('UPDATE accounts SET enabled=false WHERE id=$1',[actor.id]);await processMaterialJob(db,env,provider);
 expect((await job(a.data.jobId)).error_code).toBe('ACTOR_DISABLED');
 await db.pool.query('UPDATE accounts SET enabled=true WHERE id=$1',[actor.id]);await call('resource=jobs','POST',{action:'retry',jobId:a.data.jobId});await processMaterialJob(db,env,provider);
 expect((await job(a.data.jobId)).status).toBe('SUCCEEDED');
});
it('resumes partial review and empty mapping without weakening publication checks',async()=>{
 const response=await handler(upload('partial-review'));
 const {draftId,jobId}= (await response.json()).data;
 await processMaterialJob(db,env,provider);
 expect((await job(jobId)).can_retry).toBe(true);
 const partial={...review,expertEvidence:[],reviewedPages:[],formulasChecked:false,extractionMatchesSource:false,noAssessmentKeys:false,approvedForStudentMaterial:false};
 expect((await call('resource=drafts','PATCH',{id:draftId,revision:0,pageMap:[],review:partial})).status).toBe(200);
 expect((await draft(draftId)).review).toMatchObject(partial);
 expect((await call('resource=jobs','POST',{action:'publish',commandId:randomUUID(),draftId,revision:1})).status).toBe(409);
 expect((await call('resource=drafts','PATCH',{id:draftId,revision:1,review:{...partial,reviewedPages:[2]}})).status).toBe(400);
 expect((await call('resource=drafts','PATCH',{id:draftId,revision:1,review:{...partial,reviewedPages:[1,1]}})).status).toBe(400);
 expect((await call('resource=drafts','PATCH',{id:draftId,revision:1,pageMap:map,review})).status).toBe(200);
 expect((await call('resource=drafts','PATCH',{id:draftId,revision:2,pageMap:[]})).status).toBe(200);
 expect((await draft(draftId)).review).toBeNull();
 expect((await draft(draftId)).page_map).toEqual([]);
});

it('explains compatible and blocked runs and rejects replacing a permanent binding',async()=>{
 const runs=(await call('resource=runs')).body.data;
 expect(runs.find((r:{id:string})=>r.id===ids.run)).toMatchObject({can_bind:false,binding_reason:expect.stringContaining('fixture')});
 expect(runs.find((r:{id:string})=>r.id===run)).toMatchObject({can_bind:false,binding_reason:expect.stringContaining('tetap'),classes:[expect.objectContaining({code:'synthetic-class'})]});
 const queued=await call('resource=jobs','POST',{action:'index',commandId:randomUUID(),documentIds:[documentId],model:'other'});
 await processMaterialJob(db,env,provider);
 const second=(await job(queued.body.data.jobId)).result.indexId;
 expect((await call('resource=jobs','POST',{action:'bind',commandId:randomUUID(),runId:run,indexId:second})).body.error.code).toBe('RUN_ALREADY_BOUND');
 expect((await call('resource=jobs','POST',{action:'bind',commandId:randomUUID(),runId:ids.run,indexId:second})).body.error.code).toBe('FIXTURE_MISMATCH');
 expect((await db.pool.query('SELECT index_id FROM run_material_indexes WHERE run_id=$1',[run])).rows[0].index_id).toBe(indexId);
 await expect(db.pool.query('UPDATE run_material_indexes SET index_id=$2 WHERE run_id=$1',[run,second])).rejects.toThrow();
});
