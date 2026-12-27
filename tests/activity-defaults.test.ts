import { expect, it } from "vitest";
import type { ActivityCatalog } from "../src/features/activities/contracts";
import { activityNeedsDraftConsent, availableActivityTemplates, defaultActivityTemplate } from "../src/features/activities/defaults";

function catalog(): ActivityCatalog {
  return {
    instruments: [
      { id: "pre", label: "Pre", phase: "PRE", pairId: "pair", status: "VALIDATED" },
      { id: "post", label: "Post", phase: "POST", pairId: "pair", status: "VALIDATED" },
      { id: "draft", label: "Draft", phase: "PRE", pairId: "pair", status: "DRAFT" },
    ],
    materials: [{ id: "material", label: "Materi" }],
    templates: [{ id: "ready", name: "Ready", packageVersion: "1", reviewReference: "review",
      protocol: "confirmation-2026-12-15", preInstrumentId: "pre", postInstrumentId: "post",
      materialIndexId: "material", preMinutes: 45, postMinutes: 45, allowOwnerDraft: false,
      hasDialogue: true, hasFollowup: false }],
  };
}
it("skips incomplete packages instead of silently creating a chatbot-less activity", () => {
  for (const patch of [{ hasDialogue: false }, { materialIndexId: "missing" }, { preInstrumentId: null }, { postInstrumentId: "pre" }]) {
    const c = catalog(); c.templates[0] = { ...c.templates[0], ...patch };
    expect(defaultActivityTemplate(c)).toBeUndefined();
  }
  const c = catalog(); c.instruments[1].pairId = "other";
  expect(availableActivityTemplates(c)).toEqual([]);
});
it("prefers a validated protocol package over a newer draft or legacy package", () => {
  const c = catalog();
  c.templates.unshift({ ...c.templates[0], id: "draft-package", preInstrumentId: "draft", allowOwnerDraft: true });
  c.templates.unshift({ ...c.templates[1], id: "legacy", protocol: null });
  expect(defaultActivityTemplate(c)?.id).toBe("ready");
});
it("requires fresh draft consent even when the source previously allowed drafts", () => {
  const c = catalog(); c.templates[0].preInstrumentId = "draft"; c.templates[0].allowOwnerDraft = true;
  expect(defaultActivityTemplate(c)?.id).toBe("ready");
  expect(activityNeedsDraftConsent(c, c.templates[0])).toBe(true);
});
it("keeps newest-first order among equally eligible packages and handles an empty catalog", () => {
  const c = catalog(); c.templates.unshift({ ...c.templates[0], id: "newest" });
  expect(defaultActivityTemplate(c)?.id).toBe("newest");
  c.templates = [];
  expect(defaultActivityTemplate(c)).toBeUndefined();
});
