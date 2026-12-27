import { canManageResearch } from "../../features/auth/capabilities";
import type { Database } from "../db/connection";
import type { Environment } from "../../config/env";
import { verifyDatabase } from "../db/readiness";
import { requireIdentity, type Identity } from "../auth/identity";
import { AppError } from "../http/errors";
import { searchSchema } from "./contracts";
import { OllamaEmbedder, validateVectors, type Embedder } from "./ollama";
import { transaction } from "../assessment/service";
import { learningDialogueContext } from "../learning/service";

export async function searchMaterials(
  db: Database,
  env: Environment,
  identity: Identity | null,
  input: unknown,
  embedder: Embedder = new OllamaEmbedder(),
) {
  const actor = requireIdentity(identity),
    v = searchSchema.parse(input);
  await verifyDatabase(db, env);
  const run = (
    await db.pool.query("SELECT * FROM research_runs WHERE id=$1", [v.runId])
  ).rows[0];
  if (!run) throw new AppError("NOT_FOUND", 404);
  if (
    env.APP_MODE === "RESEARCH" &&
    (run.is_fixture || run.status !== "ACTIVE")
  )
    throw new AppError("FORBIDDEN", 403);
  if (actor.role === "TEACHER") {
    if (
      !(
        await db.pool.query(
          "SELECT 1 FROM classes WHERE research_run_id=$1 AND teacher_account_id=$2",
          [v.runId, actor.id],
        )
      ).rowCount
    )
      throw new AppError("FORBIDDEN", 403);
  } else if (actor.role === "STUDENT") {
    const rows = await db.pool.query(
      "SELECT s.id,s.state,s.plan FROM enrollments e JOIN learning_sessions s ON s.enrollment_id=e.id WHERE e.research_run_id=$1 AND e.account_id=$2",
      [v.runId, actor.id],
    );
    const row = rows.rows[0];
    if (
      !row ||
      row.state.stage !== v.stage ||
      row.plan[row.state.conceptIndex].concept !== v.concept
    )
      throw new AppError("FORBIDDEN", 403);
    // Retrieval must not reveal conceptual correction during initial elicitation.
    if (
      !["ANALYSIS", "CONCLUSION", "REFLECTION", "APPLICATION"].includes(v.stage)
    )
      throw new AppError("FORBIDDEN", 403);
    const ctx = await transaction(db, (c) =>
      learningDialogueContext(c, env, actor, row.id),
    );
    if (
      !ctx.writable ||
      ctx.runId !== v.runId ||
      ctx.concept !== v.concept ||
      ctx.row.state.stage !== v.stage
    )
      throw new AppError("FORBIDDEN", 403);
  }

  if (actor.role !== "STUDENT" && actor.role !== "TEACHER" && !canManageResearch(actor.role))
    throw new AppError("FORBIDDEN", 403);

  const index = (
    await db.pool.query(
      "SELECT i.* FROM run_material_indexes b JOIN material_indexes i ON i.id=b.index_id WHERE b.run_id=$1 AND i.fixture=$2",
      [v.runId, run.is_fixture],
    )
  ).rows[0];

  const audit = async (status: string, results: unknown) => {
    await db.pool.query(
      "INSERT INTO material_search_audits(run_id,actor_id,index_id,query,status,results) VALUES($1,$2,$3,$4,$5,$6)",
      [
        v.runId,
        actor.id,
        index?.id ?? null,
        v.query,
        status,
        JSON.stringify({
          concept: v.concept,
          stage: v.stage,
          model: index?.model,
          digest: index?.digest,
          dimensions: index?.dimensions,
          hits: results,
        }),
      ],
    );
  };

  if (!index) {
    await audit("NO_CORPUS", []);
    return { status: "NO_CORPUS", hits: [] };
  }
  try {
    const vector = validateVectors(
      await embedder.embed([v.query], index),
      1,
      index.dimensions,
    )[0];
    // Exact filtered pgvector search avoids ANN post-filter recall loss; no unscoped search.
    const r = await db.pool.query(
      `SELECT c.id,c.page,c.content,d.id AS document_id,d.title,d.version,1-(c.embedding <=> $1::vector) AS score
   FROM material_chunks c JOIN material_documents d ON d.id=c.document_id
   WHERE c.index_id=$2 AND c.concept=$3 AND c.stages @> $4::jsonb AND d.status='PUBLISHED' AND d.purpose='MATERIAL' AND d.fixture=$5
   AND 1-(c.embedding <=> $1::vector)>=$6 ORDER BY c.embedding <=> $1::vector,c.id LIMIT 5`,
      [
        JSON.stringify(vector),
        index.id,
        v.concept,
        JSON.stringify([v.stage]),
        index.fixture,
        index.manifest.minSimilarity,
      ],
    );
    const hits = r.rows.map((x) => ({
      chunkId: x.id,
      documentId: x.document_id,
      title: x.title,
      version: x.version,
      page: x.page,
      text: x.content,
      score: Number(x.score),
    }));
    await audit(
      hits.length ? "FOUND" : "NO_MATCH",
      hits.map(({ text, ...rest }) => {
        void text;
        return rest;
      }),
    );
    return {
      status: hits.length ? "FOUND" : "NO_MATCH",
      indexId: index.id,
      hits,
    };
  } catch {
    await audit("RETRIEVAL_FAILED", []);
    throw new AppError("SERVICE_UNAVAILABLE", 503);
  }
}
