import type { PoolClient } from "pg";
import type { CreateActivity } from "../../features/activities/contracts";
import type { Identity } from "../auth/identity";
import { AppError } from "../http/errors";
import { configurationState } from "../run-readiness/core";
import { approvedProtocol, validMeetings } from "../research/protocol";
import { learningWindowReady } from "../run-readiness/policy";

// Caller holds the provisioning/membership mutex, then run, then classes in ID order.
// The same transaction includes configuration creation and the audit receipt.
export async function applyClassSchedule(
  c: PoolClient,
  actor: Identity,
  runId: string,
  v: CreateActivity,
) {
  if (!v.classIds?.length || !v.expectedRevisions)
    throw new AppError("ACTIVITY_SCHEDULE_INVALID", 400);
  const classes = (
    await c.query(
      `SELECT cl.id FROM classes cl
    WHERE cl.id=ANY($1::uuid[]) AND cl.research_run_id=$2 ORDER BY cl.id FOR UPDATE`,
      [v.classIds, runId],
    )
  ).rows;
  if (classes.length !== v.classIds.length)
    throw new AppError("CLASS_ASSIGNMENT_INVALID", 400);
  const state = await configurationState(c, runId);
  if (
    !state.assessmentReady ||
    !state.learningReady ||
    state.pre?.instrument_id !== v.preInstrumentId ||
    state.post?.instrument_id !== v.postInstrumentId ||
    state.pre.duration_seconds !== v.pre.durationMinutes * 60 ||
    state.post.duration_seconds !== v.post.durationMinutes * 60 ||
    state.pre.allow_owner_draft !== v.allowOwnerDraft ||
    state.post.allow_owner_draft !== v.allowOwnerDraft
  )
    throw new AppError("ACTIVITY_CONTENT_INVALID", 400);
  if (
    approvedProtocol(state.run.protocol_version)
      ? !validMeetings(v.meetings)
      : v.meetings.length !== 1 ||
        !learningWindowReady({
          opens_at: new Date(v.meetings[0].opensAt),
          closes_at: new Date(v.meetings[0].closesAt),
        })
  )
    throw new AppError("ACTIVITY_SCHEDULE_INVALID", 400);
  for (const { id } of classes) {
    // Fresh reads after locks, including the DB clock and current active roster.
    const row = (
      await c.query(
        `SELECT cl.*,t.enabled AND t.role='TEACHER' AND t.auth_user_id IS NOT NULL
      AND t.is_fixture=cl.is_fixture AS teacher_ready,flubot_membership_locked(cl.id) AS locked,
      EXISTS(SELECT 1 FROM posttest_releases WHERE class_id=cl.id) AS released,
      COALESCE(s.revision,0) AS revision,clock_timestamp() AS now,
      (SELECT count(*) FROM enrollments e JOIN accounts a ON a.id=e.account_id
       WHERE e.class_id=cl.id AND a.enabled AND a.role='STUDENT' AND a.auth_user_id IS NOT NULL
       AND a.is_fixture=cl.is_fixture AND e.is_fixture=cl.is_fixture AND e.research_run_id=cl.research_run_id) AS members
      FROM classes cl JOIN accounts t ON t.id=cl.teacher_account_id LEFT JOIN class_schedules s ON s.class_id=cl.id WHERE cl.id=$1`,
        [id],
      )
    ).rows[0];
    if (row.locked || row.released) throw new AppError("CLASS_LOCKED", 409);
    if (v.expectedRevisions[id] !== row.revision)
      throw new AppError("REVISION_CONFLICT", 409);
    if (
      !row.teacher_ready ||
      row.is_fixture !== state.run.is_fixture ||
      Number(row.members) === 0
    )
      throw new AppError("CLASS_ASSIGNMENT_INVALID", 400);
    if (Date.parse(v.pre.opensAt) <= +row.now)
      throw new AppError("ACTIVITY_SCHEDULE_INVALID", 400);
    await c.query(
      `INSERT INTO class_schedules(class_id,run_id,pre_opens,pre_closes,learning_opens,learning_closes,meeting_windows,post_opens,post_closes,created_by,updated_by)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$10)
      ON CONFLICT(class_id) DO UPDATE SET pre_opens=EXCLUDED.pre_opens,pre_closes=EXCLUDED.pre_closes,
      learning_opens=EXCLUDED.learning_opens,learning_closes=EXCLUDED.learning_closes,meeting_windows=EXCLUDED.meeting_windows,
      post_opens=EXCLUDED.post_opens,post_closes=EXCLUDED.post_closes,revision=class_schedules.revision+1,
      updated_by=EXCLUDED.updated_by,updated_at=clock_timestamp()`,
      [
        id,
        runId,
        v.pre.opensAt,
        v.pre.closesAt,
        v.meetings[0].opensAt,
        v.meetings.at(-1)!.closesAt,
        approvedProtocol(state.run.protocol_version)
          ? JSON.stringify(v.meetings)
          : null,
        v.post.opensAt,
        v.post.closesAt,
        actor.id,
      ],
    );
    const ready = await configurationState(c, runId, id);
    if (!ready.assessmentReady || !ready.learningReady)
      throw new AppError("ACTIVITY_CONTENT_INVALID", 400);
  }
}
