import type { LearningView } from "./contracts";

export const evidenceLabels: Record<string, string> = {
  response: "Jawaban",
  opinion: "Pendapat",
  reason: "Alasan",
  independent: "Variabel bebas",
  observed: "Variabel diamati",
  question: "Pertanyaan penyelidikan",
  prediction: "Prediksi",
  pattern: "Pola data",
  comparison: "Perbandingan dengan prediksi",
  concept: "Kesimpulan konsep",
  reflection: "Refleksi",
  answer: "Jawaban penerapan",
  control: "Variabel kontrol",
  observations: "Pengamatan fixture (JSON)",
};

export function draftInputs(view: Pick<LearningView, "draft" | "fixture" | "investigation">): Record<string, string> {
  const values = Object.fromEntries(Object.entries(view.draft).map(([field, value]) => [
    field, typeof value === "string" ? value : JSON.stringify(value, null, 2),
  ]));
  if (view.fixture || view.investigation) return values;
  // Preserve drafts saved by the earlier multi-field form, including their labels.
  return { response: values.response ?? Object.entries(values)
    .map(([field, value]) => `${evidenceLabels[field] ?? field}: ${value}`)
    .join("\n\n") };
}
