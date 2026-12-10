import {loadEnvConfig} from "@next/env";
import {getEnvironment} from "../src/config/env";
import {createDatabase} from "../src/server/db/connection";
import {processOne} from "../src/server/dialogue/worker";
loadEnvConfig(process.cwd(),true);
const env=getEnvironment(),db=createDatabase(env),stop=new AbortController();
process.on('SIGTERM',()=>stop.abort());process.on('SIGINT',()=>stop.abort());
async function main(){try{do{try{await processOne(db,env,undefined,stop.signal);}catch{console.error(JSON.stringify({event:'dialogue_worker_failed'}));if(process.argv.includes('--once'))process.exitCode=1;}if(process.argv.includes('--once')||stop.signal.aborted)break;await new Promise(r=>setTimeout(r,500));}while(!stop.signal.aborted);}finally{await db.pool.end();}}
void main();
