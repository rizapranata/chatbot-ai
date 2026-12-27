import type { ConceptPlan } from "../learning/plan";
import type { LearningState } from "../learning/machine";
import { investigationComplete } from "../investigation/machine";

// Snapshot at the start of posttest; activity completion is independent of mastery.
export function treatmentSnapshot(
  plan: ConceptPlan[] | null,
  state: LearningState | null,
  at: string,
) {
  const required = (plan ?? []).flatMap((p) =>
    p.route === "SC"
      ? []
      : p.targets.map((t) => `${p.concept}:${t.id}:INVESTIGATION`),
  );
  const missingObservations = required.filter((key) =>
    !investigationComplete(state?.investigations?.[key]?.active),
  );
  return {
    version: "observations-only-v2",
    at,
    treatment_complete:
      !!plan &&
      plan.length === 3 &&
      state?.status === "COMPLETED" &&
      missingObservations.length === 0,
    activity_complete: state?.status === "COMPLETED",
    required_investigations: required.length,
    incomplete_investigations: missingObservations.length,
    learning_state_available: !!state,
  };
}
export type TreatmentSnapshot = ReturnType<typeof treatmentSnapshot>;
