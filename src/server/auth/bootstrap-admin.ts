import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { z } from "zod";
import {
  getAuthEnvironment,
  type AuthEnvironment,
} from "../../config/auth-env";
import type { Environment } from "../../config/env";
import { usernameSchema } from "../../features/auth/contracts";
import type { Database } from "../db/connection";
import { accounts, provisioningAudits } from "../db/schema";
import { verifyDatabase } from "../db/readiness";
import { createAuth } from "./factory";

const inputSchema = z
  .object({
    name: z.string().trim().min(1).max(200),
    username: usernameSchema,
    password: z.string().min(12).max(128),
  })
  .strict();

// Trusted operator only; never mount this function in a route or Server Action.
// Unlike development provisioning, this supports a migrated target environment.
export async function bootstrapAdmin(
  database: Database,
  env: Environment,
  authEnv: AuthEnvironment,
  input: unknown,
) {
  const parsed = inputSchema.safeParse(input);
  if (!parsed.success) throw new Error("Invalid bootstrap input.");
  const validatedAuth = getAuthEnvironment({
    ...authEnv,
    APP_MODE: env.APP_MODE,
  });
  await verifyDatabase(database, env);
  return database.db.transaction(async (tx) => {
    // Also serializes with legacy account provisioning; a failed attempt leaves no receipt.
    await tx.execute(sql`SELECT pg_advisory_xact_lock(872110)`);
    const prior = await tx.execute(sql`SELECT 1 FROM accounts WHERE role='ADMIN'
      UNION ALL SELECT 1 FROM provisioning_audits WHERE action='ADMIN_BOOTSTRAPPED' LIMIT 1`);
    if (prior.rows.length)
      throw new Error("Admin bootstrap is already closed.");
    const id = randomUUID();
    const auth = createAuth(tx, validatedAuth, true);
    const created = await auth.api.signUpEmail({
      body: {
        name: parsed.data.name,
        username: parsed.data.username,
        email: `${id}@accounts.flubot.invalid`,
        password: parsed.data.password,
      },
    });
    await tx.insert(accounts).values({
      id,
      username: parsed.data.username,
      authUserId: created.user.id,
      role: "ADMIN",
      enabled: true,
      isFixture: false,
    });
    await tx.insert(provisioningAudits).values({
      channel: "OPERATOR_CLI",
      action: "ADMIN_BOOTSTRAPPED",
      subjectId: id,
      fixture: false,
      details: { actor: "TRUSTED_OPERATOR", mode: env.APP_MODE },
    });
    return { id, role: "ADMIN" as const };
  });
}
