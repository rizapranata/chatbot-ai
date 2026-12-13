import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { requireDevelopmentDatabase, type Environment } from "../../config/env";
import type { AuthEnvironment } from "../../config/auth-env";
import { usernameSchema } from "../../features/auth/contracts";
import type { Database } from "../db/connection";
import { verifyDatabase } from "../db/readiness";
import { accounts, classes, enrollments, researchRuns } from "../db/schema";
import { createAuth } from "./factory";

export const provisioningInput = z
  .object({
    fixture: z.boolean().default(true),
    username: usernameSchema,
    password: z.string().min(12).max(128),
    role: z.enum(["STUDENT", "TEACHER", "RESEARCHER"]),
    classId: z.uuid().optional(),
    group: z.enum(["EXPERIMENTAL", "CONTROL"]).optional(),
  })
  .strict();

// Trusted operator CLI only. It is deliberately not imported by any Route Handler.
export async function provisionAccount(
  database: Database,
  env: Environment,
  authEnv: AuthEnvironment,
  input: unknown,
) {
  requireDevelopmentDatabase(env);
  await verifyDatabase(database, env);
  const data = provisioningInput.parse(input);
  return database.db.transaction(async (tx) => {
    let [account] = await tx
      .select()
      .from(accounts)
      .where(eq(accounts.username, data.username));
    if (
      account &&
      (account.isFixture !== data.fixture ||
        account.role !== data.role ||
        account.authUserId)
    )
      throw new Error("Account cannot be provisioned.");
    if (!account) {
      [account] = await tx
        .insert(accounts)
        .values({
          id: randomUUID(),
          username: data.username,
          role: data.role,
          isFixture: data.fixture,
        })
        .returning();
    }
    if (data.classId) {
      if (data.role !== "STUDENT" || !data.group)
        throw new Error("Student assignment requires an explicit group.");
      const [classroom] = await tx
        .select()
        .from(classes)
        .where(eq(classes.id, data.classId));
      if (!classroom || classroom.isFixture !== data.fixture)
        throw new Error("Compatible development class required.");
      const [run] = await tx
        .select()
        .from(researchRuns)
        .where(eq(researchRuns.id, classroom.researchRunId));
      if (!run || run.isFixture !== data.fixture || run.status !== "DRAFT")
        throw new Error("Compatible draft run required.");
      const [enrollment] = await tx
        .select()
        .from(enrollments)
        .where(
          and(
            eq(enrollments.accountId, account.id),
            eq(enrollments.researchRunId, classroom.researchRunId),
          ),
        );
      if (
        enrollment &&
        (enrollment.classId !== data.classId ||
          enrollment.group !== data.group ||
          enrollment.isFixture !== data.fixture)
      )
        throw new Error("Existing assignment cannot be overwritten.");
      if (!enrollment)
        await tx
          .insert(enrollments)
          .values({
            accountId: account.id,
            classId: classroom.id,
            researchRunId: classroom.researchRunId,
            group: data.group,
            isFixture: data.fixture,
          });
    }
    if (data.role === "STUDENT") {
      const enrolled = await tx
        .select({ id: enrollments.id })
        .from(enrollments)
        .where(eq(enrollments.accountId, account.id));
      if (!enrolled.length)
        throw new Error("Student class assignment is required.");
    }
    const auth = createAuth(tx, authEnv, true);
    const created = await auth.api.signUpEmail({
      body: {
        name: account.username,
        username: account.username,
        email: `${account.id}@accounts.flubot.invalid`,
        password: data.password,
      },
    });
    await tx
      .update(accounts)
      .set({ authUserId: created.user.id })
      .where(eq(accounts.id, account.id));
    return { id: account.id, username: account.username, role: account.role };
  });
}
