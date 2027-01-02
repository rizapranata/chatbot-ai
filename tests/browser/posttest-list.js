// Run with playwright-cli on the Jadwal page. All posttest-list data is synthetic.
async (page) => {
  const rows = Array.from({ length: 26 }, (_, index) => ({
    classId: `test-class-${26 - index}`,
    classCode: `Kelas ${String(26 - index).padStart(2, '0')}`,
    runCode: index === 25 ? 'Pelaksanaan Khusus' : 'Pelaksanaan Reguler',
    configurationReady: false,
    configurationReason: 'Data sintetis untuk uji tampilan.',
    opensAt: null, closesAt: null, durationSeconds: null,
    releasedOpens: null, releasedCloses: null,
  }));
  await page.route('**/api/posttest-schedules', route => route.fulfill({ json: { data: rows } }));
  await page.reload();
  const section = page.locator('.posttest-schedules');
  const classes = section.locator('tbody > tr:not([hidden])');
  const search = section.getByRole('searchbox', { name: 'Cari kelas atau pelaksanaan' });
  const next = section.getByRole('button', { name: 'Berikutnya', exact: true });
  const previous = section.getByRole('button', { name: 'Sebelumnya', exact: true });
  const assert = (value, message) => { if (!value) throw Error(message); };
  await search.waitFor();
  assert(await classes.count() === 10, 'Default page should contain 10 classes');
  assert((await classes.first().innerText()).includes('Kelas 26'), 'API newest-first order must be preserved');
  assert(await previous.isDisabled(), 'Previous must be disabled on first page');
  await next.click();
  assert((await classes.first().innerText()).includes('Kelas 16'), 'Second page should start with class 16');
  await next.click();
  assert(await classes.count() === 6 && await next.isDisabled(), 'Last page should contain six classes');
  await search.fill('  kELas 01  ');
  assert(await classes.count() === 1 && (await classes.first().innerText()).includes('Kelas 01'), 'Search must cover all pages, ignoring case and surrounding whitespace');
  assert(await previous.isDisabled() && await next.isDisabled(), 'Search resets pagination');
  await search.fill('khusus');
  assert(await classes.count() === 1 && (await classes.first().innerText()).includes('Kelas 01'), 'Run name should be searchable');
  await search.fill('tidak ditemukan');
  assert((await classes.innerText()).includes('Tidak ada hasil pencarian.'), 'Empty state should be explicit');
  await section.getByRole('button', { name: 'Hapus pencarian' }).click();
  await section.getByLabel('Kelas per halaman').selectOption('25');
  assert(await classes.count() === 25, 'Page size 25 should be respected');
  await next.click();
  assert(await classes.count() === 1, 'Last page should contain the remaining class');
  await section.getByLabel('Kelas per halaman').selectOption('50');
  assert(await classes.count() === 26 && await previous.isDisabled() && await next.isDisabled(), 'Changing page size resets to first page');
  await section.getByRole('button', { name: 'Lihat rincian Kelas 26', exact: true }).first().click();
  assert(await classes.count() === 27, 'Class details remain accessible');
  await page.setViewportSize({ width: 390, height: 844 });
  assert(await search.isVisible(), 'Search remains accessible on mobile');
  assert(!await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth), 'Mobile page must not overflow horizontally');
  return { pagination: true, searchAllPages: true, searchRun: true, emptyState: true, pageSizes: [10, 25, 50], classDetails: true, mobile: true };
}
