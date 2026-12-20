import { z } from "zod";
import { stages, type Stage } from "../../features/learning/contracts";
export const PROMPT_VERSION = "socratic-selection-v2-id-only";
export const LIMITED =
  "Materi atau naskah tervalidasi untuk pertanyaan ini belum tersedia. Jawaban belum dapat dinilai; lanjutkan pencatatan bukti sesuai kegiatan yang tersedia.";
export const PROCESS =
  "Tuliskan bukti dan alasan sesuai pertanyaan kegiatan saat ini. Tidak ada koreksi konsep melalui chat pada tahap ini.";
const support = z
  .object({ sourceId: z.uuid(), quote: z.string().min(20).max(900) })
  .strict();
  
export const unitSchema = z
  .object({
    id: z.string().trim().min(1).max(80),
    questionId: z.string().trim().min(1).max(200),
    stage: z.enum(stages),
    text: z.string().trim().min(1).max(1500),
    support: z.array(support).min(1).max(3),
    fallback: z.boolean(),
  })
  .strict();

export const configSchema = z
  .object({
    runId: z.uuid(),
    indexId: z.uuid(),
    version: z.string().trim().min(1).max(80),
    fixture: z.boolean(),
    model: z.string().trim().min(1).max(120),
    digest: z.string().regex(/^[a-f0-9]{64}$/),
    fallbackText: z
      .literal(
        "Sumber belum dapat diproses. Catat bukti yang sudah kamu miliki; jawaban belum dapat dinilai.",
      )
      .optional(),
    rubricVersion: z.string().trim().min(1).max(100),
    reviewedBy: z.string().trim().min(1),
    expertEvidence: z.array(z.string().trim().min(1)).min(1),
    responseLanguage: z.literal("id").optional(),
    sourceAlignmentReviewed: z.literal(true).optional(),
    claimsAndQuestionsApproved: z.literal(true),
    units: z.array(unitSchema).min(1).max(200),
  })
  .strict()
  .superRefine((v, ctx) => {
    if (!v.fixture && (v.responseLanguage !== "id" || !v.sourceAlignmentReviewed))
      ctx.addIssue({code: "custom", path: ["sourceAlignmentReviewed"], message: "Naskah bahasa Indonesia dan review kesesuaian makna dengan sumber wajib dinyatakan."});
    if (new Set(v.units.map(u => u.id)).size !== v.units.length)
      ctx.addIssue({code: "custom", path: ["units"], message: "ID unit harus unik."});
  });
export type DialogueConfig = z.infer<typeof configSchema>;
export const outputSchema = z
  .object({
    unitId: z.string(),
    sourceIds: z.array(z.uuid()).max(3),
    claims: z.array(support).max(3),
  })
  .strict();
export type Source = {
  chunkId: string;
  text: string;
  page: number;
  documentId: string;
  version: number;
  title: string;
};

export const protectedStage = (stage: Stage) =>
  !["ANALYSIS", "CONCLUSION", "REFLECTION", "APPLICATION"].includes(stage);
// Narrow allow-list: model selects reviewed wording; it cannot introduce a new claim/question.
export function validateDialogue(
  raw: unknown,
  units: DialogueConfig["units"],
  sources: Source[],
  stage: Stage,
  questionId: string,
) {
  if (protectedStage(stage))
    throw new Error("No conceptual correction in this stage");
  const output = outputSchema.parse(raw),
    unit = units.find(
      (u) =>
        u.id === output.unitId &&
        u.stage === stage &&
        u.questionId === questionId,
    );
  if (!unit || new Set(output.sourceIds).size !== output.sourceIds.length)
    throw new Error("Unapproved wording");
  const expected = [...new Set(unit.support.map((s) => s.sourceId))].sort();
  if (
    JSON.stringify([...output.sourceIds].sort()) !== JSON.stringify(expected) ||
    JSON.stringify(output.claims) !== JSON.stringify(unit.support)
  )
    throw new Error("Unsupported claims");
  for (const proof of unit.support) {
    const source = sources.find((s) => s.chunkId === proof.sourceId);
    if (!source || !source.text.includes(proof.quote))
      throw new Error("Source support missing");
  }
  return {
    text: unit.text,
    support: unit.support,
    sources: sources
      .filter((s) => expected.includes(s.chunkId))
      .map(({ text, ...s }) => {
        void text;
        return s;
      }),
  };
}

export function eligibleUnits(
  config: DialogueConfig,
  sources: Source[],
  stage: Stage,
  qid: string,
) {
  return config.units.filter((u) => {
    try {
      validateDialogue(
        {
          unitId: u.id,
          sourceIds: [...new Set(u.support.map((s) => s.sourceId))],
          claims: u.support,
        },
        [u],
        sources,
        stage,
        qid,
      );
      return true;
    } catch {
      return false;
    }
  });
}

export function fixedDialogue(
  units: DialogueConfig["units"],
  sources: Source[],
  stage: Stage,
  qid: string,
) {
  const u = units.find((u) => u.fallback);
  return u
    ? validateDialogue(
        {
          unitId: u.id,
          sourceIds: [...new Set(u.support.map((s) => s.sourceId))],
          claims: u.support,
        },
        units,
        sources,
        stage,
        qid,
      )
    : null;
}
