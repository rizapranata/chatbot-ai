import type { Database } from "../db/connection";
import { requireDevelopmentDatabase, type Environment } from "../../config/env";
import { verifyDatabase } from "../db/readiness";
import { transaction } from "../assessment/service";
import {
  validateConfiguration,
  DialogueConfigurationError,
} from "./configuration";
import { z } from "zod";

export async function configureDialogue(
  db: Database,
  env: Environment,
  input: unknown,
  preview = false,
) {
  requireDevelopmentDatabase(env);
  await verifyDatabase(db, env);
  return transaction(db, async (c) => {
    // Serialize operator imports; payload and bindings remain immutable.
    await c.query("SELECT pg_advisory_xact_lock(872109)");
    const v = await validateConfiguration(c, input);
    const existing = (
      await c.query(
        "SELECT id,payload=$2::jsonb AS identical FROM dialogue_configs WHERE run_id=$1",
        [v.runId, JSON.stringify(v)],
      )
    ).rows[0];
    if (existing && !existing.identical)
      throw new DialogueConfigurationError(
        "Konfigurasi run sudah dikunci dengan isi berbeda; gunakan run baru.",
      );
    if (preview)
      return {
        mode: "SCRIPT_PREVIEW",
        persisted: false,
        modelCalled: false,
        retrievalPerformed: false,
        config: v,
      };
    if (existing) return { id: existing.id };
    return (
      await c.query(
        "INSERT INTO dialogue_configs(run_id,payload) VALUES($1,$2) RETURNING id",
        [v.runId, JSON.stringify(v)],
      )
    ).rows[0];
  });
}

// Trusted operator CLI only: exposes private source text, never a student DTO.
export async function inspectDialogueSources(
  db: Database,
  env: Environment,
  input: unknown,
) {
  requireDevelopmentDatabase(env);
  await verifyDatabase(db, env);
  const { runId } = z.object({ runId: z.uuid() }).strict().parse(input);
  return transaction(db, async (c) => {
    const row = (
      await c.query(
        `SELECT b.index_id,l.payload FROM research_runs r
      JOIN run_material_indexes b ON b.run_id=r.id JOIN material_indexes i ON i.id=b.index_id
      JOIN learning_configs l ON l.run_id=r.id
      WHERE r.id=$1 AND r.status='DRAFT' AND NOT r.is_fixture AND NOT i.fixture AND NOT l.fixture`,
        [runId],
      )
    ).rows[0];
    if (!row)
      throw new DialogueConfigurationError(
        "Paket non-fixture dan indeks terikat pada run DRAFT wajib tersedia.",
      );
    const sources = (
      await c.query(
        `SELECT c.id AS "sourceId",c.content,c.concept,c.stages,c.page,d.title,d.version
      FROM material_chunks c JOIN material_documents d ON d.id=c.document_id WHERE c.index_id=$1
      AND NOT d.fixture AND d.status='PUBLISHED' AND d.purpose='MATERIAL' ORDER BY d.id,c.page,c.id`,
        [row.index_id],
      )
    ).rows;
    return {
      mode: "SOURCE_CATALOG",
      retrievalPerformed: false,
      modelCalled: false,
      runId,
      indexId: row.index_id,
      rubricVersion: row.payload.version,
      prompts: row.payload.prompts,
      sources,
    };
  });
}
