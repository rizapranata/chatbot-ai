import { z } from "zod";
export const concepts = ["HYDROSTATIC", "PASCAL", "ARCHIMEDES"] as const;
export type Concept = (typeof concepts)[number];
export const conceptNames: Record<Concept, string> = {
  HYDROSTATIC: "Tekanan hidrostatis",
  PASCAL: "Hukum Pascal",
  ARCHIMEDES: "Hukum Archimedes",
};
export const phaseSchema = z.enum(["PRE", "POST"]);
export type Phase = z.infer<typeof phaseSchema>;
const choice = z.string().min(1).max(64);
export const responseSchema = z
  .object({
    answer: choice.nullable(),
    reason: choice.nullable(),
    confident: z.boolean().nullable(),
  })
  .strict();
export type TierResponse = z.infer<typeof responseSchema>;
export const commandSchema = z.discriminatedUnion("action", [
  z
    .object({
      action: z.literal("save"),
      revision: z.number().int().nonnegative(),
      itemId: choice,
      response: responseSchema,
    })
    .strict(),
  z
    .object({
      action: z.literal("navigate"),
      revision: z.number().int().nonnegative(),
      index: z.number().int().min(0).max(14),
    })
    .strict(),
  z
    .object({
      action: z.literal("submit"),
      revision: z.number().int().nonnegative(),
    })
    .strict(),
]);
export type Command = z.infer<typeof commandSchema>;
export function complete(r: TierResponse | undefined): r is TierResponse {
  return (
    !!r &&
    typeof r.answer === "string" &&
    typeof r.reason === "string" &&
    typeof r.confident === "boolean"
  );
}
export type PlanEntry = {
  concept: Concept;
  title: string;
  activity: string;
  available: false;
};
export type AttemptView = {
  resultsRestricted?: boolean;
  validationBasis?: "UNRECORDED" | "ORAL_SUPERVISOR" | "DOCUMENTED_EMPIRICAL";
  treatmentComplete?: boolean;
  id: string;
  phase: Phase;
  status: "OPEN" | "SUBMITTED" | "TIMED_OUT";
  revision: number;
  deadline: string;
  serverNow: string;
  currentIndex: number;
  fixture: boolean;
  instrumentStatus: "DRAFT" | "VALIDATED";
  items: {
    id: string;
    sourceNumber?: number;
    reference?: { sourceNumber: number; prompt: string };
    prompt: string;
    answers: { id: string; text: string }[];
    reasons: { id: string; text: string }[];
  }[];
  responses: Record<string, TierResponse>;
  plan: PlanEntry[];
};
export type AssessmentEntry = {
  opensAt?: string | null;
  released?: boolean;
  itemCount?: number | null;
  fixture?: boolean;
  instrumentStatus?: string | null;
  closesAt?: string | null;
  serverNow?: string;
  resultsRestricted?: boolean;
  enrollmentId: string;
  classCode: string;
  runCode: string;
  phase: Phase;
  attemptId: string | null;
  status: string | null;
  ready: boolean;
  reason: string;
};
