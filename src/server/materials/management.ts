import { canManageResearch } from "../../features/auth/capabilities";
import { createHash } from "node:crypto";
import { z } from "zod";
import type { PoolClient } from "pg";
import type { Database } from "../db/connection";
import type { Environment } from "../../config/env";
import { requireDevelopmentDatabase } from "../../config/env";
import { requireIdentity, type Identity } from "../auth/identity";
import { verifyDatabase } from "../db/readiness";
import { transaction } from "../assessment/service";
import { AppError } from "../http/errors";
import {
  draftSchema,
  operationSchema,
  uploadSchema,
  MaterialFailure,
  validatePublication,
} from "./management-contracts";
import type { ExtractedPage } from "./contracts";

export const hash = (value: unknown) =>
  createHash("sha256").update(JSON.stringify(value)).digest("hex");
export async function researcher(
  db: Database,
  env: Environment,
  identity: Identity | null,
) {
  const actor = requireIdentity(identity);
  if (!canManageResearch(actor.role)) throw new AppError("FORBIDDEN", 403);
  // This release adds authoring in DEVELOPMENT; it does not activate research.
  if (env.APP_MODE !== "DEVELOPMENT") throw new AppError("FORBIDDEN", 403);
  requireDevelopmentDatabase(env);
  await verifyDatabase(db, env);
  return actor;
}

export async function enqueue(
  c: PoolClient,
  actorId: string,
  commandId: string,
  kind: string,
  payload: unknown,
) {
  const digest = hash({ kind, payload });
  await c.query(
    `INSERT INTO material_jobs(actor_id,command_id,request_hash,kind,payload) VALUES($1,$2,$3,$4,$5) ON CONFLICT(actor_id,command_id) DO NOTHING`,
    [actorId, commandId, digest, kind, JSON.stringify(payload)],
  );
  const row = (
    await c.query(
      "SELECT id,request_hash FROM material_jobs WHERE actor_id=$1 AND command_id=$2",
      [actorId, commandId],
    )
  ).rows[0];
  if (row.request_hash !== digest) throw new AppError("REVISION_CONFLICT", 409);
  return { jobId: row.id as string };
}

export async function createDraft(
  db: Database,
  actor: Identity,
  commandId: string,
  input: unknown,
  checksum: string,
) {
  const meta = uploadSchema.safeParse(input);
  if (!meta.success || !z.uuid().safeParse(commandId).success)
    throw new AppError("INVALID_INPUT", 400);
  const v = meta.data,
    digest = hash({ meta: v, checksum });
  return transaction(db, async (c) => {
    await c.query("SELECT pg_advisory_xact_lock(70418010)");
    const prior = (
      await c.query(
        "SELECT id,request_hash FROM material_drafts WHERE actor_id=$1 AND command_id=$2",
        [actor.id, commandId],
      )
    ).rows[0];
    if (prior) {
      if (prior.request_hash !== digest)
        throw new AppError("REVISION_CONFLICT", 409);
      return {
        draftId: prior.id,
        ...(await enqueue(c, actor.id, commandId, "EXTRACT", {
          draftId: prior.id,
        })),
      };
    }
    const exists = await c.query(
      "SELECT id FROM material_documents WHERE code=$1 AND version=$2 UNION ALL SELECT id FROM material_drafts WHERE code=$1 AND version=$2",
      [v.code, v.version],
    );
    if (exists.rowCount) throw new MaterialFailure("VERSION_CONFLICT");
    const row = (
      await c.query(
        `INSERT INTO material_drafts(actor_id,command_id,request_hash,code,version,title,purpose,checksum) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
        [
          actor.id,
          commandId,
          digest,
          v.code,
          v.version,
          v.title,
          v.purpose,
          checksum,
        ],
      )
    ).rows[0];
    return {
      draftId: row.id,
      ...(await enqueue(c, actor.id, commandId, "EXTRACT", {
        draftId: row.id,
      })),
    };
  });
}

export async function updateDraft(
  db: Database,
  actor: Identity,
  input: unknown,
) {
  const parsed = draftSchema.safeParse(input);
  if (!parsed.success) throw new AppError("INVALID_INPUT", 400);
  const v = parsed.data;
  return transaction(db, async (c) => {
    const d = (
      await c.query("SELECT * FROM material_drafts WHERE id=$1 FOR UPDATE", [
        v.id,
      ])
    ).rows[0];
    if (!d) throw new AppError("NOT_FOUND", 404);
    if (d.status !== "DRAFT" || d.revision !== v.revision)
      throw new AppError("REVISION_CONFLICT", 409);
    if (d.purpose !== "MATERIAL") throw new AppError("FORBIDDEN", 403);
    if (
      v.pageMap &&
      (new Set(v.pageMap.map((m) => m.page)).size !== v.pageMap.length ||
        v.pageMap.some((m) => m.page > d.pages.length))
    )
      throw new AppError("INVALID_INPUT", 400);
    if (
      v.review &&
      (new Set(v.review.reviewedPages).size !== v.review.reviewedPages.length ||
        v.review.reviewedPages.some((p) => p > d.pages.length))
    )
      throw new AppError("INVALID_INPUT", 400);
    // A mapping edit invalidates previous approval unless a new review is submitted with it.
    const review = v.review
      ? { ...v.review, reviewedBy: actor.id }
      : v.pageMap
        ? null
        : d.review;
    const row = (
      await c.query(
        "UPDATE material_drafts SET page_map=$2,review=$3,revision=revision+1 WHERE id=$1 RETURNING id,revision,status",
        [v.id, JSON.stringify(v.pageMap ?? d.page_map), JSON.stringify(review)],
      )
    ).rows[0];
    return row;
  });
}

export async function checkBinding(
  c: Pick<PoolClient, "query">,
  runId: string,
  indexId?: string,
) {
  const run = (
    await c.query("SELECT is_fixture,status FROM research_runs WHERE id=$1", [
      runId,
    ])
  ).rows[0];
  if (!run) throw new MaterialFailure("RUN_NOT_FOUND", 404);
  if (run.is_fixture) throw new MaterialFailure("FIXTURE_MISMATCH");
  if (run.status !== "DRAFT") throw new MaterialFailure("RUN_NOT_DRAFT");
  const old = (
    await c.query("SELECT index_id FROM run_material_indexes WHERE run_id=$1", [
      runId,
    ])
  ).rows[0];
  if (old && old.index_id !== indexId)
    throw new MaterialFailure("RUN_ALREADY_BOUND");
}

export async function operation(db: Database, actor: Identity, input: unknown) {
  const parsed = operationSchema.safeParse(input);
  if (!parsed.success) throw new AppError("INVALID_INPUT", 400);
  const v = parsed.data;
  return transaction(db, async (c) => {
    await c.query("SELECT pg_advisory_xact_lock(70418010)");
    if (v.action === "retry") {
      const j = (
        await c.query(
          "SELECT id,status FROM material_jobs WHERE id=$1 AND actor_id=$2 FOR UPDATE",
          [v.jobId, actor.id],
        )
      ).rows[0];
      if (!j) throw new AppError("NOT_FOUND", 404);
      if (j.status === "FAILED")
        await c.query(
          "UPDATE material_jobs SET status='QUEUED',error_code=NULL,finished_at=NULL WHERE id=$1",
          [j.id],
        );
      return { jobId: j.id };
    }
    const payload =
      v.action === "publish"
        ? { draftId: v.draftId, revision: v.revision }
        : v.action === "index"
          ? {
              documentIds: [...v.documentIds].sort(),
              model: v.model,
              ...(v.runId ? { runId: v.runId } : {}),
            }
          : { indexId: v.indexId, runId: v.runId };
    const kind = v.action.toUpperCase();
    const prior = (
      await c.query(
        "SELECT id,request_hash FROM material_jobs WHERE actor_id=$1 AND command_id=$2",
        [actor.id, v.commandId],
      )
    ).rows[0];
    if (prior) {
      if (prior.request_hash !== hash({ kind, payload }))
        throw new AppError("REVISION_CONFLICT", 409);
      return { jobId: prior.id };
    }
    if (v.action === "publish") {
      const d = (
        await c.query("SELECT * FROM material_drafts WHERE id=$1 FOR UPDATE", [
          v.draftId,
        ])
      ).rows[0];
      if (!d) throw new AppError("NOT_FOUND", 404);
      if (d.status !== "DRAFT" || d.revision !== v.revision)
        throw new AppError("REVISION_CONFLICT", 409);
      if (d.purpose !== "MATERIAL")
        throw new MaterialFailure("MATERIAL_NOT_PUBLISHED");
      validatePublication(d.pages as ExtractedPage[], d.page_map, {
        ...d.review,
        documentId: d.id,
      });
      await c.query(
        "UPDATE material_drafts SET status='PUBLISHING' WHERE id=$1",
        [d.id],
      );
    } else if (v.action === "index") {
      if (new Set(v.documentIds).size !== v.documentIds.length)
        throw new AppError("INVALID_INPUT", 400);
      const docs = (
        await c.query(
          "SELECT id FROM material_documents WHERE id=ANY($1::uuid[]) AND status='PUBLISHED' AND purpose='MATERIAL' AND fixture=false",
          [v.documentIds],
        )
      ).rows;
      if (docs.length !== v.documentIds.length)
        throw new MaterialFailure("MATERIAL_NOT_PUBLISHED");
      if (v.runId) await checkBinding(c, v.runId);
    } else {
      const index = (
        await c.query("SELECT fixture FROM material_indexes WHERE id=$1", [
          v.indexId,
        ])
      ).rows[0];
      if (!index) throw new AppError("NOT_FOUND", 404);
      if (index.fixture) throw new MaterialFailure("FIXTURE_MISMATCH");
      await checkBinding(c, v.runId, v.indexId);
    }
    return enqueue(c, actor.id, v.commandId, kind, payload);
  });
}
