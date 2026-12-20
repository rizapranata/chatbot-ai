import { afterAll,expect,it } from 'vitest';
import { mkdtemp,writeFile,readFile,readdir,rm,mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
const temp=await mkdtemp(path.join(tmpdir(),'flubot-installation-test-'));
const bin=path.join(temp,'bin');await mkdir(bin);
const id='sha256:'+'a'.repeat(64);
await writeFile(path.join(bin,'docker'),`#!/bin/sh
if [ "$1" = "image" ]; then
 if [ "$3" = "--format" ]; then printf '%s\\n' '${id}'; else printf '%s\\n' '[{"Id":"${id}","Os":"linux","Architecture":"amd64"}]'; fi
elif [ "$1" = "compose" ]; then
 for arg in "$@"; do if [ "$arg" = "--images" ]; then printf '%s\\n' 'flubot:test'; fi; done
else exit 1
fi
`,{mode:0o700});
const env={...process.env,PATH:bin+path.delimiter+process.env.PATH};
const run=(script:string,args:string[])=>spawnSync(process.execPath,[script,...args],{env,encoding:'utf8'});
afterAll(async()=>rm(temp,{recursive:true,force:true}));
it('packages an allowlist with no credentials, data, automatic research activation or host build',async()=>{
 const out=path.join(temp,'bundle');const r=run('scripts/prepare-local-installation.mjs',['flubot:test',out]);expect(r.status).toBe(0);
 expect((await readdir(out)).sort()).toEqual(['README.md','compose.yaml','manage.mjs','manifest.json']);
 const compose=await readFile(path.join(out,'compose.yaml'),'utf8');expect(compose).not.toContain('build: .');expect(compose).toContain('APP_MODE: DEVELOPMENT');expect(compose).toContain('127.0.0.1:');
 const manifest=JSON.parse(await readFile(path.join(out,'manifest.json'),'utf8'));expect(manifest).toMatchObject({imageId:id,platform:'linux/amd64',stage:'PREVIEW_ONLY',researchReady:false,imageExported:false});
 const manager=path.join(out,'manage.mjs');expect(run(manager,['init']).status).toBe(0);
 const secret=await readFile(path.join(out,'.env.researcher'),'utf8');expect(secret).toMatch(/AUTH_SECRET=[a-f0-9]{64}/);expect(secret).toMatch(/POSTGRES_PASSWORD=[a-f0-9]{64}/);
 expect(run(manager,['init']).status).toBe(1);expect(await readFile(path.join(out,'.env.researcher'),'utf8')).toBe(secret);
 expect(run(manager,['check']).status).toBe(0);
 await writeFile(path.join(out,'compose.yaml'),compose.replace('DEVELOPMENT','RESEARCH'));
 expect(run(manager,['start']).status).toBe(1);
 expect(run('scripts/prepare-local-installation.mjs',['flubot:test',out]).status).toBe(1);
 expect(await readFile(path.join(out,'.env.researcher'),'utf8')).toBe(secret);
});
it('rejects option-like image names and bundles inside the repository',()=>{
 expect(run('scripts/prepare-local-installation.mjs',['--evil',path.join(temp,'evil')]).status).toBe(1);
 expect(run('scripts/prepare-local-installation.mjs',['flubot:test',path.resolve('local-installation')]).status).toBe(1);
});
