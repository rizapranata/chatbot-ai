// Run with playwright-cli run-code --filename after signing in as a student
// with a submitted assessment. Read-only: assessment mutations are blocked.
// eslint-disable-next-line @typescript-eslint/no-unused-expressions -- Playwright CLI evaluates this function expression.
async page => {
  let mutations = 0;
  await page.route('**/api/assessments*', async route => {
    if (route.request().method() !== 'GET') {
      mutations++;
      await route.abort();
    } else await route.continue();
  });
  const list = () => page.getByRole('heading', { name: 'Diagnosis & tes terjadwal', exact: true });
  const detail = () => page.getByRole('heading', { name: 'Pengumpulan tercatat', exact: true });
  const open = async () => {
    await page.getByRole('button', { name: 'Lihat status pengumpulan', exact: true }).first().click();
    await detail().waitFor();
    if (!new URL(page.url()).searchParams.get('attempt')) throw Error('Detail URL missing attempt');
  };
  const checkList = async () => {
    await list().waitFor();
    await page.getByRole('button', { name: 'Lihat status pengumpulan', exact: true }).first().waitFor();
    if (new URL(page.url()).searchParams.has('attempt') || await detail().count()) throw Error('Stale detail on list');
  };
  await page.goto(new URL('/siswa/tes', page.url()).href);
  await checkList();
  await open();
  const detailUrl = page.url();
  await page.getByRole('link', { name: 'Diagnosis & tes', exact: true }).click();
  await checkList();
  await open();
  await page.getByRole('link', { name: 'Kembali ke daftar tes', exact: true }).click();
  await checkList();
  await open();
  await page.goBack();
  await checkList();
  await page.goForward();
  await detail().waitFor();
  await page.reload();
  await detail().waitFor();
  await page.getByRole('link', { name: 'Kembali ke beranda', exact: true }).click();
  await page.waitForURL('**/siswa');
  await page.getByRole('link', { name: 'Diagnosis & tes', exact: true }).click();
  await checkList();
  await page.goto(detailUrl);
  await detail().waitFor();
  await page.getByRole('link', { name: 'Kembali ke daftar tes', exact: true }).click();
  await checkList();
  await page.screenshot({ path: 'docs/evidence/assessment-routing/list-after-return.png' });
  if (mutations !== 0) throw Error(`Unexpected assessment mutations: ${mutations}`);
  await page.unroute('**/api/assessments*');
  return { sidebarReturn: true, explicitReturn: true, browserBackForward: true, detailReload: true, homeThenList: true, directDetailUrl: true, assessmentMutations: mutations };
}
