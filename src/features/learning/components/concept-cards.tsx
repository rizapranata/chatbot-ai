import Link from "next/link";
import { LearningScheduleDetails } from "../../scheduling/learning-schedule";
import { conceptNames, type Concept } from "@/features/assessment/contracts";
import type { ConceptOverview } from "../concept-progress";

const topics: Record<Concept, { icon: string; description: string }> = {
  HYDROSTATIC: {
    icon: "≋",
    description: "Menghubungkan kedalaman dengan tekanan zat cair.",
  },
  PASCAL: {
    icon: "⇌",
    description: "Menelusuri penerusan tekanan dalam ruang tertutup.",
  },
  ARCHIMEDES: {
    icon: "◒",
    description: "Memahami gaya apung dan keadaan benda.",
  },
};

export function ConceptCards({ overview }: { overview: ConceptOverview[] }) {
  return (
    <div className="concept-grid">
      {overview.map(({ concept, enrollments }) => (
        <article className="concept-card" key={concept}>
          <span className="topic-icon" aria-hidden="true">
            {topics[concept].icon}
          </span>
          <h3>{conceptNames[concept]}</h3>
          <p>{topics[concept].description}</p>
          {!enrollments.length ? (
            <p>
              Belum ada kelas yang ditetapkan. Hubungi guru atau pengelola untuk
              mengikuti kegiatan.
            </p>
          ) : (
            enrollments.map((entry) => (
              <div className="concept-enrollment" key={entry.enrollmentId}>
                <p>
                  <strong>{entry.classLabel}</strong> · {entry.runCode}
                </p>
                <span className="dash-badge gray">{entry.status}</span>
                {entry.fixture && (
                  <small className="dash-muted"> · Kelas latihan</small>
                )}
                {entry.activity && <p>{entry.activity}</p>}
                {entry.schedule && <LearningScheduleDetails schedule={entry.schedule} />}
                <p className="concept-reason">{entry.reason}</p>
                <Link
                  className="dash-button"
                  href={entry.href}
                  aria-label={`${entry.action} — ${conceptNames[concept]}, ${entry.classLabel}, ${entry.runCode}`}
                >
                  {entry.action}
                </Link>
              </div>
            ))
          )}
        </article>
      ))}
    </div>
  );
}
