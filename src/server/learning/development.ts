import { z } from "zod";
import type { Database } from "../db/connection";
import { requireDevelopmentDatabase, type Environment } from "../../config/env";
import { verifyDatabase } from "../db/readiness";
import { transaction } from "../assessment/service";

const code = z.string().trim().min(1).max(100);
export const developmentClassSchema = z
  .object({
    runCode: code,
    classCode: code,
    teacherAccountId: z.uuid(),
    fixture: z.literal(false),
  })
  .strict();

// Operator-only provisioning. Never converts existing fixture records or activates a run.
export async function provisionDevelopmentClass(
  db: Database,
  env: Environment,
  input: unknown,
) {
  requireDevelopmentDatabase(env);
  await verifyDatabase(db, env);
  const v = developmentClassSchema.parse(input);
  return transaction(db, async (c) => {
    await c.query("SELECT pg_advisory_xact_lock(872110)");
    const teacher = (
      await c.query(
        "SELECT id FROM accounts WHERE id=$1 AND role='TEACHER' AND enabled AND NOT is_fixture",
        [v.teacherAccountId],
      )
    ).rows[0];
    if (!teacher) throw new Error("Non-fixture teacher required");
    await c.query(
      "INSERT INTO research_runs(code,is_fixture) VALUES($1,false) ON CONFLICT(code) DO NOTHING",
      [v.runCode],
    );
    const run = (
      await c.query("SELECT * FROM research_runs WHERE code=$1", [v.runCode])
    ).rows[0];
    if (run.is_fixture || run.status !== "DRAFT")
      throw new Error("Compatible draft run required");
    await c.query(
      "INSERT INTO classes(research_run_id,code,teacher_account_id,is_fixture) VALUES($1,$2,$3,false) ON CONFLICT(research_run_id,code) DO NOTHING",
      [run.id, v.classCode, v.teacherAccountId],
    );
    const cl = (
      await c.query(
        "SELECT * FROM classes WHERE research_run_id=$1 AND code=$2",
        [run.id, v.classCode],
      )
    ).rows[0];
    if (cl.is_fixture || cl.teacher_account_id !== v.teacherAccountId)
      throw new Error("Existing class cannot be overwritten");
    return {
      runId: run.id as string,
      classId: cl.id as string,
      status: "DRAFT",
    };
  });
}
