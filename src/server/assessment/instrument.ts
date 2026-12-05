import { createHash } from "node:crypto";
import { z } from "zod";
import { concepts } from "../../features/assessment/contracts";
const id = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);
const option = z
  .object({ id, text: z.string().trim().min(1).max(3000) })
  .strict();
const item = z
  .object({
    id,
    sourceNumber: z.number().int().min(1).max(15).optional(),
    referencesItemId: id.optional(),
    concept: z.enum(concepts),
    prompt: z.string().trim().min(1).max(6000),
    answers: z.array(option).min(2).max(8),
    reasons: z.array(option).min(2).max(8),
    key: z.object({ answer: id, reason: id }).strict(),
  })
  .strict();

export const instrumentSchema = z
  .object({
    code: id,
    version: z.number().int().positive(),
    status: z.enum(["DRAFT", "VALIDATED"]),
    fixture: z.boolean(),
    title: z.string().trim().min(1).max(200),
    form: z
      .object({
        pairId: id,
        phase: z.enum(["PRE", "POST"]),
        sourceDocument: z.string().trim().min(1).max(300),
        sourceChecksum: z.string().regex(/^[a-f0-9]{64}$/),
        sourcePages: z.array(z.number().int().positive()).min(1).max(100),
        consecutiveGroups: z.array(z.array(id).min(2).max(14)).max(7),
      })
      .strict()
      .optional(),
    validation: z
      .object({
        expertReviews: z.array(z.string().trim().min(1)).length(3),
        aikenVReport: z.string().trim().min(1),
        itemAnalysisReport: z.string().trim().min(1),
        kr20Report: z.string().trim().min(1),
        empiricalSampleSize: z.number().int().min(30),
        supervisorApproval: z.string().trim().min(1),
      })
      .strict()
      .optional(),
    items: z.array(item).length(15),
  })
  .strict()
  .superRefine((p, ctx) => {
    const fail = (message: string) => ctx.addIssue({ code: "custom", message });
    if (p.status === "VALIDATED" && (!p.validation || p.fixture))
      fail(
        "Validated version requires real validation evidence and cannot be a fixture.",
      );
    if (new Set(p.items.map((i) => i.id)).size !== 15)
      fail("Duplicate item IDs.");
    for (const c of concepts)
      if (p.items.filter((i) => i.concept === c).length !== 5)
        fail("Exactly five items per concept required.");
    const groups = p.form?.consecutiveGroups ?? [];
    const grouped = groups.flat();
    if (
      new Set(grouped).size !== grouped.length ||
      grouped.some((id) => !p.items.some((i) => i.id === id))
    )
      fail("Groups must reference unique existing items.");
    if (
      p.form &&
      (p.items.some((i) => i.sourceNumber === undefined) ||
        new Set(p.items.map((i) => i.sourceNumber)).size !== 15)
    )
      fail("Parallel form requires unique source numbers 1–15.");
    for (const i of p.items) {
      if (
        i.referencesItemId &&
        !groups.some(
          (g) =>
            g.indexOf(i.id) > 0 &&
            g[g.indexOf(i.id) - 1] === i.referencesItemId,
        )
      )
        fail("Referenced item must immediately precede item in a group.");
      for (const options of [i.answers, i.reasons])
        if (new Set(options.map((o) => o.id)).size !== options.length)
          fail("Duplicate option IDs.");
      if (
        !i.answers.some((o) => o.id === i.key.answer) ||
        !i.reasons.some((o) => o.id === i.key.reason)
      )
        fail("Key must reference existing options.");
    }
  });

export type Instrument = z.infer<typeof instrumentSchema>;

export function checksum(pack: Instrument) {
  return createHash("sha256").update(JSON.stringify(pack)).digest("hex");
}

// An owner draft is genuine source content, never relabeled as a synthetic fixture.
export function isOwnerDraft(pack: Instrument, phase: string) {
  return (
    !pack.fixture &&
    pack.status === "DRAFT" &&
    !!pack.form &&
    pack.form.phase === phase
  );
}
