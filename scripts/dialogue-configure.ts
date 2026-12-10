import {createDatabase} from "../src/server/db/connection";
import {developmentEnvironment} from "./environment";
import {configureDialogue} from "../src/server/dialogue/admin";
async function main(){if(process.stdin.isTTY)throw new Error('JSON stdin required');let body='';for await(const chunk of process.stdin){body+=chunk;if(body.length>500000)throw new Error('Input too large');}const env=developmentEnvironment(),db=createDatabase(env);try{console.log(JSON.stringify(await configureDialogue(db,env,JSON.parse(body))));}finally{await db.pool.end();}}
main().catch(()=>{console.error('Dialogue configuration refused. Check DEVELOPMENT, pinned corpus, reviewed source support and unique run. Input not logged.');process.exitCode=1;});
