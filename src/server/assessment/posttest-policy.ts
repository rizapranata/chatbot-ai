import type { ConceptPlan } from "../learning/plan";
import type { LearningState } from "../learning/machine";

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
  const missingVideo = required.filter((key) => {
    const batch = state?.investigations?.[key]?.active;
    return (
      !batch?.sealedAt ||
      batch.video.status !== "COMPLETED" ||
      !batch.video.completedAt
    );
  });
  return {
    version: "stage9-v1",
    at,
    treatment_complete:
      !!plan &&
      plan.length === 3 &&
      state?.status === "COMPLETED" &&
      missingVideo.length === 0,
    activity_complete: state?.status === "COMPLETED",
    required_videos: required.length,
    incomplete_videos: missingVideo.length,
    learning_state_available: !!state,
  };
}
export type TreatmentSnapshot = ReturnType<typeof treatmentSnapshot>;
