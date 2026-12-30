// Trusted operator entry point. Uses exactly the same class selection, revisions,
// authorization, readiness and locking rules as the web form; no global fallback.
import { createDatabase } from "../src/server/db/connection";
import { developmentEnvironment } from "./environment";
import { createActivity } from "../src/server/activities/service";
import type { Identity } from "../src/server/auth/identity";
import { z } from "zod";
async function main() {
  const chunks:Buffer[]=[];let size=0;
  for await (const chunk of process.stdin) {size+=chunk.length;if(size>512000) throw Error("Input too large");chunks.push(chunk);}
  const input=z.object({actorId:z.uuid(),schedule:z.unknown()}).strict().parse(JSON.parse(Buffer.concat(chunks).toString("utf8")));
  const env=developmentEnvironment(),db=createDatabase(env);
  try {
    const actor=(await db.pool.query<Identity>("SELECT id,username,role FROM accounts WHERE id=$1 AND enabled AND role IN ('ADMIN','RESEARCHER')",[input.actorId])).rows[0];
    if(!actor) throw Error("Authorized operator required");
    await createActivity(db,env,{...actor,expiresAt:new Date(Date.now()+60000).toISOString()},input.schedule);
    console.log("Selected class schedules saved.");
  } finally {await db.pool.end();}
}
void main().catch(()=>{console.error("Class scheduling refused. Check class selection, revisions, readiness and membership lock. No input logged.");process.exitCode=1;});
