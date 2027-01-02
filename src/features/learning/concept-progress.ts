import { concepts, type Concept } from "../assessment/contracts";
import { stageLabels, type Stage } from "./contracts";

export type ConceptSession = {
  id: string;
  order: Concept[];
  index: number;
  status: string;
  stage: Stage;
};

export function conceptProgress(
  concept: Concept,
  session: ConceptSession | null,
  hasPretest: boolean,
  ready: boolean,
) {
  if (!hasPretest) return "Pretest belum selesai";
  const index = (session?.order ?? [...concepts]).indexOf(concept);
  if (index < 0) return "Tidak ada dalam rencana";
  if (session) {
    if (session.status === "COMPLETED" || index < session.index)
      return "Selesai";
    if (index > session.index) return "Menunggu konsep sebelumnya";
    if (session.status === "BLOCKED") return "Sesi terhenti";
    return `Sedang belajar · ${stageLabels[session.stage] ?? "Tahap belum diketahui"}`;
  }
  if (!ready) return "Belum dapat dimulai";
  return index === 0 ? "Siap dimulai" : "Menunggu konsep sebelumnya";
}

export type ConceptEnrollment = {
  schedule?: import("../scheduling/schedule").LearningSchedule;
  enrollmentId: string;
  classLabel: string;
  runCode: string;
  fixture: boolean;
  status: string;
  activity: string | null;
  reason: string;
  href: string;
  action: string;
};
export type ConceptOverview = {
  concept: Concept;
  enrollments: ConceptEnrollment[];
};
