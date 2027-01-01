import type { Database } from "../db/connection";
import { requireIdentity, type Identity } from "../auth/identity";
import { AppError } from "../http/errors";
import { conceptNames, type Concept } from "@/features/assessment/contracts";
import { stageLabels, type Stage } from "@/features/learning/contracts";

export type LearningHistoryEntry = {
  id: string;
  kind: "PRE" | "POST" | "LEARNING" | "FOLLOWUP";
  class_label: string;
  run_code: string;
  fixture: boolean;
  status: string;
  title: string;
  note: string;
  href: string | null;
  action: string | null;
  started_at: Date | null;
  updated_at: Date | null;
};

type HistoryRow = Omit<LearningHistoryEntry, "title" | "note" | "href" | "action"> & {
  activity_id: string | null;
  concept: Concept | null;
  stage: Stage | null;
  item_count: number | null;
  reflection: boolean;
  support: boolean;
};

export function historyEntry(row: HistoryRow): LearningHistoryEntry {
  const { activity_id: activity, concept, stage, item_count: count, reflection, support, ...entry } = row;
  const finished = row.status === "SUBMITTED" || row.status === "TIMED_OUT";
  if (row.kind === "LEARNING") {
    const note = row.status === "NOT_APPLICABLE"
      ? "Kegiatan FluBot tidak tersedia untuk kelompok kontrol"
      : row.status === "NOT_STARTED"
        ? "Menunggu kegiatan"
        : row.status === "COMPLETED"
          ? reflection ? "Kegiatan dan refleksi tercatat" : "Kegiatan tercatat"
          : `Tahap terakhir: ${stage ? stageLabels[stage] : "Belum tersedia"}`;
    return { ...entry, title: conceptNames[concept!],
      note: `${note}${support ? " · Bantuan belajar tercatat" : ""}`,
      href: activity && row.status !== "NOT_STARTED" ? `/siswa/belajar?session=${encodeURIComponent(activity)}` : null,
      action: "Buka sesi" };
  }
  if (row.kind === "FOLLOWUP") return {
    ...entry, title: concept ? `Remediasi ulang · ${conceptNames[concept]}` : "Remediasi ulang",
    note: "Maksimal satu kali per konsep per posttest · Evaluasi tindak lanjut terpisah dari hasil utama",
    href: activity ? `/siswa/tindak-lanjut?attempt=${encodeURIComponent(activity)}` : null,
    action: finished ? "Lihat hasil" : "Lanjutkan",
  };
  return { ...entry, title: row.kind === "PRE" ? "Diagnosis awal" : "Posttest utama",
    note: row.kind === "POST" ? "Terpisah dari tindak lanjut" : `${count ? `${count} butir · ` : ""}tiga tingkat`,
    href: activity ? `/siswa/tes?attempt=${encodeURIComponent(activity)}` : null,
    action: finished ? "Lihat hasil" : "Lanjutkan tes" };
}

export async function readLearningHistory(database: Database, identity: Identity | null) {
  const actor = requireIdentity(identity);
  if (actor.role !== "STUDENT") throw new AppError("FORBIDDEN", 403);
  // Start with owned enrollments so activities not yet started remain visible.
  // Only project metadata; never return answers, dialogue or assessment results.
  const result = await database.pool.query<HistoryRow>(`
    WITH owned AS (
      SELECT e.id, e.study_group, coalesce(c.name, c.code) AS class_label,
        r.code AS run_code, e.is_fixture AS fixture
      FROM enrollments e JOIN classes c ON c.id=e.class_id
      JOIN research_runs r ON r.id=e.research_run_id
      WHERE e.account_id=$1
    ), activities AS (
      SELECT e.id::text || ':' || phase.kind AS id, e.id AS enrollment_id,
        phase.kind, e.class_label, e.run_code, e.fixture, a.id AS activity_id,
        CASE WHEN a.id IS NULL THEN 'NOT_STARTED'
          WHEN a.status='OPEN' AND a.deadline<=CURRENT_TIMESTAMP THEN 'TIMED_OUT'
          ELSE a.status END AS status,
        NULL::text AS concept, NULL::text AS stage,
        jsonb_array_length(a.item_order) AS item_count,
        false AS reflection, false AS support, a.started_at,
        coalesce(a.finalized_at, CASE WHEN a.deadline<=CURRENT_TIMESTAMP THEN a.deadline ELSE a.started_at END) AS updated_at,
        phase.position AS position
      FROM owned e CROSS JOIN (VALUES ('PRE',0),('POST',4)) phase(kind,position)
      LEFT JOIN assessment_attempts a ON a.enrollment_id=e.id AND a.phase=phase.kind
      UNION ALL
      SELECT e.id::text || ':' || topic.concept, e.id, 'LEARNING',
        e.class_label,e.run_code,e.fixture,s.id,
        CASE WHEN s.id IS NULL THEN CASE WHEN e.study_group='CONTROL' THEN 'NOT_APPLICABLE' ELSE 'NOT_STARTED' END
          WHEN s.state->>'status'='COMPLETED' OR topic.position<(s.state->>'conceptIndex')::int THEN 'COMPLETED'
          WHEN topic.position=(s.state->>'conceptIndex')::int THEN s.state->>'status'
          ELSE 'NOT_STARTED' END,
        topic.concept,
        CASE WHEN topic.position=(s.state->>'conceptIndex')::int THEN s.state->>'stage' END,
        NULL::int,
        EXISTS (SELECT 1 FROM learning_events v WHERE v.session_id=s.id
          AND v.payload->>'action'='submit' AND v.payload->>'stage'='REFLECTION'
          AND split_part(v.payload->>'scope',':',1)=topic.concept),
        EXISTS (SELECT 1 FROM jsonb_each(coalesce(s.state->'budgets','{}'::jsonb)) b
          WHERE split_part(b.key,':',1)=topic.concept
          AND (coalesce((b.value->>'hints')::int,0)>0 OR b.value->>'explanationShown'='true'
            OR EXISTS (SELECT 1 FROM jsonb_each_text(coalesce(b.value->'clarifications','{}'::jsonb)) x WHERE x.value::int>0))),
        ev.started_at,ev.updated_at,topic.position+1
      FROM owned e LEFT JOIN learning_sessions s ON s.enrollment_id=e.id
      CROSS JOIN LATERAL (
        SELECT p.value->>'concept' AS concept,p.ordinality::int-1 AS position
        FROM jsonb_array_elements(coalesce(s.plan,'[{"concept":"HYDROSTATIC"},{"concept":"PASCAL"},{"concept":"ARCHIMEDES"}]'::jsonb)) WITH ORDINALITY p(value,ordinality)
      ) topic
      LEFT JOIN LATERAL (
        SELECT min(v.created_at) AS started_at,max(v.created_at) AS updated_at
        FROM learning_events v WHERE v.session_id=s.id AND split_part(v.payload->>'scope',':',1)=topic.concept
      ) ev ON true
      UNION ALL
      SELECT e.id::text || ':FOLLOWUP:' || coalesce(f.concept,'pending'),e.id,'FOLLOWUP',
        e.class_label,e.run_code,e.fixture,f.id,
        CASE WHEN f.id IS NULL THEN 'NOT_DONE'
          WHEN f.status='OPEN' AND f.deadline<=CURRENT_TIMESTAMP THEN 'TIMED_OUT' ELSE f.status END,
        f.concept,NULL::text,NULL::int,false,false,f.started_at,
        coalesce(f.finalized_at,CASE WHEN f.deadline<=CURRENT_TIMESTAMP THEN f.deadline ELSE f.started_at END),5
      FROM owned e LEFT JOIN assessment_attempts a ON a.enrollment_id=e.id AND a.phase='POST'
      LEFT JOIN followup_attempts f ON f.posttest_id=a.id
    ) SELECT * FROM activities ORDER BY run_code,class_label,enrollment_id,position,concept
  `, [actor.id]);
  return result.rows.map(historyEntry);
}
