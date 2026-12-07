import { z } from "zod";
import { concepts } from "../../features/assessment/contracts";
import { stages } from "../../features/learning/contracts";
export const pageMapSchema = z
  .array(
    z
      .object({
        page: z.number().int().positive(),
        concept: z.enum(concepts),
        stages: z.array(z.enum(stages)).min(1),
      })
      .strict(),
  )
  .min(1)
  .max(500);

export const importSchema = z
  .object({
    path: z.string().min(1),
    code: z.string().regex(/^[a-z0-9-]{1,80}$/),
    version: z.number().int().positive(),
    title: z.string().min(1).max(200),
    fixture: z.boolean(),
    purpose: z.enum(["MATERIAL", "ASSESSMENT_PRIVATE"]),
    importedBy: z.string().min(1).max(200),
    pageMap: pageMapSchema,
  })
  .strict();

export const reviewSchema = z
  .object({
    documentId: z.uuid(),
    reviewedBy: z.string().min(1),
    expertEvidence: z.array(z.string().min(1)).min(1),
    reviewedPages: z.array(z.number().int().positive()).min(1),
    formulasChecked: z.literal(true),
    extractionMatchesSource: z.literal(true),
    noAssessmentKeys: z.literal(true),
    approvedForStudentMaterial: z.literal(true),
  })
  .strict();
  
export type ExtractedPage = { page: number; text: string; warnings: string[] };
export type PageMap = z.infer<typeof pageMapSchema>;
export const indexSchema = z
  .object({
    code: z.string().regex(/^[a-z0-9-]{1,80}$/),
    version: z.number().int().positive(),
    documentIds: z.array(z.uuid()).min(1).max(20),
    fixture: z.boolean(),
    model: z.string().min(1).max(200),
    digest: z.string().regex(/^[a-f0-9]{64}$/),
    dimensions: z.number().int().min(1).max(2000),
  })
  .strict();
export const searchSchema = z
  .object({
    runId: z.uuid(),
    query: z.string().trim().min(1).max(1500),
    concept: z.enum(concepts),
    stage: z.enum(stages),
  })
  .strict();
