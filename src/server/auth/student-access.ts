import type { PoolClient } from "pg";
import type { Identity } from "./identity";
import { AppError } from "../http/errors";

// Recheck domain identity even when a caller holds a previously resolved session.
export async function studentEnrollment(
  c: PoolClient,
  id: string,
  actor: Identity,
) {
  if (actor.role !== "STUDENT") throw new AppError("FORBIDDEN", 403);
  if (
    !Number.isFinite(Date.parse(actor.expiresAt)) ||
    Date.parse(actor.expiresAt) <= Date.now()
  )
    throw new AppError("AUTHENTICATION_REQUIRED", 401);
  if (
    actor.sessionId &&
    !(
      await c.query(
        `SELECT 1 FROM auth_session s
    JOIN accounts a ON a.auth_user_id=s.user_id
    WHERE s.id=$1 AND a.id=$2 AND s.expires_at>clock_timestamp()`,
        [actor.sessionId, actor.id],
      )
    ).rowCount
  )
    throw new AppError("AUTHENTICATION_REQUIRED", 401);
  const row = (
    await c.query(
      `SELECT e.*,r.is_fixture AS run_fixture
    FROM enrollments e JOIN accounts a ON a.id=e.account_id
    JOIN classes cl ON cl.id=e.class_id AND cl.research_run_id=e.research_run_id
    JOIN research_runs r ON r.id=e.research_run_id
    JOIN accounts t ON t.id=cl.teacher_account_id
    WHERE e.id=$1 AND e.account_id=$2 AND a.enabled AND a.role='STUDENT'
      AND t.enabled AND t.role='TEACHER' AND r.status='DRAFT'
      AND e.is_fixture=r.is_fixture AND a.is_fixture=r.is_fixture
      AND cl.is_fixture=r.is_fixture AND t.is_fixture=r.is_fixture`,
      [id, actor.id],
    )
  ).rows[0];
  if (!row) throw new AppError("NOT_FOUND", 404);
  return row;
}
