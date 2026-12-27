import { canManageResearch } from "../../features/auth/capabilities";
import { and, eq } from "drizzle-orm";
import type { Database } from "../db/connection";
import { classes, enrollments } from "../db/schema";
import type { Identity } from "../auth/identity";
import { AppError } from "../http/errors";

export async function requireClassScope(database: Database, actor: Identity, classId: string) {
  const [classroom] = await database.db.select().from(classes).where(eq(classes.id, classId));
  if (!classroom) throw new AppError("NOT_FOUND", 404);
  if (canManageResearch(actor.role) || (actor.role === "TEACHER" && classroom.teacherAccountId === actor.id)) return classroom;
  if (actor.role === "STUDENT") {
    const [member] = await database.db.select({ id: enrollments.id }).from(enrollments)
      .where(and(eq(enrollments.classId, classId), eq(enrollments.accountId, actor.id)));
    if (member) return classroom;
  }
  // Conceal whether an out-of-scope object exists.
  throw new AppError("NOT_FOUND", 404);
}
export async function requireAccountScope(database: Database, actor: Identity, accountId: string) {
  if (actor.id === accountId || canManageResearch(actor.role)) return;
  if (actor.role === "TEACHER") {
    const [member] = await database.db.select({ id: enrollments.id }).from(enrollments)
      .innerJoin(classes, eq(classes.id, enrollments.classId))
      .where(and(eq(enrollments.accountId, accountId), eq(classes.teacherAccountId, actor.id)));
    if (member) return;
  }
  throw new AppError("NOT_FOUND", 404);
}
