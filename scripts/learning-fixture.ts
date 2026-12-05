import { createDatabase } from "../src/server/db/connection";
import { developmentEnvironment } from "./environment";
import { configureLearningFixture } from "../src/server/learning/admin";
async function main(){
 if(process.stdin.isTTY||process.argv.length>2)throw new Error("JSON stdin required");
 const parts:Buffer[]=[];let size=0;for await(const chunk of process.stdin){size+=chunk.length;if(size>8192)throw new Error("Input too large");parts.push(Buffer.from(chunk));}
 const env=developmentEnvironment(),db=createDatabase(env);
 try{await configureLearningFixture(db,env,JSON.parse(Buffer.concat(parts).toString("utf8")));console.log("Synthetic development learning configured; not research material.");}finally{await db.pool.end();}
}
main().catch(()=>{console.error("Learning fixture configuration refused: check DEVELOPMENT, fixture run, explicit same-day window, and existing configuration.");process.exitCode=1;});
