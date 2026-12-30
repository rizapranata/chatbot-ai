import { canManageResearch } from "../../features/auth/capabilities";
import { z } from "zod";
import type { PoolClient } from "pg";
import type { Database } from "../db/connection";
import { requireIdentity, type Identity } from "../auth/identity";
import { AppError } from "../http/errors";
import type { LearningState } from "../learning/machine";
import type { ConceptPlan, LearningPackage } from "../learning/plan";
import type { Results } from "../assessment/scoring";
import type { TierResponse } from "../../features/assessment/contracts";
import type { TreatmentSnapshot } from "../assessment/posttest-policy";

export const exportVersion = "monitoring-v1";
export const participantCode = (id: string) => `P-${id}`;
export function staff(identity: Identity | null) {
  const actor = requireIdentity(identity);
  if (actor.role !== "TEACHER" && !canManageResearch(actor.role)) throw new AppError("FORBIDDEN", 403);
  return actor;
}

async function classroom(c: PoolClient, actor: Identity, id: string) {
  if (!z.uuid().safeParse(id).success) throw new AppError("NOT_FOUND", 404);
  const row = (
    await c.query<{
      id: string;
      code: string;
      run_id: string;
      run_code: string;
      fixture: boolean;
    }>(
      `SELECT c.id,COALESCE(c.name,c.code) AS code,c.research_run_id AS run_id,r.code AS run_code,c.is_fixture AS fixture
     FROM classes c JOIN research_runs r ON r.id=c.research_run_id
     WHERE c.id=$1 AND ($2::boolean OR c.teacher_account_id=$3)`,
      [id, canManageResearch(actor.role), actor.id],
    )
  ).rows[0];
  if (!row) throw new AppError("NOT_FOUND", 404);
  return row;
}
export type TestRecord = {
  id: string;
  phase: string;
  status: string;
  item_order: string[];
  responses: Record<string, TierResponse>;
  results: Results | null;
  scoring_version: string;
  instrument_version: number;
  instrument_code: string;
  instrument_checksum: string;
  instrument_status: string;
  fixture: boolean;
  started_at: string;
  deadline: string;
  finalized_at: string | null;
  treatment_snapshot: TreatmentSnapshot | null;
};
export type Participant = {
  code: string;
  group: string;
  fixture: boolean;
  participation: { startedAt: string | null; endedAt: string | null } | null;
  tests: TestRecord[];
  learning: {
    id: string;
    plan: ConceptPlan[];
    state: LearningState;
    revision: number;
    created_at: string;
    updated_at: string;
    content_version: string;
  } | null;
  events: {
    revision: number;
    payload: Record<string, unknown>;
    created_at: string;
  }[];
  turns: {
    id: string;
    question_id: string;
    message: string;
    reply: string | null;
    status: string;
    ai_mode: string | null;
    audit: Record<string, unknown>;
    created_at: string;
    finished_at: string | null;
  }[];
  notes: {
    id: string;
    kind: string;
    body: string;
    created_at: string;
    author_role: string;
  }[];
  followups: Record<string, unknown>[];
};

export function flags(p: Participant) {
  const complete = (phase: string) =>
    p.tests.some(
      (t) =>
        t.phase === phase &&
        t.status !== "OPEN" &&
        t.item_order.length === 15 &&
        t.item_order.every((id) => {
          const r = t.responses[id];
          return (
            r?.answer != null &&
            r?.reason != null &&
            typeof r?.confident === "boolean"
          );
        }),
    );
  return {
    analysis_eligible: complete("PRE") && complete("POST"),
    eligibility_reason:
      complete("PRE") && complete("POST")
        ? "COMPLETE_PRE_POST"
        : "INCOMPLETE_PRE_OR_POST",
    treatment_complete:
      p.tests.find((t) => t.phase === "POST")?.treatment_snapshot
        ?.treatment_complete ?? null,
    teacher_assistance: p.notes.some(
      (n) => n.kind === "TECHNICAL" || n.kind === "CONCEPT_ASSISTANCE",
    ),
    concept_assistance: p.notes.some((n) => n.kind === "CONCEPT_ASSISTANCE"),
    supported: Object.values(p.learning?.state.mastery ?? {}).includes(
      "SUPPORTED",
    ),
    unassessable: Object.values(p.learning?.state.mastery ?? {}).includes(
      "UNASSESSABLE",
    ),
  };
}

export async function readMonitoring(
  db: Database,
  identity: Identity | null,
  classId: string,
) {
  const actor = staff(identity),
    c = await db.pool.connect();
  try {
    // All sections and exports represent one consistent database snapshot.
    await c.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
    const scope = await classroom(c, actor, classId);
    const participants = (
      await c.query<{
        id: string;
        group: string;
        fixture: boolean;
        participation: Participant["participation"];
      }>(
        `SELECT e.id,e.study_group AS "group",e.is_fixture AS fixture,
       CASE WHEN s.id IS NULL THEN NULL ELSE jsonb_build_object('startedAt',s.started_at,'endedAt',s.ended_at) END AS participation
       FROM enrollments e LEFT JOIN participation_sessions s ON s.enrollment_id=e.id WHERE e.class_id=$1 ORDER BY e.id`,
        [classId],
      )
    ).rows;
    const records: Participant[] = [];
    for (const p of participants) {
      const tests = (
        await c.query<TestRecord>(
          `SELECT a.id,a.phase,a.status,a.item_order,a.responses,a.results,a.scoring_version,
        a.started_at,a.deadline,a.finalized_at,a.treatment_snapshot,i.version AS instrument_version,i.code AS instrument_code,
        i.checksum AS instrument_checksum,i.status AS instrument_status,i.fixture
        FROM assessment_attempts a JOIN instrument_versions i ON i.id=a.instrument_id WHERE a.enrollment_id=$1 ORDER BY a.phase`,
          [p.id],
        )
      ).rows;
      const learning =
        (
          await c.query<NonNullable<Participant["learning"]>>(
            `SELECT s.id,s.plan,s.state,s.revision,s.created_at,s.updated_at,c.payload->>'version' AS content_version
        FROM learning_sessions s JOIN learning_configs c ON c.id=s.config_id WHERE s.enrollment_id=$1`,
            [p.id],
          )
        ).rows[0] ?? null;
      const events = learning
        ? (
            await c.query<Participant["events"][number]>(
              "SELECT revision,payload,created_at FROM learning_events WHERE session_id=$1 ORDER BY revision",
              [learning.id],
            )
          ).rows
        : [];
      // Allowlist audit fields. Authentication/session/account metadata stays private.
      const turns = learning
        ? (
            await c.query<Participant["turns"][number]>(
              `SELECT id,question_id,message,reply,status,mode AS ai_mode,created_at,finished_at,
        (SELECT coalesce(jsonb_object_agg(key,value),'{}'::jsonb) FROM jsonb_each(audit)
         WHERE key=ANY($2::text[])) AS audit FROM dialogue_turns WHERE session_id=$1 ORDER BY created_at,id`,
              [
                learning.id,
                [
                  "promptVersion",
                  "model",
                  "digest",
                  "indexId",
                  "scriptVersion",
                  "sources",
                  "support",
                  "attempts",
                  "stage",
                  "evaluation",
                  "rubricVersion",
                  "configId",
                  "latencyMs",
                  "processingMs",
                  "queueMs",
                  "failure",
                  "fixture",
                ],
              ],
            )
          ).rows
        : [];
      const notes = (
        await c.query<Participant["notes"][number]>(
          `SELECT n.id,n.kind,n.body,n.created_at,a.role AS author_role
        FROM monitoring_notes n JOIN accounts a ON a.id=n.actor_id WHERE n.enrollment_id=$1 ORDER BY n.created_at,n.id`,
          [p.id],
        )
      ).rows;
      const followups = (
        await c.query(
          `SELECT f.id,f.concept,f.item_order,f.responses,f.status,f.results,f.started_at,f.deadline,f.finalized_at,p.version AS content_version,p.checksum
        FROM followup_attempts f JOIN assessment_attempts a ON a.id=f.posttest_id JOIN posttest_packages p ON p.id=f.package_id
        WHERE a.enrollment_id=$1 ORDER BY f.concept`,
          [p.id],
        )
      ).rows;
      records.push({
        code: participantCode(p.id),
        group: p.group,
        fixture: p.fixture,
        participation: p.participation,
        tests,
        learning,
        events,
        turns,
        notes,
        followups,
      });
    }
    const pdf = (
      await c.query(
        `SELECT DISTINCT d.code,d.title,d.version,d.status,d.fixture,i.code AS index_code,i.version AS index_version
      FROM run_material_indexes r JOIN material_indexes i ON i.id=r.index_id JOIN material_chunks ch ON ch.index_id=i.id
      JOIN material_documents d ON d.id=ch.document_id WHERE r.run_id=$1 ORDER BY d.code,d.version`,
        [scope.run_id],
      )
    ).rows;
    const config = (
      await c.query<{
        payload: LearningPackage;
        opens_at: string;
        closes_at: string;
      }>(
        "SELECT payload,opens_at,closes_at FROM class_learning_configs WHERE run_id=$1 AND class_id=$2",
        [scope.run_id,classId],
      )
    ).rows[0];
    const classSchedule = (await c.query("SELECT * FROM class_schedules WHERE class_id=$1", [classId])).rows[0] ?? null;
    const release =
      (
        await c.query(
          "SELECT opens_at,closes_at,created_at FROM posttest_releases WHERE class_id=$1",
          [classId],
        )
      ).rows[0] ?? null;
    const mode = (
      await c.query("SELECT mode FROM database_environment WHERE id=1")
    ).rows[0].mode as string;
    await c.query("COMMIT");
    return {
      version: exportVersion,
      mode,
      generatedAt: new Date().toISOString(),
      classroom: scope,
      resources: {
        pdf,
        contentVersion: config?.payload.version ?? null,
      },
      meeting: config
        ? { opensAt: config.opens_at, closesAt: config.closes_at }
        : null,
      release,
      classSchedule,
      participants: records.map((p) => ({ ...p, flags: flags(p) })),
    };
  } catch (e) {
    await c.query("ROLLBACK");
    throw e;
  } finally {
    c.release();
  }
}
export type Monitoring = Awaited<ReturnType<typeof readMonitoring>>;
const noteInput = z
  .object({
    classId: z.uuid(),
    code: z.string(),
    commandId: z.uuid(),
    kind: z.enum(["TECHNICAL", "INCIDENT", "CONCEPT_ASSISTANCE"]),
    body: z.string().trim().min(1).max(2000),
  })
  .strict();
export async function addNote(
  db: Database,
  identity: Identity | null,
  input: unknown,
) {
  const actor = staff(identity),
    parsed = noteInput.safeParse(input);
  if (!parsed.success) throw new AppError("INVALID_INPUT", 400);
  const v = parsed.data,
    id = v.code.replace(/^P-/, ""),
    c = await db.pool.connect();
  try {
    await c.query("BEGIN");
    await classroom(c, actor, v.classId);
    if (!z.uuid().safeParse(id).success) throw new AppError("NOT_FOUND", 404);
    const member = (
      await c.query("SELECT id FROM enrollments WHERE id=$1 AND class_id=$2", [
        id,
        v.classId,
      ])
    ).rows[0];
    if (!member) throw new AppError("NOT_FOUND", 404);
    // Before a participant finishes POST, only a researcher records emergency conceptual help.
    if (actor.role === "TEACHER" && v.kind === "CONCEPT_ASSISTANCE") {
      const post = (
        await c.query(
          "SELECT id FROM assessment_attempts WHERE enrollment_id=$1 AND phase='POST' AND status<>'OPEN'",
          [id],
        )
      ).rows[0];
      if (!post) throw new AppError("FORBIDDEN", 403);
    }
    await c.query(
      `INSERT INTO monitoring_notes(enrollment_id,actor_id,command_id,kind,body) VALUES($1,$2,$3,$4,$5) ON CONFLICT(actor_id,command_id) DO NOTHING`,
      [id, actor.id, v.commandId, v.kind, v.body],
    );
    const saved = (
      await c.query(
        "SELECT id,enrollment_id,kind,body FROM monitoring_notes WHERE actor_id=$1 AND command_id=$2",
        [actor.id, v.commandId],
      )
    ).rows[0];
    if (
      saved.enrollment_id !== id ||
      saved.kind !== v.kind ||
      saved.body !== v.body
    )
      throw new AppError("REVISION_CONFLICT", 409);
    await c.query("COMMIT");
    return { id: saved.id };
  } catch (e) {
    await c.query("ROLLBACK");
    throw e;
  } finally {
    c.release();
  }
}
// Display identities stay separate from the pseudonymized monitoring exports.
export async function participantRoster(db: Database, identity: Identity | null, classId: string) {
  const actor = staff(identity);
  if (!canManageResearch(actor.role)) throw new AppError("FORBIDDEN", 403);
  const c = await db.pool.connect();
  try {
    await classroom(c, actor, classId);
    const { rows } = await c.query<{ id: string; username: string; name: string | null }>(
      `SELECT e.id,a.username,i.name FROM enrollments e
       JOIN accounts a ON a.id=e.account_id
       LEFT JOIN participant_identities i ON i.enrollment_id=e.id
       WHERE e.class_id=$1 ORDER BY a.username,e.id`,
      [classId],
    );
    return rows.map(({ id, ...person }) => ({ code: participantCode(id), ...person }));
  } finally {
    c.release();
  }
}

export async function identities(
  db: Database,
  identity: Identity | null,
  classId: string,
  input?: unknown,
) {
  const actor = staff(identity);
  if (!canManageResearch(actor.role)) throw new AppError("FORBIDDEN", 403);
  const c = await db.pool.connect();
  try {
    await c.query("BEGIN");
    await classroom(c, actor, classId);
    if (input !== undefined) {
      const p = z
        .object({ code: z.string(), name: z.string().trim().min(1).max(200) })
        .strict()
        .safeParse(input);
      if (
        !p.success ||
        !z.uuid().safeParse(p.data.code.replace(/^P-/, "")).success
      )
        throw new AppError("INVALID_INPUT", 400);
      const result = await c.query(
        `INSERT INTO participant_identities(enrollment_id,name,updated_by)
        SELECT id,$2,$3 FROM enrollments WHERE id=$1 AND class_id=$4
        ON CONFLICT(enrollment_id) DO UPDATE SET name=excluded.name,updated_by=excluded.updated_by,updated_at=clock_timestamp()
        RETURNING enrollment_id`,
        [p.data.code.replace(/^P-/, ""), p.data.name, actor.id, classId],
      );
      if (!result.rowCount) throw new AppError("NOT_FOUND", 404);
    }
    const rows = (
      await c.query<{ id: string; name: string | null }>(
        "SELECT e.id,i.name FROM enrollments e LEFT JOIN participant_identities i ON i.enrollment_id=e.id WHERE e.class_id=$1 ORDER BY e.id",
        [classId],
      )
    ).rows;
    await c.query("COMMIT");
    return rows.map((r) => ({ code: participantCode(r.id), name: r.name }));
  } catch (e) {
    await c.query("ROLLBACK");
    throw e;
  } finally {
    c.release();
  }
}
