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
  if (!test) return <p>Belum mulai</p>;
  if (test.status === "OPEN")
    return <p>Sedang dikerjakan · hasil belum final</p>;
  return (
    <div>
      <p>{test.status === "TIMED_OUT" ? "Waktu habis" : "Sudah dikumpulkan"}</p>
      {test.results ? (
        <>
          <p>
            <strong>
              {test.results.items.filter((i) => i.category === "SC").length}{" "}
              dari {test.results.items.length} soal: paham konsep
            </strong>
          </p>
          {!compact && (
            <ul>
              {test.results.concepts.map((c) => (
                <li key={c.concept}>
                  {conceptNames[c.concept]}:{" "}
                  {categories[c.category] ?? c.category}
                </li>
              ))}
            </ul>
          )}
        </>
      ) : (
        <p>Hasil belum tersedia</p>
      )}
    </div>
  );
}
