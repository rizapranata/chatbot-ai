import { mediaConfigSchema } from "../investigation/config";
import { z } from "zod";
import { requireDevelopmentDatabase, type Environment } from "../../config/env";
import type { Database } from "../db/connection";
import { verifyDatabase } from "../db/readiness";
import { packageSchema } from "./plan";
import { learningFixture } from "../../../fixtures/development/learning";
const schema = z
  .object({
    runId: z.uuid(),
    opensAt: z.iso.datetime({ offset: true }),
    closesAt: z.iso.datetime({ offset: true }),
    fixture: z.literal(true),
    media: mediaConfigSchema.optional(),
  })
  .strict();
  
export async function configureLearningFixture(
  db: Database,
  env: Environment,
  input: unknown,
) {
  requireDevelopmentDatabase(env);
  await verifyDatabase(db, env);
  const v = schema.parse(input);
  const start = new Date(v.opensAt),
    end = new Date(v.closesAt),
    day = (d: Date) =>
      new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Jakarta",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(d);
  if (end <= start || day(start) !== day(end))
    throw new Error("One explicit meeting window required");
  const run = await db.pool.query(
    "SELECT id FROM research_runs WHERE id=$1 AND is_fixture",
    [v.runId],
  );
  if (!run.rows.length) throw new Error("Fixture run required");
  const pack = packageSchema.parse({...learningFixture(),media:v.media});
  await db.pool.query(
    "INSERT INTO learning_configs(run_id,fixture,payload,opens_at,closes_at) VALUES($1,true,$2,$3,$4)",
    [v.runId, JSON.stringify(pack), start, end],
  );
}
