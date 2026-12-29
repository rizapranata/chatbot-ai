import { eq } from "drizzle-orm";
import type { Environment } from "../../config/env";
import type { Role } from "../../features/auth/contracts";
import { roleSchema } from "../../features/auth/contracts";
import type { Database } from "../db/connection";
import { verifyDatabase } from "../db/readiness";
import { accounts } from "../db/schema";
import { AppError } from "../http/errors";
import type { AuthInstance } from "./factory";

export type Identity = {
  id: string;
  username: string;
  role: Role;
  expiresAt: string;
  sessionId?: string;
};
export async function resolveIdentity(
  database: Database,
  auth: AuthInstance,
  env: Environment,
  headers: Headers,
): Promise<Identity | null> {
  await verifyDatabase(database, env);
  const safeHeaders = new Headers();
  if (headers.get("cookie")) safeHeaders.set("cookie", headers.get("cookie")!);
  const session = await auth.api.getSession({
    headers: safeHeaders,
    query: { disableCookieCache: true },
  });
  if (!session) return null;
  const [account] = await database.db
    .select()
    .from(accounts)
    .where(eq(accounts.authUserId, session.user.id));
  if (
    !account ||
    !roleSchema.safeParse(account.role).success ||
    !account.enabled ||
    (env.APP_MODE === "RESEARCH" && account.isFixture)
  )
    return null;
  return {
    id: account.id,
    username: account.username,
    role: account.role,
    sessionId: session.session.id,
    expiresAt: session.session.expiresAt.toISOString(),
  };
}
export function requireIdentity(identity: Identity | null): Identity {
  if (!identity) throw new AppError("AUTHENTICATION_REQUIRED", 401);
  return identity;
}
