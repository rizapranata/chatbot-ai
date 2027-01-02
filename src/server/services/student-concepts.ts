import { concepts, conceptNames } from "@/features/assessment/contracts";
import { conceptProgress, type ConceptOverview, type ConceptSession } from "@/features/learning/concept-progress";
import type { Environment } from "@/config/env";
import { learningPlan, type Results } from "../assessment/scoring";
import { requireIdentity, type Identity } from "../auth/identity";
import type { Database } from "../db/connection";
import { AppError } from "../http/errors";
import { listLearning } from "../learning/service";

type Row = {
  enrollment_id: string; class_label: string; run_code: string; fixture: boolean;
  results: Results | null; session: ConceptSession | null;
};

export async function readStudentConcepts(db: Database, env: Environment, identity: Identity | null): Promise<ConceptOverview[]> {
  const actor = requireIdentity(identity);
  if (actor.role !== "STUDENT") throw new AppError("FORBIDDEN", 403);
  const rows = await db.pool.query<Row>(`
    SELECT e.id AS enrollment_id, coalesce(c.name, c.code) AS class_label,
      r.code AS run_code, e.is_fixture AS fixture, a.results,
      CASE WHEN s.id IS NOT NULL THEN jsonb_build_object(
        'id', s.id, 'order', jsonb_path_query_array(s.plan, '$[*].concept'),
        'index', s.state->'conceptIndex', 'status', s.state->>'status',
        'stage', s.state->>'stage') END AS session
    FROM enrollments e
    JOIN classes c ON c.id = e.class_id
    JOIN research_runs r ON r.id = e.research_run_id
    LEFT JOIN assessment_attempts a ON a.enrollment_id = e.id AND a.phase = 'PRE' AND a.status <> 'OPEN'
    LEFT JOIN learning_sessions s ON s.enrollment_id = e.id
    WHERE e.account_id = $1 ORDER BY r.code, c.code
  `, [actor.id]);
  const readiness = env.APP_MODE === "DEVELOPMENT" ? await listLearning(db, env, actor) : [];
  return concepts.map(concept => ({
    concept,
    enrollments: rows.rows.map(row => {
      const available = readiness.find(entry => entry.enrollmentId === row.enrollment_id);
      const session = row.session;
      const active = session?.order[session.index] ?? concepts[0];
      const hasPretest = Boolean(row.results);
      const canOpen = available?.ready === true;
      return {
        schedule: available ? { opensAt: available.opensAt, closesAt: available.closesAt, meetingWindows: available.meetingWindows, serverNow: available.serverNow } : undefined,
        enrollmentId: row.enrollment_id, classLabel: row.class_label, runCode: row.run_code,
        fixture: row.fixture,
        status: conceptProgress(concept, session, hasPretest, canOpen),
        activity: row.results ? learningPlan(row.results).find(entry => entry.concept === concept)?.activity ?? null : null,
        reason: !hasPretest ? "Selesaikan diagnosis awal untuk mendapatkan rencana kegiatan konsep ini."
          : !canOpen ? available?.reason ?? "Pembelajaran belum diaktifkan untuk mode penelitian. Hubungi pengelola."
          : session?.status === "COMPLETED" ? "Seluruh kegiatan dalam sesi ini telah selesai."
          : concept !== active ? `Pembelajaran mengikuti urutan konsep. Konsep saat ini: ${conceptNames[active]}.`
          : available.reason,
        href: !hasPretest ? "/siswa/tes"
          : canOpen ? session ? `/siswa/belajar?session=${encodeURIComponent(session.id)}` : `/siswa/belajar?enrollment=${encodeURIComponent(row.enrollment_id)}`
          : `/siswa/belajar?enrollment=${encodeURIComponent(row.enrollment_id)}`,
        action: !hasPretest ? "Buka diagnosis awal"
          : !canOpen ? "Periksa ketersediaan"
          : session?.status === "COMPLETED" ? "Lihat sesi belajar"
          : session?.status === "BLOCKED" ? "Lihat status sesi"
          : concept !== active ? `Lanjutkan ${conceptNames[active]}`
          : session ? "Lanjutkan belajar" : "Mulai belajar",
      };
    }),
  }));
}
