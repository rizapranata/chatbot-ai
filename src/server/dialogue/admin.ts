import type { Database } from "../db/connection";
import { requireDevelopmentDatabase, type Environment } from "../../config/env";
import { verifyDatabase } from "../db/readiness";
import { configSchema, protectedStage } from "./policy";

export async function configureDialogue(
  db: Database,
  env: Environment,
  input: unknown,
) {
  requireDevelopmentDatabase(env);
  await verifyDatabase(db, env);
  const v = configSchema.parse(input);
  const binding = (
    await db.pool.query(
      "SELECT r.is_fixture,i.fixture FROM research_runs r JOIN run_material_indexes b ON b.run_id=r.id JOIN material_indexes i ON i.id=b.index_id WHERE r.id=$1 AND i.id=$2",
      [v.runId, v.indexId],
    )
  ).rows[0];
  if (
    !binding ||
    binding.is_fixture !== v.fixture ||
    binding.fixture !== v.fixture ||
    new Set(v.units.map((u) => u.id)).size !== v.units.length
  )
    throw new Error("Binding or unit mismatch");
  if (!v.fixture) {
    const learning = (
      await db.pool.query(
        "SELECT payload FROM learning_configs WHERE run_id=$1 AND NOT fixture",
        [v.runId],
      )
    ).rows[0];
    if (!learning || learning.payload.version !== v.rubricVersion)
      throw new Error("Compatible learning configuration required");
  }
  for (const u of v.units) {
    if (
      protectedStage(u.stage) ||
      (!u.questionId.endsWith(`:${u.stage}:0`) && u.stage !== "APPLICATION")
    )
      throw new Error("Stage scope required");
    for (const p of u.support) {
      const row = (
        await db.pool.query(
          "SELECT c.content,c.concept,c.stages FROM material_chunks c JOIN material_documents d ON d.id=c.document_id WHERE c.id=$1 AND c.index_id=$2 AND d.status='PUBLISHED' AND d.purpose='MATERIAL'",
          [p.sourceId, v.indexId],
        )
      ).rows[0];
      if (
        !row ||
        !row.content.includes(p.quote) ||
        !row.stages.includes(u.stage) ||
        !u.questionId.startsWith(row.concept + ":")
      )
        throw new Error("Source support not published for scope");
    }
  }
  const r = (
    await db.pool.query(
      "INSERT INTO dialogue_configs(run_id,payload) VALUES($1,$2) RETURNING id",
      [v.runId, JSON.stringify(v)],
    )
  ).rows[0];
  return r;
}
