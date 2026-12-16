import { z } from "zod";
import type { Database } from "../db/connection";
import { requireDevelopmentDatabase, type Environment } from "../../config/env";
import { verifyDatabase } from "../db/readiness";
import { transaction } from "../assessment/service";
import { RESEARCH_PROTOCOL } from "../research/protocol";

const code = z.string().trim().min(1).max(100);
export const developmentClassSchema = z
  .object({
    runCode: code,
    classCode: code,
    teacherAccountId: z.uuid(),
    fixture: z.literal(false),
    protocolVersion: z.literal(RESEARCH_PROTOCOL).optional(),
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
        `SELECT a.id FROM accounts a WHERE a.id=$1 AND a.role='TEACHER' AND a.enabled AND NOT a.is_fixture
         AND EXISTS (SELECT 1 FROM auth_credential cr WHERE cr.user_id=a.auth_user_id AND cr.provider_id='credential' AND cr.password IS NOT NULL) FOR SHARE`,
        [v.teacherAccountId],
      )
    ).rows[0];
    if (!teacher) throw new Error("Active provisioned non-fixture teacher required");
    const newRun = await c.query(
      "INSERT INTO research_runs(code,is_fixture,protocol_version) VALUES($1,false,$2) ON CONFLICT(code) DO NOTHING RETURNING id",
      [v.runCode, v.protocolVersion ?? null],
    );
    const run = (
      await c.query("SELECT * FROM research_runs WHERE code=$1", [v.runCode])
    ).rows[0];
    if (run.is_fixture || run.status !== "DRAFT" || run.protocol_version !== (v.protocolVersion ?? null))
      throw new Error("Compatible draft run required");
    const newClass = await c.query(
      "INSERT INTO classes(research_run_id,code,teacher_account_id,is_fixture) VALUES($1,$2,$3,false) ON CONFLICT(research_run_id,code) DO NOTHING RETURNING id",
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
    if (newRun.rowCount) await c.query(
      "INSERT INTO provisioning_audits(action,subject_id,fixture,details) VALUES('RUN_CREATED',$1,false,'{}')", [run.id]);
    if (newClass.rowCount) await c.query(
      "INSERT INTO provisioning_audits(action,subject_id,fixture,details) VALUES('CLASS_CREATED',$1,false,$2)",
      [cl.id, JSON.stringify({ runId: run.id, teacherAccountId: v.teacherAccountId })]);
    return {
      runId: run.id as string,
      classId: cl.id as string,
      status: "DRAFT",
    };
  });
}
