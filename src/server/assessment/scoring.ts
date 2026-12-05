import {
  complete,
  concepts,
  conceptNames,
  type TierResponse,
  type PlanEntry,
} from "../../features/assessment/contracts";
import type { Instrument } from "./instrument";
export type Category = "SC" | "MSC" | "LK" | "UNANSWERED";
export type ScoringVersion = "v1" | "v2";

export function classify(
  response: TierResponse | undefined,
  key: { answer: string; reason: string },
  version: ScoringVersion = "v1",
) {
  if (!complete(response))
    return {
      category: (version === "v2" ? "LK" : "UNANSWERED") as Category,
      subtype: null,
    };
  const a = response.answer === key.answer,
    r = response.reason === key.reason;
  if (!response.confident)
    return {
      category: "LK" as Category,
      subtype: a && r ? "LUCKY_GUESS" : null,
    };
  if (a && r) return { category: "SC" as Category, subtype: null };
  return { category: "MSC" as Category, subtype: a ? "FP" : r ? "FN" : "PURE" };
}

export function aggregate(categories: Category[]) {
  if (categories.includes("MSC")) return "MSC" as const;
  if (categories.includes("UNANSWERED") || !categories.length)
    return "INCOMPLETE" as const;
  if (categories.includes("LK")) return "LK" as const;
  return "SC" as const;
}

export function score(
  pack: Instrument,
  responses: Record<string, TierResponse>,
  version: ScoringVersion = "v1",
) {
  const items = pack.items.map((i) => {
    const r = responses[i.id];
    const empty =
      !r || (r.answer === null && r.reason === null && r.confident === null);
    const completeness = empty
      ? "UNANSWERED"
      : complete(r)
        ? "COMPLETE"
        : "INCOMPLETE";
    return {
      id: i.id,
      concept: i.concept,
      ...classify(r, i.key, version),
      ...(version === "v2" ? { completeness } : {}),
    };
  });
  return {
    ...(version === "v2" ? { scoringVersion: version } : {}),
    items,
    concepts: concepts.map((concept) => ({
      concept,
      category: aggregate(
        items.filter((i) => i.concept === concept).map((i) => i.category),
      ),
    })),
  };
}

export type Results = ReturnType<typeof score>;
export function learningPlan(results: Results): PlanEntry[] {
  return results.concepts.map(({ concept, category }) => ({
    concept,
    title: conceptNames[concept],
    available: false,
    activity:
      category === "SC"
        ? "Refleksi dan penerapan"
        : category === "INCOMPLETE"
          ? "Menunggu peninjauan kelengkapan hasil"
          : "Kegiatan inkuiri, refleksi dan penerapan",
  }));
}
