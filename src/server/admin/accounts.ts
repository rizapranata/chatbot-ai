import { randomUUID } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { hashPassword } from "better-auth/crypto";
import { z } from "zod";
import { usernameSchema } from "../../features/auth/contracts";
import { requireIdentity, type Identity } from "../auth/identity";
import type { Database } from "../db/connection";
import {
  accounts,
  authUser,
  authCredential,
  authSession,
  enrollments,
  provisioningAudits,
} from "../db/schema";
import { AppError } from "../http/errors";
import { approvedProtocol, researchProtocol } from "../research/protocol";

type Tx = Parameters<Parameters<Database["db"]["transaction"]>[0]>[0];
const passwordSchema = z.string().min(12).max(128);
const profile = {
  name: z.string().trim().min(1).max(200),
  username: usernameSchema,
  password: passwordSchema,
};
const registration = z.discriminatedUnion("role", [
  z.object({ ...profile, role: z.literal("TEACHER") }).strict(),
  z
    .object({ ...profile, role: z.literal("STUDENT"), classId: z.uuid() })
    .strict(),
]);
const mutation = z.discriminatedUnion("action", [
  z.object({ action: z.literal("disable") }).strict(),
  z
    .object({ action: z.literal("reset-password"), password: passwordSchema })
    .strict(),
]);
function parse<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) throw new AppError("INVALID_INPUT", 400);
  return result.data;
}
export function accountAdmin(identity: Identity | null) {
  const actor = requireIdentity(identity);
  if (actor.role !== "ADMIN") throw new AppError("FORBIDDEN", 403);
  return actor;
}
async function activeAdmin(tx: Tx, actor: Identity) {
  const rows = await tx.execute(
    sql`SELECT id FROM accounts WHERE id=${actor.id} AND role='ADMIN' AND enabled FOR SHARE`,
  );
  if (!rows.rows.length) throw new AppError("FORBIDDEN", 403);
}
function audit(
  tx: Tx,
  actor: Identity,
  action: string,
  id: string,
  fixture = false,
) {
  return tx
    .insert(provisioningAudits)
    .values({
      channel: "ADMIN_UI",
      action,
      subjectId: id,
      fixture,
      details: { actorId: actor.id },
    });
}
async function studentClass(tx: Tx, classId: string) {
  const result =
    await tx.execute(sql`SELECT c.research_run_id, r.protocol_version
    FROM classes c JOIN research_runs r ON r.id=c.research_run_id
    JOIN accounts t ON t.id=c.teacher_account_id
    WHERE c.id=${classId} AND NOT c.is_fixture AND NOT r.is_fixture AND r.status='DRAFT'
      AND t.role='TEACHER' AND t.enabled AND NOT t.is_fixture
      AND EXISTS(SELECT 1 FROM auth_credential cr WHERE cr.user_id=t.auth_user_id AND cr.provider_id='credential' AND cr.password IS NOT NULL)
    FOR SHARE OF c,r,t`);
  const cl = result.rows[0];
  if (!cl) throw new AppError("CLASS_ASSIGNMENT_INVALID", 400);
  if (!approvedProtocol(cl.protocol_version))
    throw new AppError("CLASS_GROUP_INVALID", 400);
  const locked = await tx.execute(
    sql`SELECT 1 WHERE flubot_membership_locked(${classId}::uuid)`,
  );
  if (locked.rows.length) throw new AppError("CLASS_LOCKED", 409);
  return String(cl.research_run_id);
}
export async function registerAccount(
  db: Database,
  identity: Identity | null,
  input: unknown,
) {
  const actor = accountAdmin(identity),
    data = parse(registration, input);
  const password = await hashPassword(data.password);
  return db.db.transaction(async (tx) => {
    await activeAdmin(tx, actor);
    await tx.execute(sql`SELECT pg_advisory_xact_lock(872110)`);
    await tx.execute(sql`SELECT pg_advisory_xact_lock(872111)`);
    const duplicate =
      await tx.execute(sql`SELECT 1 FROM accounts WHERE username=${data.username}
      UNION ALL SELECT 1 FROM auth_user WHERE username=${data.username}`);
    if (duplicate.rows.length) throw new AppError("USERNAME_CONFLICT", 409);
    const runId =
      data.role === "STUDENT" ? await studentClass(tx, data.classId) : null;
    const id = randomUUID(),
      userId = randomUUID();
    await tx
      .insert(authUser)
      .values({
        id: userId,
        name: data.name,
        username: data.username,
        displayUsername: data.username,
        email: `${id}@accounts.flubot.invalid`,
      });
    await tx
      .insert(authCredential)
      .values({
        id: randomUUID(),
        accountId: userId,
        userId,
        providerId: "credential",
        password,
      });
    await tx
      .insert(accounts)
      .values({
        id,
        authUserId: userId,
        username: data.username,
        role: data.role,
        isFixture: false,
      });
    if (data.role === "STUDENT" && runId) {
      await tx
        .insert(enrollments)
        .values({
          accountId: id,
          classId: data.classId,
          researchRunId: runId,
          group: researchProtocol.studyGroup,
          isFixture: false,
        });
    }
    await audit(tx, actor, "ACCOUNT_REGISTERED", id);
    return { id };
  });
}
const safeColumns = sql`a.id,a.username,u.name,a.role,a.enabled,a.is_fixture AS fixture,a.created_at AS "createdAt"`;
export async function listAccounts(
  db: Database,
  identity: Identity | null,
  input: unknown,
) {
  accountAdmin(identity);
  const data = parse(
    z
      .object({
        q: z.string().trim().max(200).default(""),
        role: z.enum(["TEACHER", "STUDENT"]).optional(),
        page: z.coerce.number().int().min(1).max(100000).default(1),
      })
      .strict(),
    input,
  );
  const result = await db.db
    .execute(sql`SELECT ${safeColumns} FROM accounts a LEFT JOIN auth_user u ON u.id=a.auth_user_id
    WHERE a.role IN ('STUDENT','TEACHER') AND (${data.role ?? null}::text IS NULL OR a.role::text=${data.role ?? null}) AND (strpos(a.username,${data.q.toLowerCase()})>0 OR strpos(lower(u.name),${data.q.toLowerCase()})>0)
    ORDER BY a.username,a.id LIMIT 21 OFFSET ${(data.page - 1) * 20}`);
  return {
    accounts: result.rows.slice(0, 20),
    hasMore: result.rows.length > 20,
    page: data.page,
  };
}
export async function accountDetail(
  db: Database,
  identity: Identity | null,
  id: string,
) {
  accountAdmin(identity);
  parse(z.uuid(), id);
  const result = await db.db
    .execute(sql`SELECT ${safeColumns} FROM accounts a LEFT JOIN auth_user u ON u.id=a.auth_user_id
    WHERE a.id=${id} AND a.role IN ('STUDENT','TEACHER')`);
  if (!result.rows[0]) throw new AppError("NOT_FOUND", 404);
  return result.rows[0];
}
export async function manageAccount(
  db: Database,
  identity: Identity | null,
  id: string,
  input: unknown,
) {
  const actor = accountAdmin(identity);
  parse(z.uuid(), id);
  const data = parse(mutation, input);
  const password =
    data.action === "reset-password" ? await hashPassword(data.password) : null;
  return db.db.transaction(async (tx) => {
    await activeAdmin(tx, actor);
    const [target] = await tx
      .select()
      .from(accounts)
      .where(eq(accounts.id, id))
      .for("update");
    if (!target || !["STUDENT", "TEACHER"].includes(target.role))
      throw new AppError("NOT_FOUND", 404);
    // Same lock as HTTP login: an old-password login cannot publish a session after reset.
    await tx.execute(
      sql`SELECT pg_advisory_xact_lock(hashtextextended(${`account-login:${target.username}`},0))`,
    );
    if (data.action === "disable")
      await tx
        .update(accounts)
        .set({ enabled: false })
        .where(eq(accounts.id, id));
    else {
      if (!target.enabled || !target.authUserId)
        throw new AppError("CLASS_ASSIGNMENT_INVALID", 400);
      const changed = await tx
        .update(authCredential)
        .set({ password, updatedAt: new Date() })
        .where(
          and(
            eq(authCredential.userId, target.authUserId),
            eq(authCredential.providerId, "credential"),
          ),
        )
        .returning({ id: authCredential.id });
      if (changed.length !== 1)
        throw new AppError("CLASS_ASSIGNMENT_INVALID", 400);
    }
    if (target.authUserId)
      await tx
        .delete(authSession)
        .where(eq(authSession.userId, target.authUserId));
    await audit(
      tx,
      actor,
      data.action === "disable" ? "ACCOUNT_DISABLED" : "ACCOUNT_PASSWORD_RESET",
      id,
      target.isFixture,
    );
    return { id };
  });
}

export async function registrationOptions(
  db: Database,
  identity: Identity | null,
) {
  accountAdmin(identity);
  const choices = await db.db
    .execute(sql`SELECT c.id,COALESCE(c.name,c.code) AS name,
    COALESCE(u.name,t.username) AS teacher,(SELECT count(*)::int FROM enrollments WHERE class_id=c.id) AS participants
    FROM classes c JOIN research_runs r ON r.id=c.research_run_id JOIN accounts t ON t.id=c.teacher_account_id
    LEFT JOIN auth_user u ON u.id=t.auth_user_id
    WHERE NOT c.is_fixture AND NOT r.is_fixture AND r.status='DRAFT' AND r.protocol_version=${researchProtocol.version}
      AND t.role='TEACHER' AND t.enabled AND NOT t.is_fixture
      AND EXISTS(SELECT 1 FROM auth_credential WHERE user_id=t.auth_user_id AND provider_id='credential' AND password IS NOT NULL)
      AND NOT flubot_membership_locked(c.id) ORDER BY c.created_at DESC,c.id`);
  const teachers = await db.db
    .execute(sql`SELECT 1 FROM accounts t WHERE t.role='TEACHER' AND t.enabled AND NOT t.is_fixture
    AND EXISTS(SELECT 1 FROM auth_credential WHERE user_id=t.auth_user_id AND provider_id='credential' AND password IS NOT NULL) LIMIT 1`);
  return { classes: choices.rows, hasTeacher: !!teachers.rows.length };
}
