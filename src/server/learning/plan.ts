import { mediaConfigSchema } from "../investigation/config";
import { z } from "zod";
import { concepts, type Concept } from "../../features/assessment/contracts";
import type { Results } from "../assessment/scoring";
const target = z
  .object({
    id: z.string().min(1).max(64),
    concept: z.enum(concepts),
    itemIds: z.array(z.string().min(1)).min(1).max(15),
    prerequisite: z.number().int().nonnegative(),
    cognitive: z.number().int().min(1).max(6),
    sourceNumber: z.number().int().min(1).max(15),
  })
  .strict();

export const packageSchema = z
  .object({
    media: mediaConfigSchema.optional(),
    version: z.string().min(1).max(100),
    fixture: z.boolean(),
    evaluator: z.literal("UNAVAILABLE").optional(),
    reviewReference: z.string().trim().min(1).max(1000).optional(),
    prompts: z
      .record(z.string().min(1).max(200), z.string().trim().min(1).max(4000))
      .optional(),
    targets: z.array(target).min(3).max(15),
    applicationCount: z.number().int().min(1).max(5),
    range: z
      .object({
        min: z.number().finite(),
        max: z.number().finite(),
        unitX: z.string().min(1),
        unitY: z.string().min(1),
      })
      .strict(),
  })
  .strict()
  .superRefine((p, ctx) => {
    if (
      p.fixture
        ? p.version !== "stage5-synthetic-v1"
        : p.version === "stage5-synthetic-v1" ||
          p.evaluator !== "UNAVAILABLE" ||
          !p.reviewReference ||
          !p.prompts ||
          !Object.keys(p.prompts).length
    )
      ctx.addIssue({
        code: "custom",
        message:
          "Explicit non-fixture prompts, review reference and unavailable evaluator required",
      });
    if (
      concepts.some(
        (c) =>
          p.targets.filter((t) => t.concept === c).length > p.applicationCount,
      )
    )
      ctx.addIssue({
        code: "custom",
        message: "Application package must cover every target",
      });
    if (
      p.range.min >= p.range.max ||
      new Set(p.targets.map((t) => t.id)).size !== p.targets.length ||
      new Set(p.targets.flatMap((t) => t.itemIds)).size !==
        p.targets.flatMap((t) => t.itemIds).length
    )
      ctx.addIssue({
        code: "custom",
        message: "Invalid package mapping/range",
      });
  });

export type LearningPackage = z.infer<typeof packageSchema>;
export type ConceptPlan = {
  concept: Concept;
  route: "SC" | "MSC" | "LK";
  targets: { id: string; itemIds: string[] }[];
};

export function buildPlan(
  results: Results,
  pack: LearningPackage,
): ConceptPlan[] {
  return concepts.map((concept) => {
    const category = results.concepts.find(
      (c) => c.concept === concept,
    )?.category;
    if (!category || category === "INCOMPLETE")
      throw new Error("Original result requires review");
    const relevant = results.items.filter(
      (i) => i.concept === concept && i.category !== "SC",
    );
    if (category === "SC") return { concept, route: category, targets: [] };
    const selected = pack.targets.filter(
      (t) =>
        t.concept === concept &&
        t.itemIds.some((id) => relevant.some((i) => i.id === id)),
    );
    if (relevant.some((i) => !selected.some((t) => t.itemIds.includes(i.id))))
      throw new Error("Missing target mapping");
    selected.sort(
      (a, b) =>
        a.prerequisite - b.prerequisite ||
        Number(b.cognitive === 4) - Number(a.cognitive === 4) ||
        a.sourceNumber - b.sourceNumber,
    );
    // LK builds the complete core in one inquiry, retaining all affected indicators.
    return {
      concept,
      route: category,
      targets:
        category === "LK"
          ? [{ id: `${concept}-core`, itemIds: relevant.map((i) => i.id) }]
          : selected.map((t) => ({ id: t.id, itemIds: t.itemIds })),
    };
  });
}
