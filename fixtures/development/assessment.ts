import { concepts } from "../../src/features/assessment/contracts";
import type { Instrument } from "../../src/server/assessment/instrument";
// Synthetic plumbing checks only. Not physics questions, never a thesis instrument.
export function assessmentFixture(): Instrument {
  return {
    code: "SYNTHETIC-PLUMBING",
    version: 1,
    status: "DRAFT",
    fixture: true,
    title: "FIXTURE SINTETIS — bukan instrumen penelitian",
    items: concepts.flatMap((concept, c) =>
      Array.from({ length: 5 }, (_, n) => ({
        id: `slot-${c * 5 + n + 1}`,
        concept,
        prompt: `FIXTURE SINTETIS ${c * 5 + n + 1}. Untuk menguji alur perangkat lunak, pilih pilihan pertama. Ini bukan soal fisika.`,
        answers: [
          { id: "a", text: "Pilihan pertama (fixture)" },
          { id: "b", text: "Pilihan kedua (fixture)" },
        ],
        reasons: [
          { id: "r", text: "Mengikuti petunjuk fixture" },
          { id: "s", text: "Pilihan alternatif fixture" },
        ],
        key: { answer: "a", reason: "r" },
      })),
    ),
  };
}
