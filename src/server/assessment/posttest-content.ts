import { createHash } from "node:crypto";
import { z } from "zod";
import { concepts } from "../../features/assessment/contracts";
import { instrumentSchema } from "./instrument";
import { requireDevelopmentDatabase, type Environment } from "../../config/env";
import type { Database } from "../db/connection";
import type { PoolClient } from "pg";
import { verifyDatabase } from "../db/readiness";
const text = z.string().trim().min(1).max(10000);
// Material text must be an exact published PDF excerpt, separately reviewed for its use here.
const excerpt = z.object({ sourceId: z.uuid(), text }).strict();
const itemSchema = instrumentSchema.shape.items.element;
export const posttestContentSchema = z
  .object({
    runId: z.uuid(),
    instrumentId: z.uuid(),
    version: text,
    fixture: z.boolean(),
    validation: z
      .object({
        expertApproval: text,
        approvedAt: z.iso.datetime({ offset: true }),
        evidenceReference: text,
      })
      .strict(),
    discussions: z
      .array(z.object({ itemId: text, explanation: excerpt }).strict())
      .max(15),
    reinforcement: z
      .array(z.object({ concept: z.enum(concepts), content: excerpt }).strict())
      .max(3),
    alternatives: z
      .array(
        z
          .object({
            concept: z.enum(concepts),
            phenomenon: excerpt,
            activity: excerpt,
            durationSeconds: z.number().int().positive().max(86400),
            items: z.array(itemSchema).length(2),
          })
          .strict(),
      )
      .max(3),
  })
  .strict()
  .superRefine((v, ctx) => {
    const fail = (message: string) => ctx.addIssue({ code: "custom", message });
    for (const list of [
      v.alternatives.map((a) => a.concept),
      v.reinforcement.map((a) => a.concept),
      v.discussions.map((a) => a.itemId),
    ])
      if (new Set(list).size !== list.length) fail("Duplicate scope");
    for (const a of v.alternatives) {
      if (new Set(a.items.map((i) => i.id)).size !== 2)
        fail("Unique item IDs required");
      for (const i of a.items) {
        if (i.concept !== a.concept || i.referencesItemId)
          fail("Invalid concept/reference");
        for (const options of [i.answers, i.reasons])
          if (new Set(options.map((o) => o.id)).size !== options.length)
            fail("Duplicate options");
        if (
          !i.answers.some((o) => o.id === i.key.answer) ||
          !i.reasons.some((o) => o.id === i.key.reason)
        )
          fail("Missing key option");
      }
    }
  });

export type PosttestContent = z.infer<typeof posttestContentSchema>;
export async function sourcesAvailable(
  c: Pick<PoolClient, "query">,
  p: PosttestContent,
) {
  const excerpts = [
    ...p.discussions.map((d) => d.explanation),
    ...p.reinforcement.map((r) => r.content),
    ...p.alternatives.flatMap((a) => [a.phenomenon, a.activity]),
  ];
  for (const e of excerpts) {
    const row = (
      await c.query(
        `SELECT ch.content,ch.concept FROM material_chunks ch JOIN run_material_indexes b ON b.index_id=ch.index_id JOIN material_documents d ON d.id=ch.document_id WHERE b.run_id=$1 AND ch.id=$2 AND d.status='PUBLISHED' AND d.purpose='MATERIAL' AND d.fixture=$3`,
        [p.runId, e.sourceId, p.fixture],
      )
    ).rows[0];
    if (!row || !row.content.includes(e.text)) return false;
    const concept =
      p.alternatives.find((a) => a.phenomenon === e || a.activity === e)
        ?.concept ?? p.reinforcement.find((r) => r.content === e)?.concept;
    if (concept && row.concept !== concept) return false;
  }
  return true;
}

export async function importPosttestContent(
  db: Database,
  env: Environment,
  input: unknown,
) {
  requireDevelopmentDatabase(env);
  await verifyDatabase(db, env);
  const p = posttestContentSchema.parse(input);
  const row = (
    await db.pool.query(
      `SELECT i.payload,r.is_fixture FROM instrument_versions i JOIN assessment_configs cfg ON cfg.instrument_id=i.id AND cfg.phase='POST' JOIN research_runs r ON r.id=cfg.run_id WHERE r.id=$1 AND i.id=$2`,
      [p.runId, p.instrumentId],
    )
  ).rows[0];
  if (
    !row ||
    !row.is_fixture ||
    p.fixture !== row.payload.fixture ||
    (!p.fixture && row.payload.status !== "VALIDATED")
  )
    throw new Error("Validated instrument and matching mode required");
  if (
    p.discussions.some(
      (d) => !row.payload.items.some((i: { id: string }) => i.id === d.itemId),
    ) ||
    p.alternatives.some((a) =>
      a.items.some((i) =>
        row.payload.items.some(
          (j: { prompt: string }) => j.prompt === i.prompt,
        ),
      ),
    )
  )
    throw new Error("Invalid discussion or non-alternative item");
  if (!(await sourcesAvailable(db.pool, p)))
    throw new Error("Published bound PDF sources required");
  const checksum = createHash("sha256").update(JSON.stringify(p)).digest("hex");
  const saved = (
    await db.pool.query(
      "INSERT INTO posttest_packages(run_id,instrument_id,version,payload,checksum) VALUES($1,$2,$3,$4,$5) ON CONFLICT(run_id) DO NOTHING RETURNING id",
      [p.runId, p.instrumentId, p.version, JSON.stringify(p), checksum],
    )
  ).rows[0];
  if (saved) return saved;
  const existing = (
    await db.pool.query(
      "SELECT id,checksum FROM posttest_packages WHERE run_id=$1",
      [p.runId],
    )
  ).rows[0];
  if (existing?.checksum !== checksum)
    throw new Error("Package binding immutable; use a new development run");
  return { id: existing.id };
}
