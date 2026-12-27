import { z } from "zod";
import {
  importSchema,
  indexSchema,
  pageMapSchema,
  reviewSchema,
  type ExtractedPage,
} from "./contracts";
export const uploadSchema = importSchema
  .pick({ code: true, version: true, title: true, purpose: true })
  .strict();
// Draft review may be incomplete; publication still uses the strict reviewSchema.
export const draftReviewSchema = z
  .object({
    expertEvidence: z.array(z.string().trim().min(1).max(2000)).max(30),
    reviewedPages: z.array(z.number().int().positive()).max(500),
    formulasChecked: z.boolean(),
    extractionMatchesSource: z.boolean(),
    noAssessmentKeys: z.boolean(),
    approvedForStudentMaterial: z.boolean(),
  })
  .strict();
export const draftSchema = z
  .object({
    id: z.uuid(),
    revision: z.number().int().nonnegative(),
    pageMap: z.array(pageMapSchema.element).max(500).optional(),
    review: draftReviewSchema.optional(),
  })
  .strict();
export const operationSchema = z.discriminatedUnion("action", [
  z
    .object({
      action: z.literal("publish"),
      commandId: z.uuid(),
      draftId: z.uuid(),
      revision: z.number().int().nonnegative(),
    })
    .strict(),
  z
    .object({
      action: z.literal("index"),
      commandId: z.uuid(),
      documentIds: indexSchema.shape.documentIds,
      model: indexSchema.shape.model,
      runId: z.uuid().optional(),
    })
    .strict(),
  z
    .object({
      action: z.literal("bind"),
      commandId: z.uuid(),
      indexId: z.uuid(),
      runId: z.uuid(),
    })
    .strict(),
  z.object({ action: z.literal("retry"), jobId: z.uuid() }).strict(),
]);

export const failureMessages = {
  EXTRACTION_FAILED:
    "PDF gagal diekstrak. Periksa PDF, enkripsi, dan batas 500 halaman.",
  PROCESSING_FAILED:
    "Pemrosesan gagal. Periksa layanan dan penyimpanan, lalu coba kembali.",
  EMBEDDING_FAILED:
    "Embedding gagal. Periksa Ollama, model, dan dimensinya, lalu coba kembali.",
  VERSION_CONFLICT: "Kode dan versi sudah digunakan. Gunakan versi baru.",
  REVIEW_REQUIRED:
    "Pemetaan dan review seluruh halaman harus lengkap sebelum publikasi.",
  RUN_NOT_FOUND: "Pelaksanaan tidak ditemukan.",
  RUN_NOT_DRAFT: "Run harus berstatus DRAFT untuk menerima indeks.",
  FIXTURE_MISMATCH: "Materi asli tidak dapat dikaitkan ke pelaksanaan fixture.",
  RUN_ALREADY_BOUND:
    "Pelaksanaan sudah memiliki indeks tetap. Gunakan pelaksanaan baru.",
  MATERIAL_NOT_PUBLISHED:
    "Pilih materi asli yang sudah terbit; instrumen privat tidak dapat diindeks.",
  ACTOR_DISABLED: "Akun pemohon sudah tidak aktif atau tidak memiliki akses penelitian.",
} as const;
export type FailureCode = keyof typeof failureMessages;
export class MaterialFailure extends Error {
  constructor(
    public readonly code: FailureCode,
    public readonly status = 409,
  ) {
    super(failureMessages[code]);
  }
}
// Shared publication checks for the CLI and researcher workflow.
export function validatePublication(
  pages: ExtractedPage[],
  map: unknown,
  review: unknown,
) {
  const m = pageMapSchema.safeParse(map),
    r = reviewSchema.safeParse(review);
  if (
    !m.success ||
    !r.success ||
    !pages.length ||
    new Set(m.data.map((x) => x.page)).size !== m.data.length ||
    m.data.some((x) => !pages.some((p) => p.page === x.page)) ||
    pages.some(
      (p) =>
        p.warnings.includes("EMPTY_OR_SCANNED") ||
        p.warnings.includes("BROKEN_GLYPHS"),
    ) ||
    r.data.reviewedPages.length !== pages.length ||
    new Set(r.data.reviewedPages).size !== pages.length ||
    pages.some((p) => !r.data.reviewedPages.includes(p.page))
  )
    throw new MaterialFailure("REVIEW_REQUIRED");
}
