import { validateConfiguration } from "../dialogue/configuration";
import type { PoolClient } from "pg";
import { configSchema, protectedStage } from "../dialogue/policy";
import type { Stage } from "../../features/learning/contracts";

export async function dialogueSetup(c: PoolClient, runId: string, version: string, questionId?: string, stage?: Stage) {
  const row = (await c.query(`SELECT dc.payload,b.index_id,i.fixture FROM research_runs r
    LEFT JOIN dialogue_configs dc ON dc.run_id=r.id LEFT JOIN run_material_indexes b ON b.run_id=r.id
    LEFT JOIN material_indexes i ON i.id=b.index_id WHERE r.id=$1`, [runId])).rows[0];
  const parsed = configSchema.safeParse(row?.payload);
  const compatible = !!row?.index_id && row.fixture === false && parsed.success && !parsed.data.fixture &&
    parsed.data.runId === runId && parsed.data.indexId === row.index_id && parsed.data.rubricVersion === version;
  if (!compatible || !parsed.success) return { ready:false, reason:"Indeks, versi naskah, rubrik dan bukti validasi dialog belum kompatibel.", config:null, missing:[] as string[] };
  let cfg;
  try { cfg = await validateConfiguration(c, parsed.data); }
  catch { return {ready:false, reason:"Konfigurasi naskah, review bahasa, cakupan pertanyaan atau dukungan sumber tidak sah; operator perlu memvalidasi ulang.", config:null, missing:[] as string[]}; }
  const chunks = (await c.query(`SELECT c.id,c.content,c.concept,c.stages FROM material_chunks c JOIN material_documents d ON d.id=c.document_id
    WHERE c.index_id=$1 AND NOT d.fixture AND d.status='PUBLISHED' AND d.purpose='MATERIAL'`, [row.index_id])).rows;
  const required = questionId ? (stage && protectedStage(stage) ? [] : [questionId]) :
    ["HYDROSTATIC", "PASCAL", "ARCHIMEDES"].map(concept => `${concept}:shared:REFLECTION:0`);
  const missing = required.filter(qid => !cfg.units.some(u => u.questionId === qid && (!stage || u.stage === stage) &&
    u.support.every(s => chunks.some(ch => ch.id === s.sourceId && ch.content.includes(s.quote) &&
      ch.stages.includes(u.stage) && qid.startsWith(ch.concept + ":")))));
  return {ready:missing.length === 0, reason:missing.length ? "Naskah bersumber untuk pertanyaan yang diperlukan belum lengkap." : "Konfigurasi dialog bersumber tersedia; kesiapan model/antrean diperiksa saat digunakan. Evaluator tetap tidak tersedia.", config:cfg, missing};
}
