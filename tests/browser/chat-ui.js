async (page) => {
 const session = {id:'preview',revision:1,fixture:false,dialogueReady:true,evaluatorAvailable:false,writable:true,status:'IN_PROGRESS',concept:'HYDROSTATIC',stage:'REFLECTION',targetNumber:1,questionId:'preview-question',prompt:'Apa yang membuatmu yakin? Coba lihat lagi datamu.',fields:['reflection'],draft:{},feedback:'',clarifications:0,hints:0,explanationShown:false,history:[],investigation:null};
 let turns=[]; let saved=0;
 await page.route('**/api/learning*', async route => {
  const request=route.request();
  if(request.method()==='PATCH') { const data=request.postDataJSON(); session.draft=data.evidence; session.revision++; saved++; }
  await route.fulfill({json:{data:session}});
 });
 await page.route('**/api/dialogue*', async route => {
  const req=route.request();
  if(req.method()==='POST') { const data=req.postDataJSON(); turns.push({id:'turn-1',commandId:data.commandId,message:data.message,status:'QUEUED',reply:null}); await route.fulfill({json:{data:turns[0]}}); }
  else await route.fulfill({json:{data:turns}});
 });
 await page.setViewportSize({width:1440,height:1000});
 await page.goto('http://localhost:3119/?session=preview');
 await page.getByRole('heading',{name:'Tekanan hidrostatis',exact:true}).waitFor();
 await page.getByLabel('Refleksi',{exact:true}).fill('Saya membandingkan tekanan pada kedalaman yang berbeda.');
 await page.waitForFunction(()=>document.querySelector('.learning-save-status')?.textContent==='Jawaban tersimpan.');
 if(!saved) throw Error('Autosave not called');
 await page.getByLabel('Apa yang ingin kamu tanyakan?').fill('Bagaimana saya menjelaskan alasan dari data?');
 await page.getByRole('button',{name:'Kirim pertanyaan',exact:true}).click();
 await page.getByText('Pesanmu sedang mengantre.',{exact:false}).waitFor();
 if(!await page.getByLabel('Apa yang ingin kamu tanyakan?').isDisabled()) throw Error('Queue does not lock composer');
 turns[0].status='COMPLETED'; turns[0].reply='Coba lihat perbedaan datamu. Apa yang kamu temukan?'; turns[0].mode='OLLAMA_VALIDATED'; session.clarifications=1;
 await page.getByText(turns[0].reply,{exact:false}).waitFor();
 await page.screenshot({path:'docs/evidence/chat-ui/desktop.png',fullPage:true});
 await page.reload();
 await page.getByText(turns[0].message,{exact:false}).waitFor();
 session.clarifications=2;
 await page.reload();
 await page.getByText('Dua kesempatan bantuan sudah digunakan.',{exact:false}).waitFor();
 if(!await page.getByRole('button',{name:'Kirim pertanyaan',exact:true}).isDisabled()) throw Error('Limit not locked');
 await page.setViewportSize({width:390,height:844});
 await page.screenshot({path:'docs/evidence/chat-ui/mobile.png',fullPage:true});
 if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)) throw Error('Mobile overflow');
 session.writable=false; await page.reload();
 await page.getByText('Percakapan ditutup untuk sesi ini.',{exact:false}).waitFor();
 if(!await page.getByRole('button',{name:'Kirim jawaban (belum dinilai)',exact:true}).isDisabled()) throw Error('Read-only not locked');
 console.log(JSON.stringify({source:'actual React components with mocked APIs; not live Ollama',autosave:true,queuedLock:true,reply:true,reload:true,quotaLock:true,readOnly:true,mobileOverflow:false}));
}
