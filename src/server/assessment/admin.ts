import {
  compatiblePair,
  consecutiveSourceItems,
  orderedWindows,
} from "../run-readiness/policy";
import { z } from "zod";
import type { Database } from "../db/connection";
import { requireDevelopmentDatabase, type Environment } from "../../config/env";
import { verifyDatabase } from "../db/readiness";
import { checksum, instrumentSchema, isOwnerDraft } from "./instrument";
import { phaseSchema } from "../../features/assessment/contracts";
import { approvedProtocol, researchProtocol } from "../research/protocol";

export async function importInstrument(
  db: Database,
  env: Environment,
  input: unknown,
) {
  requireDevelopmentDatabase(env);
  await verifyDatabase(db, env);
  const pack = instrumentSchema.parse(input);
  const digest = checksum(pack);
  const result = await db.pool.query(
    `INSERT INTO instrument_versions(code,version,status,fixture,payload,checksum) VALUES($1,$2,$3,$4,$5::jsonb,$6) ON CONFLICT(code,version) DO NOTHING RETURNING id`,
    [
      pack.code,
      pack.version,
      pack.status,
      pack.fixture,
      JSON.stringify(pack),
      digest,
    ],
  );
  if (result.rows[0]) return result.rows[0].id as string;
  const old = await db.pool.query(
    "SELECT id,checksum FROM instrument_versions WHERE code=$1 AND version=$2",
    [pack.code, pack.version],
  );
  if (old.rows[0]?.checksum !== digest)
    throw new Error("Version already exists with different content.");
  return old.rows[0].id as string;
}

export const configSchema = z
  .object({
    runId: z.uuid(),
    phase: phaseSchema,
    instrumentId: z.uuid(),
    allowOwnerDraft: z.boolean().default(false),
    durationSeconds: z.number().int().positive().max(86400),
    opensAt: z.iso.datetime({ offset: true }),
    closesAt: z.iso.datetime({ offset: true }),
  })
  .strict()
  .refine((c) => Date.parse(c.closesAt) > Date.parse(c.opensAt));

export async function configureAssessment(
  db: Database,
  env: Environment,
  input: unknown,
) {
  requireDevelopmentDatabase(env);
  await verifyDatabase(db, env);
  const c = configSchema.parse(input);
  const { transaction } = await import("./service");
  return transaction(db, async (client) => {
    await client.query("SELECT pg_advisory_xact_lock(872111)");
    // Explicit DEVELOPMENT configuration; no research activation or relabeling.
    const allowed = await client.query(
      "SELECT i.payload,r.is_fixture,r.protocol_version FROM research_runs r,instrument_versions i WHERE r.id=$1 AND i.id=$2 AND r.status='DRAFT' FOR UPDATE OF r",
      [c.runId, c.instrumentId],
    );
    const pack = allowed.rows[0]?.payload;
    if (
      approvedProtocol(allowed.rows[0]?.protocol_version) &&
      c.durationSeconds !== researchProtocol.assessmentSeconds
    )
      throw new Error("Approved protocol requires 2700 seconds per test");
    if (
      !pack ||
      !developmentInstrumentAllowed(
        allowed.rows[0].is_fixture,
        pack,
        c.allowOwnerDraft,
        c.phase,
      ) ||
      (pack.form && pack.form.phase !== c.phase)
    )
      throw new Error("Development instrument configuration blocked.");
    if (!allowed.rows[0].is_fixture) {
      if (
        !pack.form ||
        pack.form.phase !== c.phase ||
        !consecutiveSourceItems(pack)
      )
        throw new Error("Parallel form metadata required");
      const other = (
        await client.query(
          "SELECT cfg.*,i.payload FROM assessment_configs cfg JOIN instrument_versions i ON i.id=cfg.instrument_id WHERE cfg.run_id=$1 AND cfg.phase<>$2",
          [c.runId, c.phase],
        )
      ).rows[0];
      const candidate = {
        opens_at: new Date(c.opensAt),
        closes_at: new Date(c.closesAt),
        payload: pack,
      };
      const pre = c.phase === "PRE" ? candidate : other,
        post = c.phase === "POST" ? candidate : other;
      if (
        other &&
        !compatiblePair(
          pre.payload,
          post.payload,
          c.instrumentId === other.instrument_id,
        )
      )
        throw new Error("Compatible PRE/POST pair required");
      const learning = (
        await client.query(
          "SELECT opens_at,closes_at FROM learning_configs WHERE run_id=$1",
          [c.runId],
        )
      ).rows[0];
      if (!orderedWindows(pre, post, learning))
        throw new Error("PRE, learning and POST opening order required");
    }
    await client.query(
      "INSERT INTO assessment_configs(run_id,phase,instrument_id,duration_seconds,opens_at,closes_at,allow_owner_draft) VALUES($1,$2,$3,$4,$5,$6,$7)",
      [
        c.runId,
        c.phase,
        c.instrumentId,
        c.durationSeconds,
        c.opensAt,
        c.closesAt,
        c.allowOwnerDraft,
      ],
    );
  });
}

// Legacy owner drafts remain opt-in on fixture runs; synthetic instruments never enter non-fixture runs.
export function developmentInstrumentAllowed(
  runFixture: boolean,
  pack: import("./instrument").Instrument,
  allowOwnerDraft: boolean,
  phase: "PRE" | "POST",
) {
  if (pack.fixture) return runFixture;
  return (
    (!runFixture && pack.status === "VALIDATED") ||
    (allowOwnerDraft && isOwnerDraft(pack, phase))
  );
}
