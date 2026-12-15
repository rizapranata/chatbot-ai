import type { PoolClient } from "pg";
import { configSchema, protectedStage, type DialogueConfig } from "./policy";
import { packageSchema, type LearningPackage } from "../learning/plan";

export class DialogueConfigurationError extends Error {}
const reject = (message: string): never => {
  throw new DialogueConfigurationError(message);
};

// IDs follow the learning machine, including shared, MSC targets and the LK core.
export function questionMatchesPackage(
  u: DialogueConfig["units"][number],
  p: LearningPackage,
) {
  if (protectedStage(u.stage) || !p.prompts?.[u.questionId]) return false;
  return ["HYDROSTATIC", "PASCAL", "ARCHIMEDES"].some((concept) => {
    const scopes = [
      concept + "-core",
      ...p.targets.filter((t) => t.concept === concept).map((t) => t.id),
    ];
    if (u.stage === "REFLECTION")
      return u.questionId === `${concept}:shared:REFLECTION:0`;
    if (u.stage === "APPLICATION")
      return ["shared", ...scopes].some((scope) =>
        Array.from(
          { length: p.applicationCount },
          (_, i) => `${concept}:${scope}:APPLICATION:${i}`,
        ).includes(u.questionId),
      );
    return scopes.some(
      (scope) => u.questionId === `${concept}:${scope}:${u.stage}:0`,
    );
  });
}

export async function validateConfiguration(c: PoolClient, input: unknown) {
  const parsed = configSchema.safeParse(input);
  if (!parsed.success) {
    const fields = [
      ...new Set(
        parsed.error.issues.map((i) => String(i.path[0] ?? "struktur")),
      ),
    ];
    reject(
      `Konfigurasi tidak sah pada field: ${fields.join(", ")}. Periksa format, nilai wajib, review bahasa Indonesia dan keunikan unit.`,
    );
  }
  const v = parsed.data!;
  const binding = (
    await c.query(
      `SELECT r.status,r.is_fixture,i.fixture FROM research_runs r
    JOIN run_material_indexes b ON b.run_id=r.id JOIN material_indexes i ON i.id=b.index_id
    WHERE r.id=$1 AND i.id=$2`,
      [v.runId, v.indexId],
    )
  ).rows[0];
  if (
    !binding ||
    binding.status !== "DRAFT" ||
    binding.is_fixture !== v.fixture ||
    binding.fixture !== v.fixture
  )
    reject(
      "Run DRAFT dan indeks terikat dengan provenance yang sama wajib tersedia.",
    );
  if (!v.fixture) {
    const row = (
      await c.query(
        "SELECT payload FROM learning_configs WHERE run_id=$1 AND NOT fixture",
        [v.runId],
      )
    ).rows[0];
    const p = packageSchema.safeParse(row?.payload);
    if (!p.success || p.data.fixture || p.data.version !== v.rubricVersion)
      reject(
        "Versi rubrik harus sama dengan paket pembelajaran non-fixture yang sah.",
      );
    if (v.units.some((u) => !questionMatchesPackage(u, p.data!)))
      reject(
        "questionId, tahap atau target unit tidak sesuai prompt dan cakupan paket pembelajaran.",
      );
  }
  const chunks = (
    await c.query(
      `SELECT c.id,c.content,c.concept,c.stages FROM material_chunks c
    JOIN material_documents d ON d.id=c.document_id WHERE c.index_id=$1
    AND d.fixture=$2 AND d.status='PUBLISHED' AND d.purpose='MATERIAL'`,
      [v.indexId, v.fixture],
    )
  ).rows;
  for (const u of v.units) {
    if (
      protectedStage(u.stage) ||
      (!u.questionId.endsWith(`:${u.stage}:0`) && u.stage !== "APPLICATION")
    )
      reject(
        "Tahap unit tidak mengizinkan koreksi konsep atau questionId tidak sesuai tahap.",
      );
    if (
      u.support.some(
        (s) =>
          !s.quote.trim() ||
          !chunks.some(
            (ch) =>
              ch.id === s.sourceId &&
              ch.content.includes(s.quote) &&
              ch.stages.includes(u.stage) &&
              u.questionId.startsWith(ch.concept + ":"),
          ),
      )
    )
      reject(
        "Kutipan harus persis terdapat dalam chunk indeks terikat, terbit sebagai MATERIAL, dan sesuai tahap/subkonsep.",
      );
  }
  return v;
}
