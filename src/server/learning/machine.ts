import type { InvestigationState } from "../../features/investigation/contracts";
import type { Evidence, Stage } from "../../features/learning/contracts";
import {
  evaluationSchema,
  fields,
  missingEvidence,
  type Evaluation,
} from "./evaluator";
import type { ConceptPlan, LearningPackage } from "./plan";
export type Outcome =
  | "PASSED"
  | "ADVANCED_WITH_SUPPORT"
  | "UNMASTERED"
  | "UNASSESSABLE";
type Budget = {
  clarifications: Record<string, number>;
  hints: number;
  explanationShown: boolean;
  reanswerUsed: boolean;
};

export type LearningState = {
  investigations?: Record<string, InvestigationState>;
  machineVersion: "stage5-v1";
  conceptIndex: number;
  targetIndex: number;
  applicationIndex: number;
  stage: Stage;
  status: "IN_PROGRESS" | "COMPLETED" | "BLOCKED";
  budgets: Record<string, Budget>;
  predictions: Record<string, { evidence: Evidence; at: string }>;
  mastery: Record<
    string,
    "UNKNOWN" | "MASTERED" | "SUPPORTED" | "UNMASTERED" | "UNASSESSABLE"
  >;
  stageEnteredAt: string;
  draft: Evidence;
  feedback: string;
};

export const transitionMatrix: Record<Stage, Stage | null> = {
  ORIENTATION: "PROBLEM",
  PROBLEM: "PREDICTION",
  PREDICTION: "INVESTIGATION",
  INVESTIGATION: "ANALYSIS",
  ANALYSIS: "CONCLUSION",
  CONCLUSION: "REFLECTION",
  REFLECTION: "APPLICATION",
  APPLICATION: null,
};

export function initialState(plan: ConceptPlan[], at: string): LearningState {
  return {
    machineVersion: "stage5-v1",
    conceptIndex: 0,
    targetIndex: 0,
    applicationIndex: 0,
    stage: plan[0].route === "SC" ? "REFLECTION" : "ORIENTATION",
    status: "IN_PROGRESS",
    budgets: {},
    predictions: {},
    mastery: Object.fromEntries(plan.map((p) => [p.concept, "UNKNOWN"])),
    stageEnteredAt: at,
    draft: {},
    feedback:
      "FIXTURE SINTETIS — latihan alur perangkat lunak, bukan pembelajaran penelitian.",
  };
}

export function scopeKey(s: LearningState, plan: ConceptPlan[]) {
  const p = plan[s.conceptIndex];
  const perTarget = [
    "PREDICTION",
    "INVESTIGATION",
    "ANALYSIS",
    "CONCLUSION",
  ].includes(s.stage);
  const target = perTarget
    ? p.targets[s.targetIndex]?.id
    : s.stage === "APPLICATION"
      ? p.targets[s.applicationIndex % Math.max(1, p.targets.length)]?.id
      : undefined;
  return `${p.concept}:${target ?? "shared"}:${s.stage}`;
}

export function questionId(s: LearningState, plan: ConceptPlan[]) {
  return `${scopeKey(s, plan)}:${s.stage === "APPLICATION" ? s.applicationIndex : 0}`;
}

export function budgetFor(s: LearningState, plan: ConceptPlan[]) {
  return (
    s.budgets[scopeKey(s, plan)] ?? {
      clarifications: {},
      hints: 0,
      explanationShown: false,
      reanswerUsed: false,
    }
  );
}

function advance(
  s: LearningState,
  plan: ConceptPlan[],
  pack: LearningPackage,
  at: string,
  outcome: Outcome,
) {
  const p = plan[s.conceptIndex];
  if (outcome !== "PASSED") {
    const rank = {
      UNKNOWN: 0,
      MASTERED: 1,
      SUPPORTED: 2,
      UNMASTERED: 3,
      UNASSESSABLE: 4,
    };
    const status = outcome === "ADVANCED_WITH_SUPPORT" ? "SUPPORTED" : outcome;
    if (rank[status] > rank[s.mastery[p.concept]])
      s.mastery[p.concept] = status;
  }
  if (s.stage === "CONCLUSION" && s.targetIndex + 1 < p.targets.length) {
    s.targetIndex++;
    s.stage = "PREDICTION";
  } else if (s.stage === "APPLICATION") {
    if (s.applicationIndex + 1 < pack.applicationCount) s.applicationIndex++;
    else {
      if (s.mastery[p.concept] === "UNKNOWN") s.mastery[p.concept] = "MASTERED";
      if (s.conceptIndex === plan.length - 1) s.status = "COMPLETED";
      else {
        s.conceptIndex++;
        s.targetIndex = 0;
        s.applicationIndex = 0;
        s.stage =
          plan[s.conceptIndex].route === "SC" ? "REFLECTION" : "ORIENTATION";
      }
    }
  } else s.stage = transitionMatrix[s.stage]!;
  s.stageEnteredAt = at;
  s.draft = {};
}

export function transition(
  state: LearningState,
  plan: ConceptPlan[],
  pack: LearningPackage,
  evidence: Evidence,
  rawEvaluation: unknown,
  at: string,
  observationsReady = false,
) {
  if (!pack.fixture)
    throw new Error("Synthetic transitions require a fixture package");
  if (state.status !== "IN_PROGRESS") throw new Error("Activity not open");
  const s = structuredClone(state),
    evaluation: Evaluation = evaluationSchema.parse(rawEvaluation),
    key = scopeKey(s, plan),
    qid = questionId(s, plan);
  if (
    evaluation.needsReview ||
    evaluation.sourceIds.length !== 1 ||
    evaluation.sourceIds[0] !== pack.version
  )
    throw new Error("Evaluator evidence requires review");
  const b = (s.budgets[key] ??= {
    clarifications: {},
    hints: 0,
    explanationShown: false,
    reanswerUsed: false,
  });
  s.draft = evidence;
  if (
    s.stage === "PREDICTION" &&
    !s.predictions[key] &&
    evidence.prediction?.trim() &&
    evidence.reason?.trim()
  )
    s.predictions[key] = { evidence: structuredClone(evidence), at };
  let outcome: Outcome | null = null;
  if (b.explanationShown) b.reanswerUsed = true;
  // Structural/media gates cannot be bypassed by exhausting help.
  const missing = missingEvidence(s.stage, evidence, pack);
  if (s.stage === "INVESTIGATION" && !missing.length) {
    s.feedback =
      evaluation.assessment !== "CORRECT"
        ? "Lengkapi tiga pengamatan berbeda, satuan, kontrol dan rentang fixture."
        : !observationsReady
          ? "Pengamatan tersimpan. Selesaikan pengamatan sebelum melanjutkan ke analisis."
          : "Bukti pengamatan diterima.";
    if (evaluation.assessment === "CORRECT" && observationsReady) {
      outcome = "PASSED";
      advance(s, plan, pack, at, outcome);
    }
    return { state: s, outcome, evaluation };
  }
  const structuralMissing = missing.length > 0;
  if (
    (evaluation.assessment === "CORRECT" && !structuralMissing) ||
    ((s.stage === "ORIENTATION" || s.stage === "PREDICTION") &&
      !structuralMissing &&
      ["WRONG", "WEAK"].includes(evaluation.assessment))
  ) {
    outcome = "PASSED";
    s.feedback =
      s.stage === "ORIENTATION" || s.stage === "PREDICTION"
        ? "Pendapat/prediksi dan alasan tercatat. Lanjutkan tanpa koreksi konsep."
        : "Bukti fixture lengkap. Lanjutkan kegiatan.";
    advance(s, plan, pack, at, outcome);
  } else if (
    !b.explanationShown &&
    ["AMBIGUOUS", "IRRELEVANT"].includes(evaluation.assessment) &&
    (b.clarifications[qid] ?? 0) < 2
  ) {
    b.clarifications[qid] = (b.clarifications[qid] ?? 0) + 1;
    s.feedback = `Klarifikasi ${b.clarifications[qid]}/2: jelaskan maksud jawaban untuk pertanyaan ini.`;
  } else if (b.hints < 3) {
    b.hints++;
    s.feedback = `Petunjuk fixture ${b.hints}/3: lengkapi bukti ${fields[s.stage].join(", ")}. Bukan bantuan konsep penelitian.`;
  } else if (!b.explanationShown) {
    b.explanationShown = true;
    s.feedback =
      "Penjelasan fixture: gunakan bukti lengkap untuk pengujian alur. Anda memiliki satu kesempatan menjelaskan ulang. Bukan materi fisika.";
  } else {
    b.reanswerUsed = true;
    outcome =
      evaluation.assessment === "IRRELEVANT"
        ? "UNASSESSABLE"
        : s.stage === "APPLICATION"
          ? "UNMASTERED"
          : "ADVANCED_WITH_SUPPORT";
    s.feedback =
      outcome === "UNASSESSABLE"
        ? "Jawaban belum dapat dinilai; ditandai untuk peninjauan guru."
        : "Kegiatan dicatat dengan bantuan/perlu tindak lanjut, bukan bukti penguasaan.";
    // Route changes/restarts for a failed strengthening route are unresolved K01/K02.
    if (plan[s.conceptIndex].route === "SC") {
      s.mastery[plan[s.conceptIndex].concept] =
        outcome === "UNASSESSABLE" ? "UNASSESSABLE" : "UNMASTERED";
      s.status = "BLOCKED";
      s.feedback +=
        " Perubahan jalur menunggu keputusan K01/K02; posttest terjadwal tetap dapat diikuti.";
    } else if (structuralMissing) {
      s.status = "BLOCKED";
      s.mastery[plan[s.conceptIndex].concept] = "UNASSESSABLE";
      outcome = "UNASSESSABLE";
      s.feedback =
        "Bukti wajib masih kosong setelah bantuan. Perlu peninjauan; tidak diloloskan otomatis.";
    } else advance(s, plan, pack, at, outcome);
  }
  return { state: s, outcome, evaluation };
}
