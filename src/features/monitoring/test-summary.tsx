import { conceptNames } from "@/features/assessment/contracts";
import type { TestRecord } from "@/server/monitoring/service";

const categories: Record<string, string> = {
  SC: "Paham konsep",
  MSC: "Ada miskonsepsi",
  LK: "Pemahaman belum kuat",
  INCOMPLETE: "Jawaban belum lengkap",
  UNANSWERED: "Belum dijawab",
};
export function posttestPrerequisite(tests: TestRecord[]) {
  const post = tests.find((t) => t.phase === "POST");
  if (post)
    return post.status === "OPEN"
      ? "Sedang mengerjakan posttest"
      : "Posttest sudah selesai";
  const pre = tests.find((t) => t.phase === "PRE");
  if (!pre) return "Belum mengikuti pretest";
  if (pre.status === "OPEN") return "Pretest belum selesai";
  return "Prasyarat pretest terpenuhi; mengikuti jadwal akses kelas";
}
export function TestSummary({
  test,
  compact = false,
}: {
  test?: TestRecord;
  compact?: boolean;
}) {
  if (!test) return <p className={compact ? undefined : "monitoring-empty"}>Belum mulai</p>;
  if (test.status === "OPEN")
    return <p className={compact ? undefined : "monitoring-empty"}>Sedang dikerjakan · hasil belum final</p>;
  const understood = test.results?.items.filter((i) => i.category === "SC").length ?? 0;
  const total = test.results?.items.length ?? 0;
  return (
    <div className={compact ? undefined : "monitoring-test-summary"}>
      <p className={compact ? undefined : `monitoring-test-status ${test.status === "TIMED_OUT" ? "is-timeout" : "is-submitted"}`}>
        {test.status === "TIMED_OUT" ? "Waktu habis" : "Sudah dikumpulkan"}
      </p>
      {test.results ? (
        <>
          {compact ? (
            <p><strong>{understood} dari {total} soal: paham konsep</strong></p>
          ) : (
            <div className="monitoring-score">
              <p className="monitoring-score-label">Soal dengan pemahaman konsep</p>
              <p className="monitoring-score-value"><strong>{understood}</strong><span>dari {total} soal</span></p>
              {total > 0 && <meter min={0} max={total} value={understood} aria-label={`${understood} dari ${total} soal: paham konsep`} />}
            </div>
          )}
          {!compact && (
            <ul className="monitoring-concept-results">
              {test.results.concepts.map((c) => (
                <li key={c.concept}>
                  <span>{conceptNames[c.concept]}</span>
                  <span className={`monitoring-concept-badge category-${c.category.toLowerCase()}`}>
                    {categories[c.category] ?? c.category}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </>
      ) : (
        <p className={compact ? undefined : "monitoring-empty"}>Hasil belum tersedia</p>
      )}
    </div>
  );
}
