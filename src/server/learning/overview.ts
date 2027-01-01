import { concepts } from "../../features/assessment/contracts";
import type { LearningConceptSummary } from "../../features/learning/contracts";
import type { LearningState } from "./machine";
import type { ConceptPlan } from "./plan";

export function learningOverview(plan: ConceptPlan[] | null, state: LearningState | null, restricted: boolean): LearningConceptSummary[] {
  return (plan ?? concepts.map(concept => ({ concept, route: null }))).map((item, index) => ({
    concept: item.concept,
    status: !state ? "NOT_STARTED"
      : state.status === "COMPLETED" || index < state.conceptIndex ? "COMPLETED"
        : index === state.conceptIndex ? state.status : "NOT_STARTED",
    description: restricted || !item.route ? "Amati, uji pemahaman, dan refleksikan konsep melalui kegiatan belajar."
      : item.route === "SC" ? "Perkuat konsep lewat refleksi dan situasi baru."
        : item.route === "LK" ? "Bangun konsep melalui pengamatan terarah."
          : "Uji prediksi dan bandingkan dengan bukti.",
  }));
}
