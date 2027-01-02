import type { Concept } from "../assessment/contracts";
import {
  mediaActionSchema,
  type InvestigationView,
} from "../investigation/contracts";
import { z } from "zod";

export const stages = [
  "ORIENTATION",
  "PROBLEM",
  "PREDICTION",
  "INVESTIGATION",
  "ANALYSIS",
  "CONCLUSION",
  "REFLECTION",
  "APPLICATION",
] as const;

export type Stage = (typeof stages)[number];
export const stageLabels: Record<Stage, string> = {
  ORIENTATION: "Orientasi",
  PROBLEM: "Perumusan masalah",
  PREDICTION: "Prediksi",
  INVESTIGATION: "Penyelidikan",
  ANALYSIS: "Analisis",
  CONCLUSION: "Kesimpulan",
  REFLECTION: "Refleksi",
  APPLICATION: "Penerapan",
};

// Allows existing multi-field drafts to be combined without truncation.
export const responseMaxLength = 16000;
const text = z.string().max(4000);
export const evidenceSchema = z
  .object({
    response: z.string().max(responseMaxLength).optional(),
    opinion: text.optional(),
    reason: text.optional(),
    independent: text.optional(),
    observed: text.optional(),
    question: text.optional(),
    prediction: text.optional(),
    pattern: text.optional(),
    comparison: text.optional(),
    concept: text.optional(),
    reflection: text.optional(),
    answer: text.optional(),
    control: text.optional(),
    observations: z
      .array(
        z
          .object({
            x: z.number().finite(),
            y: z.number().finite(),
            unitX: z.string().max(30),
            unitY: z.string().max(30),
          })
          .strict(),
      )
      .max(30)
      .optional(),
  })
  .strict();

export type Evidence = z.infer<typeof evidenceSchema>;
const evidenceCommand = z
  .object({
    action: z.enum(["save", "submit"]),
    revision: z.number().int().nonnegative(),
    commandId: z.uuid(),
    questionId: z.string().min(1).max(200),
    evidence: evidenceSchema,
  })
  .strict();

export const commandSchema = z.union([
  evidenceCommand,
  z
    .object({
      action: z.literal("media"),
      revision: z.number().int().nonnegative(),
      commandId: z.uuid(),
      questionId: z.string().min(1).max(200),
      media: mediaActionSchema,
    })
    .strict(),
]);

export type LearningCommand = z.infer<typeof commandSchema>;
export type LearningView = {
  investigation: InvestigationView | null;
  id: string;
  revision: number;
  fixture: boolean;
  dialogueReady?: boolean;
  dialogueReason?: string;
  evaluatorAvailable?: boolean;
  evaluationReason?: string;
  writable: boolean;
  status: "IN_PROGRESS" | "COMPLETED" | "BLOCKED";
  concept: string;
  stage: Stage;
  targetNumber: number;
  questionId: string;
  prompt: string;
  fields: string[];
  draft: Evidence;
  feedback: string;
  clarifications: number;
  hints: number;
  explanationShown: boolean;
  history: { concept?: Concept; at: string; stage: Stage; feedback: string; evidence: Evidence }[];
};

export type LearningConceptSummary = {
  concept: Concept;
  status: "NOT_STARTED" | "IN_PROGRESS" | "COMPLETED" | "BLOCKED";
  description: string;
};

export type LearningEntry = import("../scheduling/schedule").LearningSchedule & {
  runCode?: string;
  sessionId?: string | null;
  canContinue?: boolean;
  concepts?: LearningConceptSummary[];
  enrollmentId: string;
  classCode: string;
  className?: string;
  fixture: boolean;
  ready: boolean;
  reason: string;
};
