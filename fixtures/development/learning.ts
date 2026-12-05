import { concepts } from "../../src/features/assessment/contracts";
import type { LearningPackage } from "../../src/server/learning/plan";
// Deliberately synthetic mappings/ranges, NOT thesis target priorities or physics material.
export function learningFixture(): LearningPackage {
  return {
    version: "stage5-synthetic-v1",
    fixture: true,
    applicationCount: 2,
    range: { min: 0, max: 10, unitX: "u", unitY: "v" },
    targets: concepts.flatMap((concept, c) => [
      {
        id: `${concept}-a`,
        concept,
        itemIds: [1, 2].map((n) => `slot-${c * 5 + n}`),
        prerequisite: 0,
        cognitive: 4,
        sourceNumber: c * 5 + 1,
      },
      {
        id: `${concept}-b`,
        concept,
        itemIds: [3, 4, 5].map((n) => `slot-${c * 5 + n}`),
        prerequisite: 1,
        cognitive: 2,
        sourceNumber: c * 5 + 3,
      },
    ]),
  };
}
