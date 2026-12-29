import { orderedWindows } from "../run-readiness/policy";
import { mediaConfigSchema } from "../investigation/config";
import { z } from "zod";
import { requireDevelopmentDatabase, type Environment } from "../../config/env";
import type { Database } from "../db/connection";
import { verifyDatabase } from "../db/readiness";
import { packageSchema } from "./plan";
import { learningFixture } from "../../../fixtures/development/learning";
import { approvedProtocol, meetingSchema, validMeetings } from "../research/protocol";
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
  const pack = packageSchema.parse({ ...learningFixture(), media: v.media });
  await db.pool.query(
    "INSERT INTO learning_configs(run_id,fixture,payload,opens_at,closes_at) VALUES($1,true,$2,$3,$4)",
    [v.runId, JSON.stringify(pack), start, end],
  );
}

const developmentLearningSchema = z
  .object({
    runId: z.uuid(),
    opensAt: z.iso.datetime({ offset: true }),
    closesAt: z.iso.datetime({ offset: true }),
    package: packageSchema,
    meetingWindows: z.array(meetingSchema).min(1).max(2).optional(),
  })
  .strict();

export async function configureLearning(
  db: Database,
  env: Environment,
  input: unknown,
) {
  requireDevelopmentDatabase(env);
  await verifyDatabase(db, env);
  const v = developmentLearningSchema.parse(input),
    pack = v.package;
  const start = new Date(v.opensAt),
    end = new Date(v.closesAt);
  const day = (d: Date) =>
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Jakarta",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(d);
  if (pack.fixture || end <= start || (!v.meetingWindows && day(start) !== day(end)))
    throw new Error("Explicit non-fixture meeting required");
  const { transaction } = await import("../assessment/service");
  return transaction(db, async (c) => {
    await c.query("SELECT pg_advisory_xact_lock(872111)");
    const run = (
      await c.query(
        "SELECT id,protocol_version FROM research_runs WHERE id=$1 AND NOT is_fixture AND status='DRAFT' FOR UPDATE",
        [v.runId],
      )
    ).rows[0];
    const instrument = (
      await c.query(
        "SELECT i.id,i.payload,cfg.opens_at,cfg.closes_at FROM assessment_configs cfg JOIN instrument_versions i ON i.id=cfg.instrument_id WHERE cfg.run_id=$1 AND cfg.phase='PRE' AND NOT i.fixture",
        [v.runId],
      )
    ).rows[0];
    if (!run || !instrument)
      throw new Error("Non-fixture pretest configuration required");
    if (approvedProtocol(run.protocol_version)) {
      if (!v.meetingWindows || !validMeetings(v.meetingWindows) ||
          Date.parse(v.meetingWindows[0].opensAt) !== +start ||
          Date.parse(v.meetingWindows.at(-1)!.closesAt) !== +end)
        throw new Error("Explicit P2 window (max 90 minutes) and optional P3 continuation (max 20 minutes) required");
    } else if (v.meetingWindows) throw new Error("Meeting windows require the approved protocol");
    const post = (await c.query("SELECT opens_at,closes_at FROM assessment_configs WHERE run_id=$1 AND phase='POST'", [v.runId])).rows[0];
    if (v.meetingWindows && post && end > post.opens_at)
      throw new Error("Learning windows must finish before POST opens");
    if (!orderedWindows(instrument, post, {opens_at:start, closes_at:end}))
      throw new Error("PRE, learning and POST opening order required");
    const items = instrument.payload.items as { id: string; concept: string }[];
    if (
      items.some(
        (i) =>
          !pack.targets.some(
            (t) => t.concept === i.concept && t.itemIds.includes(i.id),
          ),
      ) ||
      pack.targets.some((t) =>
        t.itemIds.some(
          (id) => !items.some((i) => i.id === id && i.concept === t.concept),
        ),
      )
    )
      throw new Error("Complete instrument target mapping required");
    // Every possible starting route needs an explicit supplied prompt. No generated learning content.
    for (const concept of ["HYDROSTATIC", "PASCAL", "ARCHIMEDES"]) {
      for (const stage of ["ORIENTATION", "REFLECTION"]) {
        if (!pack.prompts?.[`${concept}:shared:${stage}:0`])
          throw new Error("Starting prompt missing");
      }
    }
    const old = (
      await c.query("SELECT * FROM learning_configs WHERE run_id=$1", [v.runId])
    ).rows[0];
    if (old) {
      const { isDeepStrictEqual } = await import("node:util");
      if (
        old.fixture ||
        !isDeepStrictEqual(old.payload, pack) ||
        old.opens_at.getTime() !== start.getTime() ||
        old.closes_at.getTime() !== end.getTime()
        || !isDeepStrictEqual(old.meeting_windows, v.meetingWindows ?? null)
      )
        throw new Error("Configuration immutable");
      return { id: old.id as string };
    }
    const result = await c.query(
      "INSERT INTO learning_configs(run_id,fixture,payload,opens_at,closes_at,meeting_windows) VALUES($1,false,$2,$3,$4,$5) RETURNING id",
      [v.runId, JSON.stringify(pack), start, end, v.meetingWindows ? JSON.stringify(v.meetingWindows) : null],
    );
    return { id: result.rows[0].id as string };
  });
}
