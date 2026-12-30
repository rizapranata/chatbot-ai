import { applyClassSchedule } from "./class-schedule";
import { canManageResearch } from "../../features/auth/capabilities";
import { currentResearchSql } from "../classes/current-research";
import type { ResearchSchedule } from "../../features/researcher/schedule-contracts";
import { createHash } from "node:crypto";
import { z } from "zod";
import type { Environment } from "../../config/env";
import { requireDevelopmentDatabase } from "../../config/env";
import type { Database } from "../db/connection";
import { requireIdentity, type Identity } from "../auth/identity";
import { AppError } from "../http/errors";
import { mode, transaction } from "../assessment/service";
import { developmentInstrumentAllowed } from "../assessment/admin";
import { instrumentSchema, type Instrument } from "../assessment/instrument";
import { configurationState } from "../run-readiness/core";
import {
  compatiblePair,
  learningReady,
  learningWindowReady,
} from "../run-readiness/policy";
import { approvedProtocol, validMeetings } from "../research/protocol";
import { packageSchema } from "../learning/plan";
import {
  validateConfiguration,
  DialogueConfigurationError,
} from "../dialogue/configuration";
import { dialogueSetup } from "../run-readiness/dialogue";
import {
  posttestContentSchema,
  sourcesAvailable,
} from "../assessment/posttest-content";
import {
  createActivitySchema,
  type ActivityCatalog,
  type ActivitySummary,
} from "../../features/activities/contracts";

export function requireResearcher(identity: Identity | null) {
  const actor = requireIdentity(identity);
  if (!canManageResearch(actor.role)) throw new AppError("FORBIDDEN", 403);
  return actor;
}
export async function activityCatalog(
  db: Database,
  env: Environment,
  identity: Identity | null,
): Promise<ActivityCatalog> {
  requireResearcher(identity);
  requireDevelopmentDatabase(env);
  return transaction(db, async (c) => {
    await c.query("SELECT pg_advisory_xact_lock(872111)");
    await mode(c, env);
    const instruments = (
      await c.query<{ id: string; payload: unknown }>(
        "SELECT id,payload FROM instrument_versions WHERE NOT fixture ORDER BY code,version",
      )
    ).rows.flatMap((row) => {
      const p = instrumentSchema.safeParse(row.payload);
      if (!p.success || !p.data.form) return [];
      return [
        {
          id: row.id,
          label: `${p.data.code} · versi ${p.data.version}`,
          phase: p.data.form.phase,
          pairId: p.data.form.pairId,
          status: p.data.status,
        },
      ];
    });
    const materials = (
      await c.query<
        ActivityCatalog["materials"][number]
      >(`SELECT i.id,i.code || ' · versi ' || i.version AS label
      FROM material_indexes i WHERE NOT i.fixture AND EXISTS(SELECT 1 FROM material_chunks ch WHERE ch.index_id=i.id)
      AND NOT EXISTS(SELECT 1 FROM material_chunks ch JOIN material_documents d ON d.id=ch.document_id
        WHERE ch.index_id=i.id AND (d.fixture OR d.status<>'PUBLISHED' OR d.purpose<>'MATERIAL')) ORDER BY i.code,i.version`)
    ).rows;
    const templates = (
      await c.query<
        ActivityCatalog["templates"][number]
      >(`SELECT r.id,r.code AS name,
      lc.payload->>'version' AS "packageVersion",lc.payload->>'reviewReference' AS "reviewReference",
      r.protocol_version AS protocol,pre.instrument_id AS "preInstrumentId",post.instrument_id AS "postInstrumentId",
      b.index_id AS "materialIndexId",COALESCE(pre.duration_seconds/60,45) AS "preMinutes",COALESCE(post.duration_seconds/60,45) AS "postMinutes",
      COALESCE(pre.allow_owner_draft OR post.allow_owner_draft,false) AS "allowOwnerDraft",
      EXISTS(SELECT 1 FROM dialogue_configs d WHERE d.run_id=r.id) AS "hasDialogue",
      EXISTS(SELECT 1 FROM posttest_packages p WHERE p.run_id=r.id) AS "hasFollowup"
      FROM research_runs r JOIN learning_configs lc ON lc.run_id=r.id AND NOT lc.fixture
      LEFT JOIN assessment_configs pre ON pre.run_id=r.id AND pre.phase='PRE'
      LEFT JOIN assessment_configs post ON post.run_id=r.id AND post.phase='POST'
      LEFT JOIN run_material_indexes b ON b.run_id=r.id WHERE NOT r.is_fixture AND r.status='DRAFT' ORDER BY r.created_at DESC,r.id`)
    ).rows;
    return { instruments, materials, templates };
  });
}
export async function listActivities(
  db: Database,
  env: Environment,
  identity: Identity | null,
  page: unknown = 1,
) {
  requireResearcher(identity);
  requireDevelopmentDatabase(env);
  const parsed = z.coerce.number().int().min(1).max(100000).safeParse(page);
  if (!parsed.success) throw new AppError("INVALID_INPUT", 400);
  return transaction(db, async (c) => {
    await c.query("SELECT pg_advisory_xact_lock(872111)");
    await mode(c, env);
    const rows = (
      await c.query<ActivitySummary>(
        `SELECT r.id,r.code AS name,
      (SELECT count(*)::int FROM classes c WHERE c.research_run_id=r.id) AS classes,
      CASE WHEN pre.id IS NULL THEN NULL ELSE json_build_object('opensAt',pre.opens_at,'closesAt',pre.closes_at) END AS pre,
      CASE WHEN post.id IS NULL THEN NULL ELSE json_build_object('opensAt',post.opens_at,'closesAt',post.closes_at) END AS post,
      CASE WHEN EXISTS(SELECT 1 FROM classes cl LEFT JOIN class_schedules cs ON cs.class_id=cl.id WHERE cl.research_run_id=r.id AND cs.class_id IS NULL) THEN 'INCOMPLETE'
        WHEN post.closes_at<=clock_timestamp() THEN 'EXPIRED'
        WHEN pre.closes_at<=clock_timestamp() THEN 'ENROLLMENT_CLOSED'
        WHEN pre.id IS NULL OR post.id IS NULL THEN 'INCOMPLETE'
        WHEN pre.opens_at>clock_timestamp() THEN 'SCHEDULED' ELSE 'OPEN' END AS state
      FROM research_runs r
      LEFT JOIN LATERAL (SELECT min(class_id::text) AS id,min(pre_opens) AS opens_at,max(pre_closes) AS closes_at FROM class_schedules WHERE run_id=r.id) pre ON true
      LEFT JOIN LATERAL (SELECT min(class_id::text) AS id,min(post_opens) AS opens_at,max(post_closes) AS closes_at FROM class_schedules WHERE run_id=r.id) post ON true
      WHERE NOT r.is_fixture ORDER BY r.created_at DESC,r.id LIMIT 21 OFFSET $1`,
        [(parsed.data - 1) * 20],
      )
    ).rows;
    return { activities: rows.slice(0, 20), hasMore: rows.length > 20 };
  });
}
export async function createActivity(
  db: Database,
  env: Environment,
  identity: Identity | null,
  input: unknown,
) {
  const actor = requireResearcher(identity);
  requireDevelopmentDatabase(env);
  const parsed = createActivitySchema.safeParse(input);
  if (!parsed.success) throw new AppError("ACTIVITY_SCHEDULE_INVALID", 400);
  const v = parsed.data;
  const runId = v.targetRunId ?? v.requestId;
  try {
    return await transaction(db, async (c) => {
      await c.query("SELECT pg_advisory_xact_lock(872111)");
      await mode(c, env);
      // Serialize retries across tabs. Only successful transactions leave an audit receipt.
      await c.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [
        v.requestId,
      ]);
      const existing = (
        await c.query<{ details: { input: unknown; actorId: string } }>(
          "SELECT details FROM provisioning_audits WHERE subject_id=$1 AND action IN ('ACTIVITY_CREATED','CLASS_SCHEDULE_APPLIED')",
          [v.requestId],
        )
      ).rows[0];
      if (existing) {
        const same = (
          await c.query<{ same: boolean }>(
            "SELECT $1::jsonb=$2::jsonb AS same",
            [JSON.stringify(existing.details.input), JSON.stringify(v)],
          )
        ).rows[0].same;
        if (!same || existing.details.actorId !== actor.id)
          throw new AppError("REVISION_CONFLICT", 409);
        return { id: runId, name: v.name };
      }
      if (v.targetRunId) {
        const target = (
          await c.query(
            "SELECT id,code FROM research_runs WHERE id=$1 AND NOT is_fixture AND status='DRAFT' FOR UPDATE",
            [runId],
          )
        ).rows[0];
        if (!target || target.code !== v.name)
          throw new AppError("ACTIVITY_CONTENT_INVALID", 400);
        const used = (
          await c.query(
            `SELECT
          EXISTS(SELECT 1 FROM assessment_configs WHERE run_id=$1)
          OR EXISTS(SELECT 1 FROM learning_configs WHERE run_id=$1)
          OR EXISTS(SELECT 1 FROM run_material_indexes WHERE run_id=$1)
          OR EXISTS(SELECT 1 FROM dialogue_configs WHERE run_id=$1)
          OR EXISTS(SELECT 1 FROM posttest_packages WHERE run_id=$1)
          OR EXISTS(SELECT 1 FROM assessment_attempts a JOIN enrollments e ON e.id=a.enrollment_id WHERE e.research_run_id=$1)
          AS used`,
            [runId],
          )
        ).rows[0].used;
        if (used) {
          await applyClassSchedule(c, actor, runId, v);
          await c.query(
            "INSERT INTO provisioning_audits(channel,action,subject_id,fixture,details) VALUES($1,'CLASS_SCHEDULE_APPLIED',$2,false,$3)",
            [
              actor.role === "ADMIN" ? "ADMIN_UI" : "RESEARCHER_UI",
              v.requestId,
              JSON.stringify({ actorId: actor.id, input: v }),
            ],
          );
          return { id: runId, name: v.name };
        }
        if (
          !(
            await c.query("SELECT 1 FROM classes WHERE research_run_id=$1", [
              runId,
            ])
          ).rowCount
        )
          throw new AppError("ACTIVITY_CONTENT_INVALID", 400);
      }
      const now = (
        await c.query<{ now: Date }>("SELECT clock_timestamp() AS now")
      ).rows[0].now;
      if (Date.parse(v.pre.opensAt) <= +now)
        throw new AppError("ACTIVITY_SCHEDULE_INVALID", 400);
      const source = (
        await c.query<{ protocol_version: string | null; payload: unknown }>(
          `SELECT r.protocol_version,lc.payload
        FROM research_runs r JOIN learning_configs lc ON lc.run_id=r.id
        WHERE r.id=$1 AND NOT r.is_fixture AND NOT lc.fixture AND r.status='DRAFT' FOR SHARE OF r,lc`,
          [v.learningSourceRunId],
        )
      ).rows[0];
      const pack = packageSchema.safeParse(source?.payload);
      if (!source || !pack.success || pack.data.fixture)
        throw new AppError("ACTIVITY_CONTENT_INVALID", 400);
      const learning = {
        opens_at: new Date(v.meetings[0].opensAt),
        closes_at: new Date(v.meetings.at(-1)!.closesAt),
        meeting_windows: v.meetings,
      };
      if (approvedProtocol(source.protocol_version)) {
        if (
          v.pre.durationMinutes !== 45 ||
          v.post.durationMinutes !== 45 ||
          !validMeetings(v.meetings)
        )
          throw new AppError("ACTIVITY_SCHEDULE_INVALID", 400);
      } else if (
        v.meetings.length !== 1 ||
        !learningWindowReady({ ...learning, meeting_windows: null })
      ) {
        throw new AppError("ACTIVITY_SCHEDULE_INVALID", 400);
      }
      const versions = (
        await c.query<{ id: string; payload: Instrument }>(
          "SELECT id,payload FROM instrument_versions WHERE id=ANY($1::uuid[]) AND NOT fixture FOR SHARE",
          [[v.preInstrumentId, v.postInstrumentId]],
        )
      ).rows;
      const pre = versions.find((i) => i.id === v.preInstrumentId),
        post = versions.find((i) => i.id === v.postInstrumentId);
      if (
        !pre ||
        !post ||
        !developmentInstrumentAllowed(
          false,
          pre.payload,
          v.allowOwnerDraft,
          "PRE",
        ) ||
        !developmentInstrumentAllowed(
          false,
          post.payload,
          v.allowOwnerDraft,
          "POST",
        ) ||
        !compatiblePair(pre.payload, post.payload) ||
        !learningReady(pack.data, pre.payload)
      ) {
        throw new AppError("ACTIVITY_CONTENT_INVALID", 400);
      }
      const index = (
        await c.query(
          `SELECT i.id FROM material_indexes i WHERE i.id=$1 AND NOT i.fixture
        AND EXISTS(SELECT 1 FROM material_chunks ch WHERE ch.index_id=i.id)
        AND NOT EXISTS(SELECT 1 FROM material_chunks ch JOIN material_documents d ON d.id=ch.document_id
          WHERE ch.index_id=i.id AND (d.fixture OR d.status<>'PUBLISHED' OR d.purpose<>'MATERIAL')) FOR SHARE OF i`,
          [v.materialIndexId],
        )
      ).rows[0];
      if (!index) throw new AppError("ACTIVITY_CONTENT_INVALID", 400);
      if (v.targetRunId) {
        if (!approvedProtocol(source.protocol_version) || !v.copyDialogue)
          throw new AppError("ACTIVITY_CONTENT_INVALID", 400);
        await c.query(
          "UPDATE research_runs SET protocol_version=$2 WHERE id=$1",
          [runId, source.protocol_version],
        );
      } else {
        await c.query(
          "INSERT INTO research_runs(id,code,is_fixture,protocol_version) VALUES($1,$2,false,$3)",
          [runId, v.name, source.protocol_version],
        );
      }
      for (const [phase, instrument, w] of [
        ["PRE", v.preInstrumentId, v.pre],
        ["POST", v.postInstrumentId, v.post],
      ] as const) {
        await c.query(
          `INSERT INTO assessment_configs(run_id,phase,instrument_id,duration_seconds,opens_at,closes_at,allow_owner_draft)
          VALUES($1,$2,$3,$4,$5,$6,$7)`,
          [
            runId,
            phase,
            instrument,
            w.durationMinutes * 60,
            w.opensAt,
            w.closesAt,
            v.allowOwnerDraft,
          ],
        );
      }
      await c.query(
        "INSERT INTO learning_configs(run_id,fixture,payload,opens_at,closes_at,meeting_windows) VALUES($1,false,$2,$3,$4,$5)",
        [
          runId,
          JSON.stringify(pack.data),
          learning.opens_at,
          learning.closes_at,
          approvedProtocol(source.protocol_version)
            ? JSON.stringify(v.meetings)
            : null,
        ],
      );
      await c.query(
        "INSERT INTO run_material_indexes(run_id,index_id) VALUES($1,$2)",
        [runId, v.materialIndexId],
      );
      if (v.copyDialogue) {
        const dialogue = (
          await c.query<{ payload: Record<string, unknown> }>(
            "SELECT payload FROM dialogue_configs WHERE run_id=$1",
            [v.learningSourceRunId],
          )
        ).rows[0];
        if (!dialogue) throw new AppError("ACTIVITY_CONTENT_INVALID", 400);
        const config = await validateConfiguration(c, {
          ...dialogue.payload,
          runId: runId,
          indexId: v.materialIndexId,
        });
        await c.query(
          "INSERT INTO dialogue_configs(run_id,payload) VALUES($1,$2)",
          [runId, JSON.stringify(config)],
        );
        if (!(await dialogueSetup(c, runId, pack.data.version)).ready)
          throw new AppError("ACTIVITY_CONTENT_INVALID", 400);
      }
      if (v.copyFollowup) {
        const followup = (
          await c.query<{
            payload: Record<string, unknown>;
            instrument_id: string;
          }>(
            "SELECT payload,instrument_id FROM posttest_packages WHERE run_id=$1",
            [v.learningSourceRunId],
          )
        ).rows[0];
        const content = posttestContentSchema.safeParse({
          ...followup?.payload,
          runId: runId,
        });
        if (
          !followup ||
          followup.instrument_id !== v.postInstrumentId ||
          !content.success ||
          content.data.fixture ||
          content.data.instrumentId !== v.postInstrumentId ||
          !(await sourcesAvailable(c, content.data))
        )
          throw new AppError("ACTIVITY_CONTENT_INVALID", 400);
        const payload = JSON.stringify(content.data);
        await c.query(
          "INSERT INTO posttest_packages(run_id,instrument_id,version,payload,checksum) VALUES($1,$2,$3,$4,$5)",
          [
            runId,
            v.postInstrumentId,
            content.data.version,
            payload,
            createHash("sha256").update(payload).digest("hex"),
          ],
        );
      }
      if (v.targetRunId || v.classIds)
        await applyClassSchedule(c, actor, runId, v);
      const state = await configurationState(c, runId);
      if (!state.assessmentReady || !state.learningReady)
        throw new AppError("ACTIVITY_CONTENT_INVALID", 400);
      await c.query(
        `INSERT INTO provisioning_audits(channel,action,subject_id,fixture,details) VALUES('${actor.role === "ADMIN" ? "ADMIN_UI" : "RESEARCHER_UI"}','ACTIVITY_CREATED',$1,false,$2)`,
        [v.requestId, JSON.stringify({ actorId: actor.id, input: v })],
      );
      return { id: runId, name: v.name };
    });
  } catch (error) {
    if (error instanceof DialogueConfigurationError)
      throw new AppError("ACTIVITY_CONTENT_INVALID", 400);
    if (
      typeof error === "object" &&
      error &&
      "code" in error &&
      error.code === "23505"
    )
      throw new AppError("ACTIVITY_NAME_CONFLICT", 409);
    throw error;
  }
}

export async function currentResearchSchedule(
  db: Database,
  env: Environment,
  identity: Identity | null,
  runId?: string | null,
): Promise<ResearchSchedule | null> {
  requireResearcher(identity);
  if (runId && !z.uuid().safeParse(runId).success)
    throw new AppError("INVALID_INPUT", 400);
  requireDevelopmentDatabase(env);
  return transaction(db, async (c) => {
    await c.query("SELECT pg_advisory_xact_lock(872111)");
    await mode(c, env);
    const current = (
      await c.query<{ id: string; code: string; scheduled: boolean }>(
        runId
          ? `SELECT r.id,r.code,EXISTS(SELECT 1 FROM assessment_configs WHERE run_id=r.id) AS scheduled
          FROM research_runs r WHERE r.id=$1 AND NOT r.is_fixture AND r.status='DRAFT'`
          : currentResearchSql,
        runId ? [runId] : [],
      )
    ).rows[0];
    if (!current) return null;
    const classrooms = (
      await c.query<ResearchSchedule["classes"][number]>(
        `
      SELECT cl.id,COALESCE(cl.name,cl.code) AS name,COALESCE(u.name,t.username) AS teacher,
      (SELECT count(*)::int FROM enrollments e JOIN accounts a ON a.id=e.account_id WHERE e.class_id=cl.id AND a.enabled) AS members,
      COALESCE((SELECT json_agg(COALESCE(au.name,a.username) ORDER BY a.username) FROM enrollments e JOIN accounts a ON a.id=e.account_id LEFT JOIN auth_user au ON au.id=a.auth_user_id WHERE e.class_id=cl.id AND a.enabled),'[]') AS participants,
      (flubot_membership_locked(cl.id) OR EXISTS(SELECT 1 FROM posttest_releases WHERE class_id=cl.id)) AS locked,
      COALESCE(s.revision,0) AS revision,
      CASE WHEN s.pre_opens IS NOT NULL THEN json_build_object('opensAt',s.pre_opens,'closesAt',s.pre_closes) END AS pre,
      CASE WHEN s.post_opens IS NOT NULL THEN json_build_object('opensAt',s.post_opens,'closesAt',s.post_closes) END AS post,
      COALESCE(s.meeting_windows, CASE WHEN s.learning_opens IS NOT NULL THEN json_build_array(json_build_object('opensAt',s.learning_opens,'closesAt',s.learning_closes)) ELSE '[]'::json END::jsonb) AS meetings
      FROM classes cl JOIN accounts t ON t.id=cl.teacher_account_id LEFT JOIN auth_user u ON u.id=t.auth_user_id
      LEFT JOIN class_schedules s ON s.class_id=cl.id WHERE cl.research_run_id=$1 ORDER BY cl.code`,
        [current.id],
      )
    ).rows;
    return {
      ...current,
      classes: classrooms,
      runs: (
        await c.query<{ id: string; code: string }>(
          "SELECT id,code FROM research_runs WHERE NOT is_fixture AND status='DRAFT' AND EXISTS(SELECT 1 FROM classes WHERE research_run_id=research_runs.id) ORDER BY created_at DESC,id",
        )
      ).rows,
      pre: null,
      post: null,
      meetings: [],
    };
  });
}
