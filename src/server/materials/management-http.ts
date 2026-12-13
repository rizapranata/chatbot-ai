import { readFile } from "node:fs/promises";
import { z } from "zod";
import type { Database } from "../db/connection";
import type { Environment } from "../../config/env";
import type { Identity } from "../auth/identity";
import { AppError } from "../http/errors";
import { responseRoute } from "../http/route";
import { readJson } from "../http/json";
import { researcher, createDraft, updateDraft, operation } from "./management";
import {
  uploadSchema,
  MaterialFailure,
  failureMessages,
  type FailureCode,
} from "./management-contracts";
import { receivePdf } from "./upload";
import { privateFile } from "./storage";
import { OllamaEmbedder } from "./ollama";
import { runBindingReason } from "../../features/materials/run-binding";

export function managementHttp(
  db: Database,
  env: Environment,
  origin: string,
  identify: (h: Headers) => Promise<Identity | null>,
) {
  return responseRoute(async (request) => {
    try {
      const actor = await researcher(db, env, await identify(request.headers));
      if (request.method !== "GET" && request.headers.get("origin") !== origin)
        throw new AppError("FORBIDDEN", 403);
      const url = new URL(request.url),
        resource = url.searchParams.get("resource") ?? "documents";
      if (request.method === "POST" && resource === "upload") {
        const commandId = request.headers.get("Idempotency-Key") ?? "";
        let meta: unknown;
        try {
          const raw = request.headers.get("X-Material-Metadata") ?? "";
          if (raw.length > 4096) throw new Error();
          meta = JSON.parse(raw);
        } catch {
          throw new AppError("INVALID_INPUT", 400);
        }
        if (
          !uploadSchema.safeParse(meta).success ||
          !z.uuid().safeParse(commandId).success
        )
          throw new AppError("INVALID_INPUT", 400);
        const stored = await receivePdf(request);
        return Response.json(
          {
            data: await createDraft(
              db,
              actor,
              commandId,
              meta,
              stored.checksum,
            ),
          },
          { status: 202 },
        );
      }
      if (request.method === "PATCH" && resource === "drafts")
        return Response.json({
          data: await updateDraft(
            db,
            actor,
            await readJson(request, 256 * 1024),
          ),
        });
      if (request.method === "POST" && resource === "jobs")
        return Response.json(
          {
            data: await operation(
              db,
              actor,
              await readJson(request, 256 * 1024),
            ),
          },
          { status: 202 },
        );
      if (request.method !== "GET") throw new AppError("INVALID_INPUT", 400);
      const id = url.searchParams.get("id");
      if (id && !z.uuid().safeParse(id).success)
        throw new AppError("INVALID_INPUT", 400);
      const offset = Number(url.searchParams.get("offset") ?? 0),
        page = Number(url.searchParams.get("page") ?? 1);
      if (
        !Number.isSafeInteger(offset) ||
        offset < 0 ||
        !Number.isSafeInteger(page) ||
        page < 1 ||
        page > 500
      )
        throw new AppError("INVALID_INPUT", 400);
      if (resource === "models") {
        try {
          return Response.json({ data: await new OllamaEmbedder().models() });
        } catch {
          throw new MaterialFailure("EMBEDDING_FAILED", 503);
        }
      }
      if (resource === "pdf") {
        if (!id) throw new AppError("INVALID_INPUT", 400);
        const draft = url.searchParams.get("draft") === "true";
        const row = (
          await db.pool.query(
            draft
              ? "SELECT checksum,purpose FROM material_drafts WHERE id=$1"
              : "SELECT checksum,purpose FROM material_documents WHERE id=$1",
            [id],
          )
        ).rows[0];
        if (!row) throw new AppError("NOT_FOUND", 404);
        if (row.purpose !== "MATERIAL") throw new AppError("FORBIDDEN", 403);
        const bytes = await readFile(await privateFile(`${row.checksum}.pdf`));
        return new Response(bytes, {
          headers: {
            "Content-Type": "application/pdf",
            "Content-Disposition": 'inline; filename="material.pdf"',
            "X-Content-Type-Options": "nosniff",
            "Content-Security-Policy":
              "sandbox; default-src 'none'; frame-ancestors 'self'",
          },
        });
      }
      let rows;
      if (resource === "documents" || resource === "drafts") {
        const drafts = resource === "drafts";
        // SQL fragments are server constants; user input only occupies parameters.
        const table = drafts ? "material_drafts" : "material_documents";
        const fields = drafts
          ? "id,code,version,title,purpose,status,revision,document_id,created_at"
          : "id,code,version,title,purpose,status,fixture,created_at,published_at";
        if (id) {
          rows = (
            await db.pool.query(
              `SELECT ${fields},jsonb_array_length(pages) AS page_count,
      CASE WHEN purpose='MATERIAL' THEN pages->($2::int-1) ELSE NULL END AS page,
      CASE WHEN purpose='MATERIAL' THEN ${drafts ? "page_map" : "metadata->'pageMap'"} ELSE NULL END AS page_map,
      CASE WHEN purpose='MATERIAL' THEN review ELSE NULL END AS review FROM ${table} WHERE id=$1`,
              [id, page],
            )
          ).rows;
          if (!rows.length) throw new AppError("NOT_FOUND", 404);
        } else
          rows = (
            await db.pool.query(
              `SELECT ${fields},jsonb_array_length(pages) AS page_count FROM ${table} ORDER BY created_at DESC,id LIMIT 100 OFFSET $1`,
              [offset],
            )
          ).rows;
      } else if (resource === "jobs") {
        rows = (
          await db.pool.query(
            `SELECT id,actor_id,kind,status,attempts,error_code,result,payload,created_at,started_at,finished_at FROM material_jobs ${id ? "WHERE id=$1" : ""} ORDER BY created_at DESC,id LIMIT 100 OFFSET ${id ? "0" : "$1"}`,
            [id ?? offset],
          )
        ).rows;
        if (id && !rows.length) throw new AppError("NOT_FOUND", 404);
        rows = rows.map(({ actor_id, payload, ...j }) => ({
          ...j,
          can_retry: actor_id === actor.id,
          subject: payload.draftId ?? payload.model ?? payload.runId,
          error_message: j.error_code
            ? (failureMessages[j.error_code as FailureCode] ??
              failureMessages.PROCESSING_FAILED)
            : null,
        }));
      } else if (resource === "indexes") {
        rows = (
          await db.pool.query(
            "SELECT id,code,version,model,digest,dimensions,fixture,manifest,created_at FROM material_indexes ORDER BY created_at DESC,id LIMIT 100 OFFSET $1",
            [offset],
          )
        ).rows;
      } else if (resource === "runs") {
        rows = (
          await db.pool.query(
            `SELECT r.id,r.code,r.status,r.is_fixture,i.index_id,
     coalesce((SELECT jsonb_agg(jsonb_build_object('id',c.id,'code',c.code) ORDER BY c.code) FROM classes c WHERE c.research_run_id=r.id),'[]') AS classes
     FROM research_runs r LEFT JOIN run_material_indexes i ON i.run_id=r.id ORDER BY r.code LIMIT 100 OFFSET $1`,
            [offset],
          )
        ).rows;
        rows = rows.map((r) => ({
          ...r,
          binding_reason: runBindingReason(r),
          can_bind: runBindingReason(r) === null,
        }));
      } else throw new AppError("INVALID_INPUT", 400);
      return Response.json({ data: rows });
    } catch (error) {
      if (error instanceof MaterialFailure)
        return Response.json(
          { error: { code: error.code, message: error.message } },
          { status: error.status },
        );
      throw error;
    }
  });
}
