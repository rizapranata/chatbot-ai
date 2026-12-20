import { z } from "zod";

// This records the owner's report of an oral approval. It is not a fabricated
// signature, written expert report, psychometric study, or independently verified claim.
export const oralApprovalSchema = z
  .object({
    kind: z.literal("ORAL_SUPERVISOR"),
    reportedBy: z.string().trim().min(1).max(200),
    reportedOn: z.iso.date(),
    approverRole: z.literal("DOSEN_PEMBIMBING"),
    statement: z.string().trim().min(1).max(2000),
    reference: z.string().trim().min(1).max(1000),
    contentChecksum: z.string().regex(/^[a-f0-9]{64}$/),
  })
  .strict();
export const empiricalValidationSchema = z
  .object({
    expertReviews: z.array(z.string().trim().min(1)).length(3),
    aikenVReport: z.string().trim().min(1),
    itemAnalysisReport: z.string().trim().min(1),
    kr20Report: z.string().trim().min(1),
    empiricalSampleSize: z.number().int().min(30),
    supervisorApproval: z.string().trim().min(1),
  })
  .strict();
export const validationSchema = z.union([
  empiricalValidationSchema,
  oralApprovalSchema,
]);
export type Validation = z.infer<typeof validationSchema>;
export function validationReferences(value: Validation | undefined) {
  if (!value) return [];
  return "kind" in value
    ? [value.reference]
    : [
        ...value.expertReviews,
        value.aikenVReport,
        value.itemAnalysisReport,
        value.kr20Report,
        value.supervisorApproval,
      ];
}
export function validationBasis(value: Validation | undefined) {
  return !value
    ? "UNRECORDED"
    : "kind" in value
      ? "ORAL_SUPERVISOR"
      : "DOCUMENTED_EMPIRICAL";
}
