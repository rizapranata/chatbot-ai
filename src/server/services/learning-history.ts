import type { Database } from "../db/connection";
import { requireIdentity, type Identity } from "../auth/identity";
import { AppError } from "../http/errors";
import type { Stage } from "@/features/learning/contracts";

export type LearningHistoryEntry = {
  id: string;
  kind: "PRE" | "POST" | "LEARNING";
  class_label: string;
  run_code: string;
  fixture: boolean;
  status: string;
  stage: Stage | null;
  started_at: Date;
  updated_at: Date;
};

export async function readLearningHistory(database: Database, identity: Identity | null) {
  const actor = requireIdentity(identity);
  if (actor.role !== "STUDENT") throw new AppError("FORBIDDEN", 403);
  // Project only activity metadata; answers, diagnosis and dialogue stay private.
  // Scope both branches to the authenticated account, across all its enrollments.
  const result = await database.pool.query<LearningHistoryEntry>(`
    SELECT a.id, a.phase AS kind, coalesce(c.name, c.code) AS class_label,
      r.code AS run_code, e.is_fixture AS fixture,
      CASE WHEN a.status = 'OPEN' AND a.deadline <= CURRENT_TIMESTAMP
        THEN 'TIMED_OUT' ELSE a.status END AS status,
      NULL::text AS stage, a.started_at,
      coalesce(a.finalized_at, CASE WHEN a.deadline <= CURRENT_TIMESTAMP
        THEN a.deadline ELSE a.started_at END) AS updated_at
    FROM assessment_attempts a
    JOIN enrollments e ON e.id = a.enrollment_id
    JOIN classes c ON c.id = e.class_id
    JOIN research_runs r ON r.id = e.research_run_id
    WHERE e.account_id = $1
    UNION ALL
    SELECT s.id, 'LEARNING' AS kind, coalesce(c.name, c.code) AS class_label,
      r.code AS run_code, e.is_fixture AS fixture,
      s.state->>'status' AS status, s.state->>'stage' AS stage,
      s.created_at AS started_at, s.updated_at
    FROM learning_sessions s
    JOIN enrollments e ON e.id = s.enrollment_id
    JOIN classes c ON c.id = e.class_id
    JOIN research_runs r ON r.id = e.research_run_id
    WHERE e.account_id = $1
    ORDER BY updated_at DESC, id DESC
  `, [actor.id]);
  return result.rows;
}
