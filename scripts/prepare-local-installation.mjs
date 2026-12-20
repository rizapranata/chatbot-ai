#!/usr/bin/env node
// Explicit allowlist: never copies .env, accounts, instrument keys, DB data or model volumes.
import { readFile,writeFile,mkdir,copyFile,rm } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const [image,destination,...extra]=process.argv.slice(2);
let output,created=false;
try{
 if(!image||!destination||extra.some(v=>v!=='--export-image')||extra.length>1||image.startsWith('-')||!/^[a-zA-Z0-9][a-zA-Z0-9._/:@-]+$/.test(image))throw new Error('Usage: node scripts/prepare-local-installation.mjs IMAGE NEW_DIRECTORY [--export-image]');
 const result=spawnSync('docker',['image','inspect',image],{encoding:'utf8',shell:false});
 if(result.status!==0)throw new Error('Build or load the explicit application image first');
 const info=JSON.parse(result.stdout)[0];
 output=path.resolve(destination);
 if(output===root||output.startsWith(root+path.sep))throw new Error("Keep private installation bundles outside the source repository");
 // Exported images may contain application internals; output is private and never overwritten.
 await mkdir(output,{mode:0o700});created=true;
 let compose=await readFile(path.join(root,'compose.yaml'),'utf8');
 if(!compose.includes('  image: flubot-local-app\n  build: .\n'))throw new Error('Unexpected Compose structure; inspect before packaging');
 compose=compose.replace('name: flubot-local','name: flubot-researcher-preview').replace('  image: flubot-local-app\n  build: .\n','  image: ${FLUBOT_IMAGE:?Initialize this installation first}\n');
 await writeFile(path.join(output,'compose.yaml'),compose);
 await copyFile(path.join(root,'ops/researcher/manage.mjs'),path.join(output,'manage.mjs'));
 await copyFile(path.join(root,'docs/TWO_COMPUTER_INSTALLATION.md'),path.join(output,'README.md'));
 const files={};for(const name of ['compose.yaml','manage.mjs','README.md'])files[name]=createHash('sha256').update(await readFile(path.join(output,name))).digest('hex');
 if(extra.includes('--export-image')){
  const saved=spawnSync('docker',['image','save','--output',path.join(output,'application-image.tar'),image],{stdio:'inherit',shell:false});
  if(saved.status!==0)throw new Error('Image export failed');
 }
 const revision=spawnSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8',shell:false});
 await writeFile(path.join(output,'manifest.json'),JSON.stringify({format:1,stage:'PREVIEW_ONLY',createdAt:new Date().toISOString(),image,imageId:info.Id,platform:`${info.Os}/${info.Architecture}`,sourceHeadAtPackaging:revision.status===0?revision.stdout.trim():null,sourceHeadIsNotImageProvenance:true,imageExported:extra.includes('--export-image'),files,excluded:['credentials','participant data','instrument keys','model volumes','private materials'],researchReady:false},null,2)+'\n');
 console.log(JSON.stringify({directory:output,imageId:info.Id,platform:`${info.Os}/${info.Architecture}`,stage:'PREVIEW_ONLY',exported:extra.includes('--export-image')}));
}catch(error){if(created&&output)await rm(output,{recursive:true,force:true});console.error(error instanceof Error?error.message:'Packaging failed');process.exitCode=1;}
