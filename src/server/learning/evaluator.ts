import { z } from "zod";
import type { Evidence, Stage } from "../../features/learning/contracts";
import type { LearningPackage } from "./plan";
export const evaluationSchema = z
  .object({
    assessment: z.enum([
      "CORRECT",
      "WRONG",
      "INCOMPLETE",
      "WEAK",
      "AMBIGUOUS",
      "IRRELEVANT",
    ]),
    missing: z.array(z.string()),
    sourceIds: z.array(z.string()),
    needsReview: z.boolean(),
  })
  .strict();

export type Evaluation = z.infer<typeof evaluationSchema>;
export const fields: Record<Stage, string[]> = {
  ORIENTATION: ["opinion", "reason"],
  PROBLEM: ["independent", "observed", "question"],
  PREDICTION: ["prediction", "reason"],
  INVESTIGATION: ["control", "observations"],
  ANALYSIS: ["pattern", "comparison"],
  CONCLUSION: ["concept", "reason"],
  REFLECTION: ["reflection", "reason"],
  APPLICATION: ["answer", "reason"],
};

export function missingEvidence(
  stage: Stage,
  evidence: Evidence,
  pack: LearningPackage,
) {
  const missing = fields[stage].filter(
    (f) =>
      f !== "observations" &&
      !(evidence[f as keyof Evidence] as string | undefined)?.trim(),
  );
  if (stage === "INVESTIGATION") {
    const rows = evidence.observations ?? [];
    if (
      rows.length < 3 ||
      new Set(rows.map((r) => r.x)).size < 3 ||
      rows.some(
        (r) =>
          !Number.isFinite(r.x) ||
          !Number.isFinite(r.y) ||
          r.x < pack.range.min ||
          r.x > pack.range.max ||
          r.unitX !== pack.range.unitX ||
          r.unitY !== pack.range.unitY,
      )
    )
      missing.push("observations");
  }
  return missing;
}
// No semantic claims: this recognises a documented synthetic test vocabulary only.
export function evaluateFixture(
  stage: Stage,
  evidence: Evidence,
  pack: LearningPackage,
  mode: "DEVELOPMENT" | "RESEARCH",
): Evaluation {
  if (mode !== "DEVELOPMENT" || !pack.fixture)
    throw new Error("Fixture evaluator prohibited");
  const missing = missingEvidence(stage, evidence, pack);
  const values = fields[stage]
    .flatMap((f) =>
      typeof evidence[f as keyof Evidence] === "string"
        ? [evidence[f as keyof Evidence] as string]
        : [],
    )
    .map((s) => s.trim().toLowerCase());
  const noCorrection = stage === "ORIENTATION" || stage === "PREDICTION";
  const assessment = values.includes("ambigu")
    ? "AMBIGUOUS"
    : values.includes("tidak relevan")
      ? "IRRELEVANT"
      : !noCorrection && values.includes("keliru")
        ? "WRONG"
        : missing.length
          ? "INCOMPLETE"
          : !noCorrection && values.includes("lemah")
            ? "WEAK"
            : "CORRECT";
  return evaluationSchema.parse({
    assessment,
    missing,
    sourceIds: [pack.version],
    needsReview: false,
  });
}
