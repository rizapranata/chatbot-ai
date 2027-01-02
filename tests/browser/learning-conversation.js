// Run against the actual React component preview on port 3119, with simulated APIs.
// eslint-disable-next-line @typescript-eslint/no-unused-expressions
async page => {
 const session = {id:'preview',revision:1,fixture:false,dialogueReady:true,evaluatorAvailable:false,writable:true,status:'IN_PROGRESS',concept:'HYDROSTATIC',stage:'ORIENTATION',targetNumber:1,questionId:'orientation',prompt:'Mengapa dinding bendungan bagian bawah lebih tebal? Sampaikan pendapat beserta alasanmu.',fields:['opinion','reason'],draft:{opinion:'Pendapat lama',reason:'Alasan lama'},feedback:'',clarifications:0,hints:0,explanationShown:false,history:[],investigation:null};
 let saves=0, submissions=0, fail=false, delayed=false, turns=[];
 let releaseSave, markSaveStarted;
 const saveStarted = new Promise(resolve => { markSaveStarted = resolve; });
 const saveRelease = new Promise(resolve => { releaseSave = resolve; });
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/api/learning*',async route=>{
  const req=route.request();
  if(req.method()==='PATCH') {
   const data=req.postDataJSON();
   if(fail){await route.fulfill({status:500,json:{error:{message:'Koneksi uji gagal.'}}});return;}
   if(data.revision!==session.revision) throw Error('Stale revision sent');
   if(data.action==='save'){
    if(delayed){markSaveStarted();await saveRelease;}
    session.draft=data.evidence;saves++;
   }else{
    submissions++;
    session.history.push({at:new Date().toISOString(),stage:session.stage,evidence:data.evidence,feedback:'Bukti tersimpan. Belum dapat dinilai.'});
    session.draft={};
   }
   session.revision++;
  }
  await route.fulfill({json:{data:session}});
 });
 await page.route('**/api/dialogue*',async route=>{
  if(route.request().method()==='POST'){
   const data=route.request().postDataJSON();
   const turn={id:'help-1',commandId:data.commandId,message:data.message,createdAt:new Date().toISOString(),status:'QUEUED',reply:null,mode:null};
   turns.push(turn);await route.fulfill({json:{data:turn}});
  }else await route.fulfill({json:{data:turns}});
 });
 await page.setViewportSize({width:1440,height:1000});
 await page.goto('http://127.0.0.1:3119/?session=preview');
 const input=page.getByRole('textbox',{name:'Ceritakan alasanmu',exact:true});
 await input.waitFor();
 if(await input.inputValue()!=='Pendapat: Pendapat lama\n\nAlasan: Alasan lama')throw Error('Legacy draft lost');
 delayed=true;
 await input.fill('Jawaban pertama');
 await Promise.race([saveStarted, new Promise((_, reject) => setTimeout(() => reject(Error('Autosave did not start')), 10000))]);
 if(await input.isDisabled() || !await input.evaluate(el=>el===document.activeElement))throw Error('Autosave interrupted input focus');
 await input.fill('Jawaban terbaru dengan alasan lengkap.');
 delayed=false;releaseSave();
 await page.waitForTimeout(100);
 if(await input.inputValue()!=='Jawaban terbaru dengan alasan lengkap.')throw Error('Delayed save overwrote new text');
 await page.getByText('Draft tersimpan.',{exact:true}).waitFor();
 if(session.draft.response!=='Jawaban terbaru dengan alasan lengkap.' || saves<2)throw Error('Latest text not saved');
 await page.getByRole('button',{name:'Simpan draft',exact:true}).click();
 await page.getByText('Draft tersimpan.',{exact:true}).waitFor();
 if(!await input.inputValue())throw Error('Save draft cleared input');
 fail=true;
 await page.getByRole('button',{name:'Kirim jawaban (belum dinilai)',exact:true}).click();
 await page.getByRole('alert').waitFor();
 if(!await input.inputValue())throw Error('Failed submit lost text');
 fail=false;
 await page.getByRole('button',{name:'Sinkronkan status server',exact:true}).click();
 await page.getByRole('button',{name:'Kirim jawaban (belum dinilai)',exact:true}).click();
 await page.getByRole('log').getByText('Jawaban terbaru dengan alasan lengkap.',{exact:true}).waitFor();
 if(await input.inputValue())throw Error('Successful submit did not clear input');
 if(submissions!==1)throw Error('Duplicate submission');
 await page.reload();await input.waitFor();
 if(await input.inputValue())throw Error('Submitted draft reappeared');
 await page.getByRole('log').getByText('Jawaban terbaru dengan alasan lengkap.',{exact:true}).waitFor();
 await page.getByRole('button',{name:'Minta petunjuk',exact:true}).click();
 await page.getByLabel('Apa yang ingin kamu tanyakan?').fill('Apa yang perlu saya amati?');
 await page.getByRole('button',{name:'Kirim pertanyaan',exact:true}).click();
 await page.getByText('Pesanmu sedang mengantre.',{exact:false}).waitFor();
 turns[0].status='DONE';turns[0].reply='Bandingkan kedalaman dua titik.';turns[0].mode='PROCESS_ONLY';session.clarifications=1;
 await page.getByText(turns[0].reply,{exact:false}).waitFor();
 await page.getByRole('button',{name:'Jawaban',exact:true}).click();
 await page.getByRole('log').evaluate(el => {el.scrollTop = 0;});
 await page.screenshot({path:'/private/tmp/learning-conversation-desktop.png',fullPage:true});
 await page.setViewportSize({width:390,height:844});
 await page.getByRole('log').evaluate(el => {el.scrollTop = 0;});
 await page.screenshot({path:'/private/tmp/learning-conversation-mobile.png',fullPage:true});
 if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth))throw Error('Mobile overflow');
 session.writable=false;await page.reload();await input.waitFor();
 if(!await input.isDisabled())throw Error('Read-only input enabled');
 if(errors.length)throw Error(errors.join('\n'));
 return {autosaveFocus:true,lateResponsePreservesTyping:true,saveRetainsDraft:true,failedSendRetainsText:true,submitClears:true,historyAfterReload:true,help:true,readOnly:true,mobileOverflow:false};
}
