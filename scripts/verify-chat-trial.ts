// Technical QA only: completes PRE on the explicitly separate verification account.
// Does not complete PRE, send messages or change results for the user's trial student.
import { readFile,writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { developmentEnvironment } from './environment';
import { createDatabase } from '../src/server/db/connection';
import { instrumentSchema } from '../src/server/assessment/instrument';
import { startAttempt,accessAttempt } from '../src/server/assessment/service';
import { startLearning } from '../src/server/learning/service';
import { enqueue } from '../src/server/dialogue/service';
async function main(){
 const env=developmentEnvironment(),db=createDatabase(env);
 try{
  const info=JSON.parse(await readFile(process.env.CHAT_TRIAL_REPORT ?? '/tmp/flubot-chat-trial-result.json','utf8'));
  const row=(await db.pool.query("SELECT e.id,a.username,c.code FROM enrollments e JOIN accounts a ON a.id=e.account_id JOIN classes c ON c.id=e.class_id WHERE a.id=$1 AND e.research_run_id=$2",[info.qaStudentId,info.runId])).rows[0];
  if(!row?.username.startsWith('verifikasi-chat-')||!row.code.startsWith('VERIFIKASI-CHAT-')||info.qaStudentId===info.studentId)throw Error('Dedicated QA identity required');
  const identity={id:info.qaStudentId,role:'STUDENT' as const,username:row.username,expiresAt:new Date(Date.now()+3600000).toISOString()};
  const source=(await db.pool.query("SELECT i.payload FROM assessment_configs c JOIN instrument_versions i ON i.id=c.instrument_id WHERE c.run_id=$1 AND c.phase='PRE'",[info.runId])).rows[0];
  const instrument=instrumentSchema.parse(source.payload);
  let a=await startAttempt(db,env,identity,row.id,'PRE');
  if(a.status==='OPEN'){
   for(let n=0;n<a.items.length;n++){
    if(a.currentIndex!==n)a=await accessAttempt(db,env,identity,a.id,{action:'navigate',revision:a.revision,index:n});
    const item=a.items[n],key=instrument.items.find(i=>i.id===item.id)!.key;
    a=await accessAttempt(db,env,identity,a.id,{action:'save',revision:a.revision,itemId:item.id,response:{...key,confident:true}});
   }
   a=await accessAttempt(db,env,identity,a.id,{action:'submit',revision:a.revision});
  }
  const session=await startLearning(db,env,identity,row.id);
  if(!session.dialogueReady)throw Error('Dialogue not ready');
  const turn=await enqueue(db,env,identity,{sessionId:session.id,commandId:randomUUID(),revision:session.revision,message:'Saya ingin memeriksa alasan tentang tekanan hidrostatis: selisih tekanan bergantung pada massa jenis fluida, gravitasi, dan selisih kedalaman. Bagaimana saya merefleksikan alasan saya?'});
  await writeFile('/tmp/flubot-chat-qa.json',JSON.stringify({qaOnly:true,preSubmitted:a.status==='SUBMITTED',sessionId:session.id,stage:session.stage,dialogueReady:session.dialogueReady,turnId:turn.id,userStudentUntouched:true},null,2),{mode:0o600});
  console.log(JSON.stringify({qaOnly:true,preSubmitted:a.status==='SUBMITTED',stage:session.stage,dialogueReady:session.dialogueReady,turnQueued:turn.status,userStudentUntouched:true}));
 }finally{await db.pool.end();}
}
main().catch(e=>{console.error(e instanceof Error?e.message:'Verification failed');process.exitCode=1;});
