import { canManageResearch } from "../../features/auth/capabilities";
import { readFile } from "node:fs/promises";
import type { Pool, PoolClient } from "pg";
import type { Database } from "../db/connection";
import { requireDevelopmentDatabase, type Environment } from "../../config/env";
import { verifyDatabase } from "../db/readiness";
import {
  importMaterial,
  publishMaterial,
  buildIndex,
  bindIndex,
} from "./admin";
import { privateFile } from "./storage";
import { extractPdf } from "./extract";
import { OllamaEmbedder, type Embedder, type EmbeddingSpec } from "./ollama";
import { MaterialFailure, type FailureCode } from "./management-contracts";
import { checkBinding } from "./management";
const WORKER_LOCK = 70418011;
type Provider = Embedder & { describe(model: string): Promise<EmbeddingSpec> };
// All pipeline SQL uses the same connection that owns the session lock. A lost
// connection cannot commit stale work. Process death releases the lock; the next
// worker resumes RUNNING first and reconciles already committed immutable artifacts.
function onConnection(db: Database, c: PoolClient): Database {
  return {
    ...db,
    pool: {
      query: c.query.bind(c),
      connect: async () => ({ query: c.query.bind(c), release: () => {} }),
    } as unknown as Pool,
  };
}

export async function processMaterialJob(
  db: Database,
  env: Environment,
  provider: Provider = new OllamaEmbedder(),
) {
  requireDevelopmentDatabase(env);
  await verifyDatabase(db, env);
  const c = await db.pool.connect();
  let locked = false;
  try {
    locked = (
      await c.query("SELECT pg_try_advisory_lock($1) AS locked", [WORKER_LOCK])
    ).rows[0].locked;
    if (!locked) return false;
    const j = (
      await c.query(
        "SELECT * FROM material_jobs WHERE status IN ('RUNNING','QUEUED') ORDER BY (status='RUNNING') DESC,created_at,id LIMIT 1",
      )
    ).rows[0];
    if (!j) return false;
    const scoped = onConnection(db, c);
    await c.query(
      "UPDATE material_jobs SET status='RUNNING',attempts=attempts+1,error_code=NULL,started_at=clock_timestamp(),finished_at=NULL WHERE id=$1",
      [j.id],
    );
    try {
      const actor = (
        await c.query(
          "SELECT id,role FROM accounts WHERE id=$1 AND enabled=true",
          [j.actor_id],
        )
      ).rows[0];
      if (!actor || !canManageResearch(actor.role)) throw new MaterialFailure("ACTOR_DISABLED");
      let result: unknown;
      if (j.kind === "EXTRACT") {
        const d = (
          await c.query("SELECT * FROM material_drafts WHERE id=$1", [
            j.payload.draftId,
          ])
        ).rows[0];
        if (d.status === "DRAFT") {
          result = { draftId: d.id };
        } else {
          let pages;
          try {
            pages = await extractPdf(
              await readFile(await privateFile(`${d.checksum}.pdf`)),
            );
          } catch {
            throw new MaterialFailure("EXTRACTION_FAILED");
          }
          await c.query(
            "UPDATE material_drafts SET pages=$2,status='DRAFT' WHERE id=$1 AND status IN ('EXTRACTING','EXTRACTION_FAILED')",
            [d.id, JSON.stringify(pages)],
          );
          result = { draftId: d.id };
        }
      } else if (j.kind === "PUBLISH") {
        const d = (
          await c.query("SELECT * FROM material_drafts WHERE id=$1", [
            j.payload.draftId,
          ])
        ).rows[0];
        const marker = `${actor.role === "ADMIN" ? "admin" : "researcher"}:${j.actor_id}:draft:${d.id}`;
        let doc = (
          await c.query(
            "SELECT id,status,imported_by,checksum FROM material_documents WHERE code=$1 AND version=$2",
            [d.code, d.version],
          )
        ).rows[0];
        if (doc && (doc.imported_by !== marker || doc.checksum !== d.checksum))
          throw new MaterialFailure("VERSION_CONFLICT");
        if (!doc)
          doc = await importMaterial(scoped, env, {
            path: await privateFile(`${d.checksum}.pdf`),
            code: d.code,
            version: d.version,
            title: d.title,
            purpose: d.purpose,
            fixture: false,
            importedBy: marker,
            pageMap: d.page_map,
          });
        if (doc.status !== "PUBLISHED")
          await publishMaterial(scoped, env, {
            ...d.review,
            documentId: doc.id,
          });
        await c.query(
          "UPDATE material_drafts SET document_id=$2,status='PUBLISHED' WHERE id=$1",
          [d.id, doc.id],
        );
        result = { documentId: doc.id };
      } else if (j.kind === "INDEX") {
        // A deterministic server-owned version gives crash recovery an unambiguous artifact.
        const code = `web-${j.id}`;
        let index = (
          await c.query(
            "SELECT id,manifest FROM material_indexes WHERE code=$1 AND version=1",
            [code],
          )
        ).rows[0];
        if (j.payload.runId) await checkBinding(c, j.payload.runId, index?.id);
        if (!index) {
          try {
            const spec =
              j.payload.resolvedSpec ??
              (await provider.describe(j.payload.model));
            if (!j.payload.resolvedSpec)
              await c.query(
                "UPDATE material_jobs SET payload=payload || $2::jsonb WHERE id=$1",
                [j.id, JSON.stringify({ resolvedSpec: spec })],
              );
            const built = await buildIndex(
              scoped,
              env,
              {
                code,
                version: 1,
                documentIds: j.payload.documentIds,
                fixture: false,
                ...spec,
              },
              provider,
            );
            index = { id: built.indexId };
          } catch {
            throw new MaterialFailure("EMBEDDING_FAILED");
          }
        }
        if (j.payload.runId)
          await bindOnce(scoped, env, c, j.payload.runId, index.id);
        result = {
          indexId: index.id,
          ...(j.payload.runId ? { runId: j.payload.runId } : {}),
        };
      } else {
        await bindOnce(scoped, env, c, j.payload.runId, j.payload.indexId);
        result = { runId: j.payload.runId, indexId: j.payload.indexId };
      }
      await c.query(
        "UPDATE material_jobs SET status='SUCCEEDED',result=$2,finished_at=clock_timestamp() WHERE id=$1",
        [j.id, JSON.stringify(result)],
      );
    } catch (error) {
      const code: FailureCode =
        error instanceof MaterialFailure ? error.code : "PROCESSING_FAILED";
      await c.query(
        "UPDATE material_jobs SET status='FAILED',error_code=$2,finished_at=clock_timestamp() WHERE id=$1",
        [j.id, code],
      );
      if (j.kind === "EXTRACT")
        await c.query(
          "UPDATE material_drafts SET status='EXTRACTION_FAILED' WHERE id=$1 AND status='EXTRACTING'",
          [j.payload.draftId],
        );
    }
    return true;
  } finally {
    if (locked)
      await c
        .query("SELECT pg_advisory_unlock($1)", [WORKER_LOCK])
        .catch(() => {});
    c.release();
  }
}

async function bindOnce(
  db: Database,
  env: Environment,
  c: PoolClient,
  runId: string,
  indexId: string,
) {
  await checkBinding(c, runId, indexId);
  const bound = await c.query(
    "SELECT run_id FROM run_material_indexes WHERE run_id=$1 AND index_id=$2",
    [runId, indexId],
  );
  if (!bound.rowCount) await bindIndex(db, env, runId, indexId);
}
