async (page) => {
  const before = await (await page.request.get('http://localhost:3112/api/activities?workspace=1')).json();
  const selected = before.data.classes.filter(c => ['Stage5 B', 'Stage5 Unscheduled'].includes(c.name));
  if (selected.length !== 2) throw Error('Synthetic stage5 database required');
  const form = page.locator('.research-schedule-form');
  await form.getByRole('checkbox', {name: /^Stage5 B ·/}).check();
  await form.getByRole('checkbox', {name: /^Stage5 Unscheduled ·/}).check();
  for (const [label, start, end] of [['1. Pretest · 45 menit', '08:00', '09:00'], ['2. Pembelajaran · maksimal 90 menit', '09:00', '10:00'], ['3. Posttest · 45 menit', '10:00', '11:00']]) {
    const group = form.getByRole('group', {name: label, exact: true});
    await group.getByRole('textbox', {name: 'Tanggal', exact: true}).nth(0).fill('2035-01-15');
    await group.getByRole('textbox', {name: 'Tanggal', exact: true}).nth(1).fill('2035-01-15');
    await group.getByRole('textbox', {name: 'Jam WIB', exact: true}).nth(0).fill(start);
    await group.getByRole('textbox', {name: 'Jam WIB', exact: true}).nth(1).fill(end);
  }
  await form.getByRole('button', {name: 'Tinjau jadwal', exact: true}).click();
  const review = page.getByRole('region', {name: 'Tinjauan jadwal'});
  await review.waitFor();
  if (!(await review.textContent()).includes('Stage5 Unscheduled')) throw Error('Missing participant summary');
  await review.getByRole('button', {name: 'Simpan jadwal', exact: true}).click();
  await page.getByText('Jadwal tersimpan untuk 2 kelas.', {exact: true}).waitFor();
  const after = await (await page.request.get('http://localhost:3112/api/activities?workspace=1')).json();
  for (const c of before.data.classes) {
    const next = after.data.classes.find(n => n.id === c.id);
    if (selected.some(n => n.id === c.id)) {
      if (next.revision !== c.revision + 1 || Date.parse(next.pre.opensAt) !== Date.parse('2035-01-15T08:00:00+07:00')) throw Error('Selected class schedule mismatch');
    } else if (JSON.stringify(c) !== JSON.stringify(next)) throw Error('Unselected class changed');
  }
  await page.setViewportSize({width:390,height:844});
  await page.reload();
  await page.locator('.research-schedule-form').waitFor();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  if (overflow) throw Error('Horizontal overflow on mobile');
  await page.getByRole('checkbox',{name:/^Stage5 B ·/}).focus();
  await page.keyboard.press('Space');
  if (!await page.getByRole('checkbox',{name:/^Stage5 B ·/}).isChecked()) throw Error('Keyboard selection failed');
  return {savedClasses:2,unselectedUnchanged:true,wibStoredCorrectly:true,mobileOverflow:false,keyboard:true};
}
