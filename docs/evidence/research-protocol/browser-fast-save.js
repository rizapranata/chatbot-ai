async (page) => {
  let delayed = 0;
  await page.route("**/api/assessments?*", async (route) => {
    const req = route.request();
    if (
      req.method() === "PATCH" &&
      req.postDataJSON().action === "save" &&
      delayed++ === 0
    ) {
      const response = await route.fetch();
      await new Promise((resolve) => setTimeout(resolve, 900));
      await route.fulfill({ response });
    } else await route.continue();
  });
  const saving = page.waitForRequest(
    (req) => req.method() === "PATCH" && req.postDataJSON()?.action === "save",
  );
  await page.locator("input[name=answer]").first().check();
  await saving;
  await page.locator("input[name=reason]").first().check();
  await page.getByRole("radio", { name: "Tidak yakin", exact: true }).check();
  await page.locator("input[name=answer]").last().check();
  await page.waitForFunction(() =>
    [...document.querySelectorAll("button")].some(
      (b) => b.textContent === "Berikutnya" && !b.disabled,
    ),
  );
  const before = await page.evaluate(async () => {
    const id = new URL(location.href).searchParams.get("attempt");
    return (await (await fetch("/api/assessments?id=" + id)).json()).data;
  });
  const first = before.items[0],
    response = before.responses[first.id];
  if (
    response.answer !== first.answers.at(-1).id ||
    response.reason !== first.reasons[0].id ||
    response.confident !== false
  )
    throw Error("Fast edit lost");
  await page.reload();
  await page
    .getByRole("heading", { name: "Butir 1 dari 15", exact: true })
    .waitFor();
  if (
    !(await page.locator("input[name=answer]").last().isChecked()) ||
    !(await page
      .getByRole("radio", { name: "Tidak yakin", exact: true })
      .isChecked())
  )
    throw Error("Reload lost answer");
  for (let n = 1; n < 15; n++) {
    await page.getByRole("button", { name: "Berikutnya", exact: true }).click();
    await page
      .getByRole("heading", { name: `Butir ${n + 1} dari 15`, exact: true })
      .waitFor();
    await page.locator("input[name=answer]").first().check();
    await page.locator("input[name=reason]").first().check();
    await page.getByRole("radio", { name: "Tidak yakin", exact: true }).check();
    const text = n === 14 ? "Kumpulkan jawaban" : "Berikutnya";
    await page.waitForFunction(
      (text) =>
        [...document.querySelectorAll("button")].some(
          (b) => b.textContent === text && !b.disabled,
        ),
      text,
    );
  }
  await page
    .getByRole("button", { name: "Kumpulkan jawaban", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Ya, kumpulkan", exact: true })
    .click();
  await page
    .getByRole("heading", { name: "Pengumpulan tercatat", exact: true })
    .waitFor();
  await page.reload();
  await page
    .getByText(
      "Tes terkirim. Hasil dan pembahasan dikelola guru dan peneliti.",
      { exact: true },
    )
    .waitFor();
  const result = await page.evaluate(async () => {
    const id = new URL(location.href).searchParams.get("attempt");
    return (await (await fetch("/api/assessments?id=" + id)).json()).data;
  });
  if (
    result.status !== "SUBMITTED" ||
    result.items.length ||
    result.plan.length ||
    Object.keys(result.responses).length
  )
    throw Error("Final privacy failed");
  return {
    synthetic: true,
    login: true,
    fastEditsDuringDelayedSave: true,
    delayMs: 900,
    reloadPreservesAnswer: true,
    preItemsSubmitted: 15,
    finalStatus: result.status,
    finalResultsRestricted: result.resultsRestricted,
    finalItems: result.items.length,
    finalPlan: result.plan.length,
  };
};
