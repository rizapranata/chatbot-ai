import { writeFile, lstat } from "node:fs/promises";
import path from "node:path";
import type { Database } from "../db/connection";
import { verifyDatabase } from "../db/readiness";
import { requireDevelopmentDatabase, type Environment } from "../../config/env";
import { transaction } from "../assessment/service";
import {
  importSchema,
  reviewSchema,
  indexSchema,
  type ExtractedPage,
  type PageMap,
} from "./contracts";
import { storePdf, storageRoot, escapeHtml } from "./storage";
import { extractPdf, chunks } from "./extract";
import { OllamaEmbedder, validateVectors, type Embedder } from "./ollama";

async function guard(db: Database, env: Environment) {
  requireDevelopmentDatabase(env);
  await verifyDatabase(db, env);
}
export async function importMaterial(
  db: Database,
  env: Environment,
  input: unknown,
) {
  await guard(db, env);
  const v = importSchema.parse(input),
    stored = await storePdf(v.path);
  let pages: ExtractedPage[] = [],
    failure = false;
  try {
    pages = await extractPdf(stored.bytes);
  } catch {
    failure = true;
  }
  const validMap =
    v.pageMap.every((m) => m.page <= pages.length) &&
    new Set(v.pageMap.map((m) => m.page)).size === v.pageMap.length;
  const status = failure || !validMap ? "EXTRACTION_FAILED" : "NEEDS_REVIEW";
  const metadata = {
    pageMap: v.pageMap,
    parser: "pdfjs-dist@5.4.624",
    issues: failure
      ? ["EXTRACTION_FAILED"]
      : !validMap
        ? ["INVALID_PAGE_MAP"]
        : [],
    sourceBytes: stored.bytes.length,
  };
  const r = await db.pool.query(
    "INSERT INTO material_documents(code,version,title,checksum,fixture,purpose,status,metadata,pages,imported_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id,status",
    [
      v.code,
      v.version,
      v.title,
      stored.checksum,
      v.fixture,
      v.purpose,
      status,
      JSON.stringify(metadata),
      JSON.stringify(pages),
      v.importedBy,
    ],
  );
  return r.rows[0];
}

export async function previewMaterial(
  db: Database,
  env: Environment,
  id: string,
) {
  await guard(db, env);
  if (!/^[a-f0-9-]{36}$/.test(id)) throw new Error("Invalid document");
  const d = (
    await db.pool.query("SELECT * FROM material_documents WHERE id=$1", [id])
  ).rows[0];
  if (!d) throw new Error("Document missing");
  const html = `<!doctype html><html lang="id"><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'"><title>Preview ekstraksi privat</title><style>body{font:16px system-ui;max-width:960px;margin:30px auto;padding:20px}pre{white-space:pre-wrap;border:1px solid #ccc;padding:20px}section{page-break-after:always}</style><h1>${escapeHtml(d.title)}</h1><p>${escapeHtml(d.status)} — preview teks bukan validasi rumus. Bandingkan semua halaman dengan PDF privat ${escapeHtml(d.checksum)}.pdf.</p>${(d.pages as ExtractedPage[]).map((p) => `<section><h2>Halaman ${p.page}</h2><p>${escapeHtml(p.warnings.join(", "))}</p><pre>${escapeHtml(p.text)}</pre></section>`).join("")}</html>`;
  const dest = path.join(await storageRoot(), `preview-${id}.html`);
  try {
    if ((await lstat(dest)).isSymbolicLink())
      throw new Error("Symlink forbidden");
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e;
  }
  await writeFile(dest, html, { mode: 0o600 });
  return { preview: dest, status: d.status };
}

export async function publishMaterial(
  db: Database,
  env: Environment,
  input: unknown,
) {
  await guard(db, env);
  const v = reviewSchema.parse(input);
  return transaction(db, async (c) => {
    const d = (
      await c.query("SELECT * FROM material_documents WHERE id=$1 FOR UPDATE", [
        v.documentId,
      ])
    ).rows[0];
    if (!d || d.status !== "NEEDS_REVIEW" || d.purpose !== "MATERIAL")
      throw new Error("Not publishable");
    const pages = d.pages as ExtractedPage[];
    if (
      !pages.length ||
      pages.some(
        (p) =>
          p.warnings.includes("EMPTY_OR_SCANNED") ||
          p.warnings.includes("BROKEN_GLYPHS"),
      ) ||
      v.reviewedPages.length !== pages.length ||
      new Set(v.reviewedPages).size !== pages.length ||
      pages.some((p) => !v.reviewedPages.includes(p.page))
    )
      throw new Error("Every source page needs valid extraction and review");
    await c.query(
      "UPDATE material_documents SET status='PUBLISHED',review=$2,published_at=clock_timestamp() WHERE id=$1",
      [
        v.documentId,
        JSON.stringify({ ...v, reviewedAt: new Date().toISOString() }),
      ],
    );
    return { id: v.documentId, status: "PUBLISHED" };
  });
}

export async function buildIndex(
  db: Database,
  env: Environment,
  input: unknown,
  embedder: Embedder = new OllamaEmbedder(),
) {
  await guard(db, env);
  const v = indexSchema.parse(input);
  if (new Set(v.documentIds).size !== v.documentIds.length)
    throw new Error("Duplicate documents");
  const docs = (
    await db.pool.query(
      "SELECT * FROM material_documents WHERE id=ANY($1::uuid[])",
      [v.documentIds],
    )
  ).rows;
  if (
    docs.length !== v.documentIds.length ||
    docs.some(
      (d) =>
        d.status !== "PUBLISHED" ||
        d.purpose !== "MATERIAL" ||
        d.fixture !== v.fixture,
    )
  )
    throw new Error("Published matching material required");
  const pending: {
    documentId: string;
    page: number;
    ordinal: number;
    content: string;
    concept: string;
    stages: string[];
  }[] = [];
  for (const d of docs)
    for (const m of d.metadata.pageMap as PageMap) {
      const page = (d.pages as ExtractedPage[]).find((p) => p.page === m.page)!;
      chunks(page.text).forEach((content, ordinal) =>
        pending.push({
          documentId: d.id,
          page: m.page,
          ordinal,
          content,
          concept: m.concept,
          stages: m.stages,
        }),
      );
    }

  if (!pending.length || pending.length > 10000) throw new Error("Chunk limit");
  const vectors: number[][] = [];
  for (let offset = 0; offset < pending.length; offset += 8) {
    const batch = pending.slice(offset, offset + 8);
    vectors.push(
      ...validateVectors(
        await embedder.embed(
          batch.map((p) => p.content),
          v,
        ),
        batch.length,
        v.dimensions,
      ),
    );
  }

  return transaction(db, async (c) => {
    const manifest = {
      documentIds: v.documentIds,
      chunker: "chars-900-overlap-120-v1",
      chunks: pending.length,
      minSimilarity: 0.5,
    };
    const id = (
      await c.query(
        "INSERT INTO material_indexes(code,version,model,digest,dimensions,fixture,manifest) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id",
        [
          v.code,
          v.version,
          v.model,
          v.digest,
          v.dimensions,
          v.fixture,
          JSON.stringify(manifest),
        ],
      )
    ).rows[0].id;
    for (let i = 0; i < pending.length; i++) {
      const p = pending[i];
      await c.query(
        "INSERT INTO material_chunks(index_id,document_id,page,ordinal,content,concept,stages,embedding) VALUES($1,$2,$3,$4,$5,$6,$7,$8::vector)",
        [
          id,
          p.documentId,
          p.page,
          p.ordinal,
          p.content,
          p.concept,
          JSON.stringify(p.stages),
          JSON.stringify(vectors[i]),
        ],
      );
    }
    return { indexId: id, chunks: pending.length };
  });
}

export async function bindIndex(
  db: Database,
  env: Environment,
  runId: string,
  indexId: string,
) {
  await guard(db, env);
  const r = await db.pool.query(
    "INSERT INTO run_material_indexes(run_id,index_id) SELECT r.id,i.id FROM research_runs r CROSS JOIN material_indexes i WHERE r.id=$1 AND i.id=$2 AND r.is_fixture=i.fixture RETURNING run_id",
    [runId, indexId],
  );
  if (!r.rowCount) throw new Error("Run/index mismatch");
  return { runId, indexId };
}
