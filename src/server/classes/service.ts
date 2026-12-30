import { canManageResearch } from "../../features/auth/capabilities";
import { currentResearchSql } from "./current-research";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { Database } from "../db/connection";
import { requireIdentity, type Identity } from "../auth/identity";
import { AppError } from "../http/errors";
import { transaction } from "../assessment/service";
import { approvedProtocol } from "../research/protocol";
import {
  addParticipantsSchema,
  createClassSchema,
  pageSchema,
  type ClassSummary,
  type ClassDetail,
  type ClassOptions,
  type StudentChoice,
} from "../../features/classes/contracts";

export function classActor(identity: Identity | null, mutation = false) {
  const actor = requireIdentity(identity);
  if (!canManageResearch(actor.role) && (mutation || actor.role !== "TEACHER"))
    throw new AppError("FORBIDDEN", 403);
  return actor;
}
function parse<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) throw new AppError("INVALID_INPUT", 400);
  return result.data;
}
const summarySql = `SELECT c.id,COALESCE(c.name,c.code) AS name,r.code AS "runCode",t.username AS teacher,
 (SELECT count(*)::int FROM enrollments e WHERE e.class_id=c.id) AS participants,
 CASE WHEN NOT t.enabled THEN 'Guru tidak aktif' WHEN NOT EXISTS(SELECT 1 FROM enrollments e WHERE e.class_id=c.id) THEN 'Belum ada peserta' ELSE 'Kelas terisi · periksa kesiapan tes' END AS readiness
 FROM classes c JOIN research_runs r ON r.id=c.research_run_id JOIN accounts t ON t.id=c.teacher_account_id`;
export async function listClasses(
  db: Database,
  identity: Identity | null,
  page: unknown = 1,
) {
  const actor = classActor(identity),
    offset = (parse(pageSchema, page) - 1) * 20;
  const rows = (
    await db.pool.query<ClassSummary>(
      `${summarySql} WHERE ($1::boolean OR c.teacher_account_id=$2) ORDER BY c.created_at DESC,c.id LIMIT 21 OFFSET $3`,
      [canManageResearch(actor.role), actor.id, offset],
    )
  ).rows;
  return { classes: rows.slice(0, 20), hasMore: rows.length > 20 };
}
export async function classOptions(
  db: Database,
  identity: Identity | null,
): Promise<ClassOptions> {
  classActor(identity, true);
  const [runs, teachers] = await Promise.all([
    db.pool.query<ClassOptions["runs"][number]>(
      "SELECT r.id,r.code,r.is_fixture AS fixture,(EXISTS(SELECT 1 FROM classes x WHERE x.research_run_id=r.id) AND NOT EXISTS(SELECT 1 FROM classes x LEFT JOIN class_schedules s ON s.class_id=x.id WHERE x.research_run_id=r.id AND (s.post_closes IS NULL OR s.post_closes>clock_timestamp()))) AS expired FROM research_runs r WHERE r.status='DRAFT' ORDER BY r.code",
    ),
    db.pool.query<ClassOptions["teachers"][number]>(
      "SELECT id,username,is_fixture AS fixture FROM accounts WHERE enabled AND role='TEACHER' AND auth_user_id IS NOT NULL ORDER BY username",
    ),
  ]);
  const current =
    (
      await db.pool.query<NonNullable<ClassOptions["currentResearch"]>>(
        currentResearchSql,
      )
    ).rows[0] ?? null;
  return { runs: runs.rows, teachers: teachers.rows, currentResearch: current };
}
export async function createClass(
  db: Database,
  identity: Identity | null,
  input: unknown,
) {
  const actor = classActor(identity, true),
    data = parse(createClassSchema, input);
  return transaction(db, async (c) => {
    await c.query("SELECT pg_advisory_xact_lock(872111)");
    if (!data.researchRunId) {
      await c.query(
        "SELECT pg_advisory_xact_lock(hashtextextended('flubot-current-research',0))",
      );
      const current = (await c.query(currentResearchSql)).rows[0];
      if (current) data.researchRunId = current.id;
      else {
        data.researchRunId = randomUUID();
        await c.query(
          "INSERT INTO research_runs(id,code,is_fixture,protocol_version) VALUES($1,$2,false,$3)",
          [
            data.researchRunId,
            `Fluida Statis · ${data.researchRunId.slice(0, 8)}`,
            "confirmation-2026-12-15",
          ],
        );
        await c.query(
          `INSERT INTO provisioning_audits(channel,action,subject_id,fixture,details) VALUES('${actor.role === "ADMIN" ? "ADMIN_UI" : "RESEARCHER_UI"}','RESEARCH_PREPARED',$1,false,$2)`,
          [data.researchRunId, JSON.stringify({ actorId: actor.id })],
        );
      }
    }
    const run = (
      await c.query(
        "SELECT is_fixture FROM research_runs WHERE id=$1 AND status='DRAFT' FOR SHARE",
        [data.researchRunId],
      )
    ).rows[0];
    const teacher = (
      await c.query(
        "SELECT is_fixture FROM accounts WHERE id=$1 AND role='TEACHER' AND enabled AND auth_user_id IS NOT NULL FOR SHARE",
        [data.teacherAccountId],
      )
    ).rows[0];
    if (!run || !teacher || run.is_fixture !== teacher.is_fixture)
      throw new AppError("CLASS_ASSIGNMENT_INVALID", 400);
    if (
      (
        await c.query(
          "SELECT 1 FROM research_runs r WHERE r.id=$1 AND (EXISTS(SELECT 1 FROM classes x WHERE x.research_run_id=r.id) AND NOT EXISTS(SELECT 1 FROM classes x LEFT JOIN class_schedules s ON s.class_id=x.id WHERE x.research_run_id=r.id AND (s.post_closes IS NULL OR s.post_closes>clock_timestamp())))",
          [data.researchRunId],
        )
      ).rowCount
    )
      throw new AppError("ACTIVITY_EXPIRED", 409);
    const id = randomUUID();
    await c.query(
      "INSERT INTO classes(id,name,code,research_run_id,teacher_account_id,is_fixture) VALUES($1,$2,$3,$4,$5,$6)",
      [
        id,
        data.name,
        `K-${id}`,
        data.researchRunId,
        data.teacherAccountId,
        run.is_fixture,
      ],
    );
    await c.query(
      `INSERT INTO provisioning_audits(channel,action,subject_id,fixture,details) VALUES('${actor.role === "ADMIN" ? "ADMIN_UI" : "RESEARCHER_UI"}','CLASS_CREATED',$1,$2,$3)`,
      [
        id,
        run.is_fixture,
        JSON.stringify({
          actorId: actor.id,
          runId: data.researchRunId,
          teacherId: data.teacherAccountId,
        }),
      ],
    );
    return { id };
  });
}
export async function classDetail(
  db: Database,
  identity: Identity | null,
  id: string,
  page: unknown = 1,
): Promise<ClassDetail> {
  const actor = classActor(identity);
  parse(z.uuid(), id);
  const offset = (parse(pageSchema, page) - 1) * 50;
  const row = (
    await db.pool.query<ClassSummary>(
      `${summarySql} WHERE c.id=$1 AND ($2::boolean OR c.teacher_account_id=$3)`,
      [id, canManageResearch(actor.role), actor.id],
    )
  ).rows[0];
  if (!row) throw new AppError("NOT_FOUND", 404);
  const protocol = (
    await db.pool.query(
      "SELECT r.protocol_version FROM research_runs r JOIN classes c ON c.research_run_id=r.id WHERE c.id=$1",
      [id],
    )
  ).rows[0];
  const members = (
    await db.pool.query<ClassDetail["members"][number]>(
      'SELECT e.id,a.username,e.study_group AS "group" FROM enrollments e JOIN accounts a ON a.id=e.account_id WHERE e.class_id=$1 ORDER BY a.username,e.id LIMIT 51 OFFSET $2',
      [id, offset],
    )
  ).rows;
  return {
    ...row,
    experimentalOnly: approvedProtocol(protocol.protocol_version),
    membershipLocked: (await db.pool.query("SELECT flubot_membership_locked($1) AS locked", [id])).rows[0].locked,
    members: members.slice(0, 50),
    hasMore: members.length > 50,
  };
}
export async function searchStudents(
  db: Database,
  identity: Identity | null,
  id: string,
  query: unknown,
) {
  classActor(identity, true);
  parse(z.uuid(), id);
  const q = parse(
    z
      .string()
      .trim()
      .min(2)
      .max(64)
      .regex(/^[a-zA-Z0-9._-]+$/),
    query,
  ).toLowerCase();
  const classroom = (
    await db.pool.query(
      "SELECT research_run_id,is_fixture FROM classes WHERE id=$1",
      [id],
    )
  ).rows[0];
  if (!classroom) throw new AppError("NOT_FOUND", 404);
  return (
    await db.pool.query<StudentChoice>(
      `SELECT a.id,a.username,CASE WHEN e.class_id=$1 THEN 'Sudah menjadi peserta kelas ini.' WHEN e.id IS NOT NULL THEN 'Sudah berada di kelas lain pada pelaksanaan ini.' ELSE NULL END AS reason
    FROM accounts a LEFT JOIN enrollments e ON e.account_id=a.id AND e.research_run_id=$2
    WHERE a.enabled AND a.role='STUDENT' AND a.auth_user_id IS NOT NULL AND a.is_fixture=$3 AND strpos(a.username,$4)>0 ORDER BY a.username LIMIT 30`,
      [id, classroom.research_run_id, classroom.is_fixture, q],
    )
  ).rows;
}
export async function addParticipants(
  db: Database,
  identity: Identity | null,
  id: string,
  input: unknown,
) {
  const actor = classActor(identity, true);
  parse(z.uuid(), id);
  const data = parse(addParticipantsSchema, input);
  return transaction(db, async (c) => {
    await c.query("SELECT pg_advisory_xact_lock(872111)");
    const cl = (
      await c.query(
        "SELECT c.*,r.protocol_version FROM classes c JOIN research_runs r ON r.id=c.research_run_id WHERE c.id=$1 FOR SHARE OF c,r",
        [id],
      )
    ).rows[0];
    if (!cl) throw new AppError("NOT_FOUND", 404);
    if ((await c.query("SELECT flubot_membership_locked($1) AS locked", [id])).rows[0].locked)
      throw new AppError("CLASS_LOCKED", 409);
    if (!(await c.query("SELECT 1 FROM accounts WHERE id=$1 AND role='TEACHER' AND enabled AND auth_user_id IS NOT NULL", [cl.teacher_account_id])).rowCount)
      throw new AppError("CLASS_ASSIGNMENT_INVALID", 400);
    if (approvedProtocol(cl.protocol_version) && data.group !== "EXPERIMENTAL")
      throw new AppError("CLASS_GROUP_INVALID", 400);
    // Lock in stable order across classes: concurrent additions cannot race or deadlock.
    const students = (
      await c.query(
        "SELECT id,is_fixture FROM accounts WHERE id=ANY($1::uuid[]) AND enabled AND role='STUDENT' AND auth_user_id IS NOT NULL ORDER BY id FOR UPDATE",
        [data.accountIds],
      )
    ).rows;
    if (
      students.length !== data.accountIds.length ||
      students.some((s) => s.is_fixture !== cl.is_fixture)
    )
      throw new AppError("CLASS_ASSIGNMENT_INVALID", 400);
    const existing = (
      await c.query(
        "SELECT account_id,class_id FROM enrollments WHERE research_run_id=$1 AND account_id=ANY($2::uuid[])",
        [cl.research_run_id, data.accountIds],
      )
    ).rows;
    if (existing.some((e) => e.class_id !== id))
      throw new AppError("CLASS_MEMBERSHIP_CONFLICT", 409);
    const inserted = await c.query<{ id: string }>(
      `INSERT INTO enrollments(account_id,class_id,research_run_id,study_group,is_fixture)
      SELECT account_id,$2,$3,$4,$5 FROM unnest($1::uuid[]) AS account_id
      ON CONFLICT(account_id,research_run_id) DO NOTHING RETURNING id`,
      [data.accountIds, id, cl.research_run_id, data.group, cl.is_fixture],
    );
    // Also catch writers outside this service that raced the unique constraint.
    const conflicts = await c.query(
      "SELECT id FROM enrollments WHERE research_run_id=$1 AND account_id=ANY($2::uuid[]) AND class_id<>$3",
      [cl.research_run_id, data.accountIds, id],
    );
    if (conflicts.rowCount)
      throw new AppError("CLASS_MEMBERSHIP_CONFLICT", 409);
    if (inserted.rows.length)
      await c.query(
        `INSERT INTO provisioning_audits(channel,action,subject_id,fixture,details) VALUES('${actor.role === "ADMIN" ? "ADMIN_UI" : "RESEARCHER_UI"}','CLASS_PARTICIPANTS_ADDED',$1,$2,$3)`,
        [
          id,
          cl.is_fixture,
          JSON.stringify({
            actorId: actor.id,
            enrollmentIds: inserted.rows.map((r) => r.id),
          }),
        ],
      );
    return {
      added: inserted.rows.length,
      existing: data.accountIds.length - inserted.rows.length,
    };
  });
}
