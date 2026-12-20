// Run with playwright-cli after login and opening the dedicated QA learning session.
// Sends one message and consumes one clarification only on the QA account.
// eslint-disable-next-line @typescript-eslint/no-unused-expressions -- Evaluated by Playwright CLI.
async page => {
  if (!await page.getByText(/^verifikasi-chat-/).count()) throw Error('QA account required');
  const panel=page.getByRole('region',{name:'Dialog Sokratik'});
  const started=Date.now();
  const count=await panel.getByRole('log').locator('article').count();
  await panel.getByLabel('Apa yang ingin kamu tanyakan?',{exact:true}).fill('Saya ingin memeriksa alasan tentang tekanan hidrostatis: selisih tekanan bergantung pada massa jenis fluida, gravitasi, dan selisih kedalaman. Bagaimana saya merefleksikan alasan saya?');
  await panel.getByRole('button',{name:'Kirim pertanyaan',exact:true}).click();
  const reply=panel.getByRole('log').locator('article').nth(count);
  await reply.locator('small').waitFor({timeout:120000});
  const elapsedMs=Date.now()-started;
  const mode=await reply.locator('small').innerText();
  const text=await reply.innerText();
  if(!text.includes('Apa yang membuatmu yakin? Coba lihat lagi datamu.')) throw Error('Approved guidance was not received');
  await reply.scrollIntoViewIfNeeded();
  await panel.screenshot({path:'docs/evidence/chat-recovery/browser-dialogue.png'});
  await page.reload();
  await page.getByRole('heading',{name:'Tanya FluBot'}).waitFor();
  await page.getByRole('log').filter({hasText:'Saya ingin memeriksa alasan tentang tekanan hidrostatis'}).waitFor();
  const persisted=await page.getByRole('log').innerText();
  if(!persisted.includes('Saya ingin memeriksa alasan tentang tekanan hidrostatis'))throw Error('Message not persisted');
  return {sentFromBrowser:true,elapsedMs,mode,approvedReply:text.includes('Apa yang membuatmu yakin? Coba lihat lagi datamu.'),survivedReload:true};
}
