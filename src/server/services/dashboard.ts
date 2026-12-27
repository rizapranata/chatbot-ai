import { canManageResearch } from "../../features/auth/capabilities";
import { readStudentConcepts } from "./student-concepts";
import { getEnvironment } from "../../config/env";
import { listAssessments } from "../assessment/service";
import { learningPlan, type Results } from "../assessment/scoring";
import { and, count, eq, sql } from "drizzle-orm";
import type { Database } from "../db/connection";
import { classes, enrollments, participationSessions, researchRuns } from "../db/schema";
import { requireIdentity, type Identity } from "../auth/identity";

// Explicit safe projections: never return diagnosis, answers, keys or raw DB records.
// Participation timestamps do NOT establish pretest or learning completion.
export async function readDashboard(database: Database, identity: Identity | null) {
  const actor = requireIdentity(identity);
  if (actor.role === "STUDENT") {
    const memberships = await database.db.select({
      id: enrollments.id, classCode: sql<string>`coalesce(${classes.name}, ${classes.code})`, runCode: researchRuns.code,
      fixture: enrollments.isFixture, startedAt: participationSessions.startedAt,
      endedAt: participationSessions.endedAt,
    }).from(enrollments)
      .innerJoin(classes, eq(classes.id, enrollments.classId))
      .innerJoin(researchRuns, eq(researchRuns.id, enrollments.researchRunId))
      .leftJoin(participationSessions, eq(participationSessions.enrollmentId, enrollments.id))
      .where(eq(enrollments.accountId, actor.id)).orderBy(classes.code, researchRuns.code);
    const env = getEnvironment();
    const assessments = env.APP_MODE === "DEVELOPMENT" ? await listAssessments(database, env, actor) : [];
    const completed = await database.pool.query<{id:string;enrollment_id:string;results:Results}>("SELECT a.id,a.enrollment_id,a.results FROM assessment_attempts a JOIN enrollments e ON e.id=a.enrollment_id WHERE e.account_id=$1 AND a.phase='PRE' AND a.status<>'OPEN' ORDER BY a.finalized_at",[actor.id]);
    const plans = completed.rows.map(row=>({attemptId:row.id,enrollmentId:row.enrollment_id,entries:learningPlan(row.results)}));
    const concepts = await readStudentConcepts(database, env, actor);
    return { role: "STUDENT" as const, assessments, plans, concepts, memberships: memberships.map(row => ({
      ...row, startedAt: row.startedAt?.toISOString() ?? null, endedAt: row.endedAt?.toISOString() ?? null,
      // Unknown is different from 0%: no assessment/progress persistence exists yet.
      learningProgress: null,
    })) };
  }
  const scope = actor.role === "TEACHER" ? eq(classes.teacherAccountId, actor.id) : undefined;
  const classrooms = await database.db.select({
    id: classes.id, code: sql<string>`coalesce(${classes.name}, ${classes.code})`, runCode: researchRuns.code,
    fixture: classes.isFixture, participants: count(enrollments.id),
  }).from(classes).innerJoin(researchRuns, eq(researchRuns.id, classes.researchRunId))
    .leftJoin(enrollments, and(eq(enrollments.classId, classes.id), eq(enrollments.researchRunId, classes.researchRunId)))
    .where(scope).groupBy(classes.id, researchRuns.code).orderBy(researchRuns.code, classes.code);
  // Count distinct enrolled students, not enrollment records across multiple runs.
  const participants = await database.db.selectDistinct({ id: enrollments.accountId }).from(enrollments)
    .innerJoin(classes, eq(classes.id, enrollments.classId)).where(scope);
  const runs = canManageResearch(actor.role)
    ? await database.db.select({ id: researchRuns.id, code: researchRuns.code, status: researchRuns.status, fixture: researchRuns.isFixture }).from(researchRuns).orderBy(researchRuns.code)
    : [];
  return { role: actor.role, classrooms, participantCount: participants.length, runs };
}
