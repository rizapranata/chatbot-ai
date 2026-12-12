// Production HTTP checks on a fresh, isolated database only. No browser claims.
import assert from "node:assert/strict";
import {execFileSync,spawn} from "node:child_process";
import {randomBytes,randomUUID} from "node:crypto";
import {mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {parseEnvironment,requireDevelopmentDatabase} from "../src/config/env";
import {createDatabase} from "../src/server/db/connection";
import {syntheticPdf} from "../fixtures/development/pdf";
import {processMaterialJob} from "../src/server/materials/management-worker";

async function main(){
 const env=parseEnvironment(process.env);requireDevelopmentDatabase(env);
 assert.match(new URL(env.DATABASE_URL).pathname,/^\/flubot_test_/);
 const db=createDatabase(env),base="http://127.0.0.1:3112";
 const password=randomBytes(24).toString("base64url");
 const dir=await mkdtemp(join(tmpdir(),"flubot-material-http-"));
 process.env.MATERIAL_STORAGE_DIR=dir;
 const childEnv={...process.env,FLUBOT_VERIFY:"1",AUTH_BASE_URL:base,AUTH_SECRET:randomBytes(48).toString("base64url")};
 let server:ReturnType<typeof spawn>|undefined;
 try{
  assert.equal((await db.pool.query("SELECT tablename FROM pg_tables WHERE schemaname='public'")).rowCount,0,"Fresh database required");
  for(const script of ["migrate","fixtures"])execFileSync(process.execPath,["--import","tsx",`scripts/${script}.ts`],{env:childEnv,stdio:"pipe"});
  for(const role of ["STUDENT","TEACHER","RESEARCHER"])execFileSync(process.execPath,["--import","tsx","scripts/provision.ts"],{env:childEnv,input:JSON.stringify({username:`fixture-${role.toLowerCase()}`,role,password}),stdio:"pipe"});
  server=spawn(process.execPath,["node_modules/next/dist/bin/next","start","--hostname","127.0.0.1","--port","3112"],{env:childEnv,stdio:"pipe"});
  server.stdout?.resume();server.stderr?.resume();
  for(let i=0;i<60;i++){try{if((await fetch(base+"/api/health")).ok)break;}catch{}await new Promise(r=>setTimeout(r,500));}
  const anonymous=await fetch(base+"/peneliti/materi");assert.match(await anonymous.text(),/login/);
  for(const role of ["STUDENT","TEACHER","RESEARCHER"]){
   const login=await fetch(base+"/api/auth/sign-in/username",{method:"POST",headers:{Origin:base,"Content-Type":"application/json"},body:JSON.stringify({username:`fixture-${role.toLowerCase()}`,password})});assert.equal(login.status,200);
   const cookie=login.headers.getSetCookie().map(c=>c.split(";")[0]).join("; ");
   const page=await fetch(base+"/peneliti/materi",{headers:{cookie}}),html=await page.text();
   const api=(resource:string,init:RequestInit={})=>fetch(base+`/api/research/materials?resource=${resource}`,{...init,headers:{cookie,Origin:base,...init.headers}});
   if(role!=="RESEARCHER"){
    assert.ok(!html.includes("Unggah &amp; mulai ekstraksi"));assert.match(html,role==="STUDENT"?/siswa/:/guru/);
    for(const [resource,method] of [["documents","GET"],["pdf","GET"],["drafts","PATCH"],["jobs","POST"],["upload","POST"]])assert.equal((await api(resource,{method})).status,403);
    continue;
   }
   assert.match(html,/Kelola Materi/);assert.match(html,/Berkas PDF/);
   const response=await api("upload",{method:"POST",headers:{"Content-Type":"application/pdf","Idempotency-Key":randomUUID(),"X-Material-Metadata":JSON.stringify({code:"http-synthetic",version:1,title:"HTTP synthetic PDF",purpose:"MATERIAL"})},body:new Uint8Array(syntheticPdf(["Synthetic page one for software verification.","Synthetic page two for software verification."]))});
   assert.equal(response.status,202);const {draftId}= (await response.json()).data;
   await processMaterialJob(db,env);
   const getDraft=async()=> (await (await api(`drafts&id=${draftId}`)).json()).data[0];
   assert.equal((await getDraft()).page_count,2);
   const review={expertEvidence:[],reviewedPages:[1],formulasChecked:false,extractionMatchesSource:false,noAssessmentKeys:false,approvedForStudentMaterial:false};
   const saved=await api("drafts",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({id:draftId,revision:0,pageMap:[],review})});assert.equal(saved.status,200);
   assert.deepEqual((await getDraft()).review.reviewedPages,[1]);
   const pdf=await api(`pdf&id=${draftId}&draft=true`);assert.equal(pdf.status,200);assert.equal(pdf.headers.get("cache-control"),"no-store");
   assert.equal((await api("jobs",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"publish",commandId:randomUUID(),draftId,revision:1})})).status,409);
  }
  console.log("PASS: production HTTP researcher page, teacher/student redirects and mutation denial, upload/extraction, partial save/read, private PDF, incomplete publication rejection.");
 }finally{server?.kill("SIGTERM");await db.pool.end();await rm(dir,{recursive:true,force:true});}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
