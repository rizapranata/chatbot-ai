import {loadEnvConfig} from '@next/env';
import {getEnvironment} from '../src/config/env';
import {createDatabase} from '../src/server/db/connection';
import {processMaterialJob} from '../src/server/materials/management-worker';
loadEnvConfig(process.cwd(),true);
const env=getEnvironment(),db=createDatabase(env);let stopped=false;
process.on('SIGTERM',()=>{stopped=true;});process.on('SIGINT',()=>{stopped=true;});
async function main(){try{do{try{await processMaterialJob(db,env);}catch{console.error(JSON.stringify({event:'material_worker_failed'}));if(process.argv.includes('--once'))process.exitCode=1;}if(stopped||process.argv.includes('--once'))break;await new Promise(r=>setTimeout(r,1000));}while(!stopped);}finally{await db.pool.end();}}
void main();
