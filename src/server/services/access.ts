import { eq } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "../db/connection";
import { accounts } from "../db/schema";
import { requireIdentity, type Identity } from "../auth/identity";
import { requireAccountScope, requireClassScope } from "../policies/scope";
import { AppError } from "../http/errors";

export async function readScopedClass(
  database: Database,
  identity: Identity | null,
  id: string,
) {
  const actor = requireIdentity(identity);
  if (!z.uuid().safeParse(id).success) throw new AppError("NOT_FOUND", 404);
  const row = await requireClassScope(database, actor, id);
  return { id: row.id, code: row.code, researchRunId: row.researchRunId };
}

export async function readScopedAccount(
  database: Database,
  identity: Identity | null,
  id: string,
) {
  const actor = requireIdentity(identity);
  if (!z.uuid().safeParse(id).success) throw new AppError("NOT_FOUND", 404);
  await requireAccountScope(database, actor, id);
  // Teachers monitor pseudonymous enrollment codes, never account identity links.
  if (actor.role === "TEACHER" && actor.id !== id)
    throw new AppError("NOT_FOUND", 404);
  const [row] = await database.db
    .select({
      id: accounts.id,
      username: accounts.username,
      role: accounts.role,
    })
    .from(accounts)
    .where(eq(accounts.id, id));
  if (!row) throw new AppError("NOT_FOUND", 404);
  return row;
}
